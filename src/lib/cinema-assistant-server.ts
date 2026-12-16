import { randomBytes } from "node:crypto";
import { sql, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { executeSiteAction } from "./site-action-server";
import { RequestError } from "./request-validation";
import {
  parseAssistantQuery,
  matchAssistantFilms,
  type AssistantFilm,
  type AssistantLibrary,
} from "./cinema-assistant";
import { publicText, siteLink, type BotReply } from "./telegram-assistant";
import { telegramIdentity } from "./telegram-identity-server";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Queryable = Pick<Tx, "execute">;
type Action = "watch" | "rate" | "comment" | "bookmark";
export type CinemaAssistantResult = {
  kind: string;
  message: string;
  warnings: string[];
  actionsAvailable: boolean;
  matches: {
    film: AssistantFilm;
    reasons: string[];
    actions: { id: string; label: string; action: Action; preview?: string }[];
  }[];
};
const labels: Record<Action, string> = {
  watch: "Подтвердить просмотр сейчас",
  rate: "Сохранить оценку",
  comment: "Опубликовать отзыв (со спойлер-защитой)",
  bookmark: "Добавить в «Буду смотреть»",
};
async function rows<T>(tx: Queryable, query: ReturnType<typeof sql>) {
  return (await tx.execute(query)).rows as T[];
}
export async function cinemaAssistantReady(tx: Queryable = db) {
  return !!(
    await rows<{ ready: boolean }>(
      tx,
      sql`SELECT to_regclass('public.mg_cinema_assistant_drafts') IS NOT NULL AS ready`,
    )
  )[0]?.ready;
}
// Bounded, per-process abuse protection, no transcript/IP logging. Multi-replica installations also need proxy limits.
const windows = new Map<string, { at: number; n: number }>();
export function assistantRateLimit(key: string) {
  const now = Date.now();
  for (const [k, v] of windows) if (v.at < now - 60000) windows.delete(k);
  const value = windows.get(key) ?? { at: now, n: 0 };
  if (value.n >= 20 || (!windows.has(key) && windows.size >= 1000))
    throw new RequestError("Слишком много запросов. Подожди минуту.", 429);
  value.n++;
  windows.set(key, value);
}
export async function askCinemaAssistant(
  tx: Queryable,
  userId: number | null,
  text: string,
): Promise<CinemaAssistantResult> {
  let plan;
  try {
    plan = parseAssistantQuery(text);
  } catch (e) {
    throw new RequestError(
      e instanceof Error ? e.message : "Не удалось разобрать запрос",
    );
  }
  const ready = await cinemaAssistantReady(tx);
  // Callers use a transaction; serialize per-owner draft budgets with existing library writes.
  if (userId)
    await tx.execute(
      sql`SELECT id FROM mg_users WHERE id=${userId} FOR UPDATE`,
    );
  // Request-local public fields only. No identities, reviews or private data from other people.
  const films = await rows<AssistantFilm>(
    tx,
    sql`SELECT id,title,original_title AS "originalTitle",description,genre,category,duration,year,poster FROM mg_movies ORDER BY id`,
  );
  let library: AssistantLibrary | null = null;
  if (userId) {
    const watches = await rows<{ movie_id: number }>(
      tx,
      sql`SELECT DISTINCT movie_id FROM mg_watches WHERE user_id=${userId}`,
    );
    const saved = await rows<{ movie_id: number }>(
      tx,
      sql`SELECT movie_id FROM mg_bookmarks WHERE user_id=${userId}`,
    );
    const ratings = await rows<{ movieId: number; value: number }>(
      tx,
      sql`SELECT movie_id AS "movieId",value FROM mg_ratings WHERE user_id=${userId}`,
    );
    library = {
      watched: watches.map((r) => r.movie_id),
      saved: saved.map((r) => r.movie_id),
      ratings,
    };
  }
  const matches = matchAssistantFilms(plan, films, library);
  const warnings = [...plan.warnings];
  if (
    !userId &&
    (plan.savedOnly ||
      plan.unwatched ||
      plan.kind === "record" ||
      plan.kind === "bookmark")
  )
    warnings.push(
      "Войди в аккаунт: личная история и сохранение доступны только владельцу.",
    );
  if (!ready)
    warnings.push(
      "Сохранение через помощника появится после обновления базы. Поиск работает.",
    );
  if (plan.kind === "recommend")
    warnings.push(
      "Это поиск по словам в названиях и описаниях, жанрам, длительности и твоей библиотеке, не нейросеть. Совпадение слов не гарантирует точного соответствия сюжету или настроению.",
    );
  const result: CinemaAssistantResult = {
    kind: plan.kind,
    message: matches.length
      ? plan.kind === "record"
        ? "Выбери правильный фильм. Каждое действие ниже требует отдельного подтверждения."
        : plan.kind === "recommend"
          ? "Подборка из нашего каталога по распознанным условиям."
          : "Нашёл возможные совпадения. Проверь год и название."
      : plan.savedOnly || plan.unwatched
        ? "Нет совпадений в доступной личной выборке. Попробуй убрать часть условий."
        : "Не нашёл совпадений в каталоге по распознанным условиям. Попробуй название или другую тему, например «фильмы о космосе».",
    warnings,
    actionsAvailable: ready && !!userId,
    matches: matches.map((m) => ({ ...m, actions: [] })),
  };
  if (!ready || !userId) return result;
  // Opportunistic bounded cleanup removes expired private payloads, including abandoned drafts.
  await tx.execute(
    sql`DELETE FROM mg_cinema_assistant_drafts WHERE id IN (SELECT id FROM mg_cinema_assistant_drafts WHERE expires_at<timezone('UTC',now()) ORDER BY expires_at LIMIT 200)`,
  );
  const count = (
    await rows<{ n: number }>(
      tx,
      sql`SELECT count(*)::int AS n FROM mg_cinema_assistant_drafts WHERE user_id=${userId} AND created_at>timezone('UTC',now())-interval '1 minute'`,
    )
  )[0].n;
  const needed =
    result.matches.length *
    (plan.kind === "record"
      ? Number(plan.rating !== null) +
        Number(!plan.pastDate) +
        Number(plan.review.length >= 2)
      : 1);
  if (count >= 150 || count + needed > 150)
    throw new RequestError("Слишком много черновиков. Подожди минуту.", 429);
  for (const match of result.matches) {
    const proposals: {
      action: Action;
      payload: Record<string, unknown>;
      label?: string;
      preview?: string;
    }[] =
      plan.kind === "record"
        ? [
            ...(plan.rating !== null
              ? [
                  {
                    action: "rate" as const,
                    payload: { value: plan.rating },
                    label: `Сохранить ${plan.rating}/10`,
                  },
                ]
              : []),
            ...(!plan.pastDate
              ? [{ action: "watch" as const, payload: {} }]
              : []),
            ...(plan.review.length >= 2
              ? [
                  {
                    action: "comment" as const,
                    payload: { text: plan.review, spoiler: true },
                    label: labels.comment,
                    preview: plan.review,
                  },
                ]
              : []),
          ]
        : [{ action: "bookmark", payload: { saved: true } }];
    for (const proposal of proposals) {
      const id = randomBytes(16).toString("hex");
      await tx.execute(
        sql`INSERT INTO mg_cinema_assistant_drafts(id,user_id,movie_id,action,payload,expires_at) VALUES(${id},${userId},${match.film.id},${proposal.action},${JSON.stringify(proposal.payload)}::jsonb,timezone('UTC',now())+interval '10 minutes')`,
      );
      match.actions.push({
        id,
        label: proposal.label ?? labels[proposal.action],
        action: proposal.action,
        preview: proposal.preview,
      });
    }
  }
  return result;
}
/** Claim once BEFORE calling shared mutations. An ambiguous failure is never automatically replayed. */
export async function confirmCinemaAssistant(userId: number, id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new RequestError("Неверный черновик");
  if (!(await cinemaAssistantReady()))
    throw new RequestError("Для сохранения нужно обновить базу.", 503);
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || user.isSuspended)
    throw new RequestError("Аккаунт недоступен", 401);
  const draft = await db.transaction(async (tx) => {
    const [row] = await rows<{
      movie_id: number;
      action: Action;
      payload: Record<string, unknown>;
    }>(
      tx,
      sql`SELECT movie_id,action,payload FROM mg_cinema_assistant_drafts WHERE id=${id} AND user_id=${userId} AND status='pending' AND expires_at>timezone('UTC',now()) FOR UPDATE`,
    );
    if (!row)
      throw new RequestError(
        "Черновик уже обработан или истёк. Проверь карточку фильма перед новым действием.",
        409,
      );
    await tx.execute(
      sql`UPDATE mg_cinema_assistant_drafts SET status='processing',payload=null WHERE id=${id}`,
    );
    return row;
  });
  const payload =
    draft.action === "rate"
      ? { value: draft.payload.value }
      : draft.action === "comment"
        ? { text: draft.payload.text, spoiler: true }
        : draft.action === "bookmark"
          ? { saved: true }
          : {};
  try {
    const response = await executeSiteAction(user, {
      action: draft.action,
      movieId: draft.movie_id,
      ...payload,
    });
    const result = await response.json();
    if (!response.ok)
      throw new RequestError(
        "Не удалось подтвердить действие. Проверь карточку фильма перед повтором.",
        response.status,
      );
    await db.execute(
      sql`UPDATE mg_cinema_assistant_drafts SET status='done' WHERE id=${id}`,
    );
    return {
      ok: true,
      movieId: draft.movie_id,
      action: draft.action,
      message: "Действие сохранено. Остальные черновики не выполнялись.",
    };
  } catch (error) {
    await db.execute(
      sql`UPDATE mg_cinema_assistant_drafts SET status='failed' WHERE id=${id}`,
    );
    throw error;
  }
}
export function cinemaAssistantBotReply(
  result: CinemaAssistantResult,
): BotReply {
  const review = result.matches
    .flatMap((m) => m.actions)
    .find((a) => a.action === "comment")?.preview;
  return {
    text: [
      result.message,
      ...result.warnings,
      ...(review
        ? ["Черновик отзыва (со спойлер-защитой): " + publicText(review, 800)]
        : []),
      ...result.matches.map(
        (m, i) =>
          `${i + 1}. ${publicText(m.film.title, 140)} · ${m.film.year}\n${m.reasons.join(" · ")}`,
      ),
    ]
      .join("\n\n")
      .slice(0, 3900),
    reply_markup: {
      inline_keyboard: result.matches.flatMap((m, i) => [
        [
          {
            text: `${i + 1}. ${publicText(m.film.title, 48)}`,
            url: siteLink(`/movie/${m.film.id}`)!,
          },
        ],
        ...m.actions.map((a) => [
          {
            text: `${i + 1}. ${a.action === "comment" ? labels.comment : publicText(a.label, 55)}`,
            callback_data: `cin:confirm:${a.id}`,
          },
        ]),
      ]),
    },
  };
}
/** Runs outside the legacy bot transaction: shared site actions own their own user locks. */
export async function confirmCinemaAssistantTelegram(
  telegramId: string,
  id: string,
): Promise<BotReply> {
  const userId = await telegramIdentity(db, telegramId);
  if (!userId)
    return {
      text: "Сначала привяжи Telegram к аккаунту на сайте. Действие не выполнено.",
    };
  try {
    assistantRateLimit(`telegram-confirm:${userId}`);
    const result = await confirmCinemaAssistant(userId, id);
    return {
      text: result.message,
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: "Открыть материал",
              url: siteLink(`/movie/${result.movieId}`)!,
            },
          ],
        ],
      },
    };
  } catch (e) {
    if (e instanceof RequestError) return { text: e.message };
    return {
      text: "Не удалось получить подтверждение сохранения. Проверь карточку фильма перед повтором.",
    };
  }
}
