import { askCinemaAssistant, cinemaAssistantBotReply } from "./cinema-assistant-server";
import {
  retentionSnapshot,
  changeRetentionPreference,
  revokeRetention,
  retentionReply,
} from "./telegram-retention-server";
import { RETENTION_KEYS, type RetentionKey } from "./telegram-retention";
import { telegramIdentity as identity } from "./telegram-identity-server";
import {
  dailyBotReply,
  answerDailyInTransaction,
} from "./telegram-quiz-server";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { RequestError } from "./request-validation";
import {
  ASSISTANT_HELP,
  miniAppButton,
  miniAppUrl,
  assistantUrl,
  filmButtons,
  publicText,
  retryDelay,
  searchText,
  siteLink,
  type AssistantUpdate,
  type BotReply,
} from "./telegram-assistant";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Queryable = Pick<Tx, "execute">;
type Connection = {
  user_id: number;
  telegram_id: string;
  enabled: boolean;
  site_notifications: boolean;
  friend_ratings: boolean;
  share_ratings: boolean;
  daily_quiz: boolean;
  quiz_timezone: string;
  quiz_hour: number;
};
type Film = {
  id: number;
  title: string;
  year: number | null;
  category: string;
};
export function assistantReady() {
  const webhook = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  const dispatch = process.env.TELEGRAM_DISPATCH_SECRET ?? "";
  return !!(
    process.env.TELEGRAM_BOT_TOKEN?.trim() &&
    /^[A-Za-z0-9_-]{32,256}$/.test(webhook) &&
    dispatch.length >= 32 &&
    dispatch.length <= 256 &&
    dispatch !== webhook &&
    assistantUrl()
  );
}

async function rows<T>(tx: Queryable, query: ReturnType<typeof sql>) {
  return (await tx.execute(query)).rows as T[];
}
async function connection(tx: Queryable, userId: number) {
  return (
    await rows<Connection>(
      tx,
      sql`SELECT * FROM mg_telegram_connections WHERE user_id=${userId}`,
    )
  )[0];
}
async function settingsReply(tx: Queryable, c: Connection): Promise<BotReply> {
  const retention = await retentionSnapshot(tx, c.user_id);
  const toggle = (key: string, label: string, on: boolean) => [
    {
      text: `${on ? "✓" : "○"} ${label}`,
      callback_data: `pref:${key}:${on ? "0" : "1"}`,
    },
  ];
  return {
    text: `Квиз: ${String(c.quiz_hour).padStart(2, "0")}:00 · ${c.quiz_timezone}. Время меняется в Mini App.\n\nУведомления: ${c.enabled ? "включены" : "на паузе"}.\nСайт: ответы, друзья, рекомендации и другие уведомления колокольчика. Личные сообщения не пересылаются.\nОценки друзей: только новые оценки тех, кто разрешил делиться.\nМои оценки друзьям: отдельное согласие, по умолчанию выключено. Только первая оценка, без рассылки правок и старой истории.\n\nУмные напоминания — отдельная подписка, максимум одно за 24 часа и три за семь дней, с 09:00 до 22:00 по часовому поясу квиза. Стрик считается по просмотрам UTC, не по оценкам; кнопка не отмечает просмотр. Социальные пуши требуют согласия автора и 10 общих оценок, текст комментариев не пересылается.\n\nНастройки синхронизированы с сайтом. /disconnect отключит всё, но сохранит вход через Telegram.`,
    reply_markup: {
      inline_keyboard: [
        toggle("enabled", "Получать уведомления", c.enabled),
        toggle("site", "С колокольчика сайта", c.site_notifications),
        toggle("friends", "Новые оценки друзей", c.friend_ratings),
        toggle("daily", "Ежедневный квиз", c.daily_quiz),
        toggle("share", "Делиться моими оценками", c.share_ratings),
        ...(retention.retentionAvailable
          ? [
              toggle(
                "streak",
                "Напоминать о стрике просмотров",
                retention.streakReminder,
              ),
              toggle(
                "anniversary",
                "Годовщины моих 10/10",
                retention.ratingAnniversary,
              ),
              toggle(
                "social",
                "Комментарии друзей с близким вкусом",
                retention.socialDiscovery,
              ),
              toggle(
                "reviews",
                "Разрешить друзьям пуши о моих комментариях",
                retention.shareReviews,
              ),
            ]
          : []),
      ],
    },
  };
}
async function discardNotices(
  tx: Queryable,
  userId: number,
  category?: "site" | "rating" | "daily",
) {
  await tx.execute(
    sql`UPDATE mg_telegram_outbox SET status='dead',finished_at=now() WHERE user_id=${userId} AND category<>'command' AND status='pending' AND ${category ? sql`category=${category}` : sql`true`}`,
  );
}
async function revokeGroupConsent(tx: Queryable, userId: number) {
  const ready = await rows<{ name: string | null }>(
    tx,
    sql`SELECT to_regclass('public.mg_tg_group_members') AS name`,
  );
  if (ready[0]?.name)
    await tx.execute(
      sql`DELETE FROM mg_tg_group_members WHERE user_id=${userId}`,
    );
}
export async function assistantSnapshot(userId: number) {
  const c = await connection(db, userId);
  const ids = await rows<{ subject: string }>(
    db,
    sql`
    SELECT telegram_id AS subject FROM mg_users WHERE id=${userId} AND telegram_id IS NOT NULL
    UNION SELECT subject FROM mg_account_identities WHERE user_id=${userId} AND provider='telegram'`,
  );
  // No chat IDs or identity subjects are returned to the browser.
  const linked =
    ids.length === 1 && (await identity(db, ids[0].subject)) === userId;
  const connected = !!(linked && c && c.telegram_id === ids[0].subject);
  return {
    ...(await retentionSnapshot(db, userId)),
    available: assistantReady(),
    url: assistantUrl(),
    miniAppUrl: miniAppUrl(),
    linked,
    connected,
    dailyQuiz: c?.daily_quiz ?? false,
    quizTimezone: c?.quiz_timezone ?? "Europe/Moscow",
    quizHour: c?.quiz_hour ?? 9,
    enabled: connected && c.enabled,
    siteNotifications: c?.site_notifications ?? true,
    friendRatings: c?.friend_ratings ?? true,
    shareRatings: connected && c.share_ratings,
  };
}
export async function changeAssistantSettings(
  userId: number,
  body: Record<string, unknown>,
) {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT id FROM mg_users WHERE id=${userId} FOR UPDATE`,
    );
    if (body.action === "leave-groups") {
      await revokeGroupConsent(tx, userId);
      return;
    }
    const c = await connection(tx, userId);
    if (!c || (await identity(tx, c.telegram_id)) !== userId)
      throw new RequestError(
        "Сначала открой бота и нажми «Старт» после привязки Telegram.",
        409,
      );
    if (body.action === "disconnect") {
      await revokeGroupConsent(tx, userId);
      await revokeRetention(tx, userId);
      await tx.execute(
        sql`UPDATE mg_telegram_connections SET enabled=false,share_ratings=false,daily_quiz=false WHERE user_id=${userId}`,
      );
      await discardNotices(tx, userId);
      return;
    }
    if (body.action === "quiz-schedule") {
      if (
        typeof body.timezone !== "string" ||
        body.timezone.length > 80 ||
        !Number.isInteger(body.hour) ||
        Number(body.hour) < 0 ||
        Number(body.hour) > 23
      )
        throw new RequestError("Неверное время квиза");
      const zone = await rows(
        tx,
        sql`SELECT 1 FROM pg_timezone_names WHERE name=${body.timezone} LIMIT 1`,
      );
      if (!zone.length) throw new RequestError("Неизвестный часовой пояс");
      await tx.execute(
        sql`UPDATE mg_telegram_connections SET quiz_timezone=${body.timezone},quiz_hour=${Number(body.hour)} WHERE user_id=${userId}`,
      );
      return;
    }
    if (
      body.action === "preference" &&
      typeof body.key === "string" &&
      RETENTION_KEYS.includes(body.key as RetentionKey) &&
      typeof body.value === "boolean"
    ) {
      await changeRetentionPreference(tx, userId, body.key, body.value);
      return;
    }
    const columns = {
      enabled: sql`enabled`,
      dailyQuiz: sql`daily_quiz`,
      siteNotifications: sql`site_notifications`,
      friendRatings: sql`friend_ratings`,
      shareRatings: sql`share_ratings`,
    };
    if (
      body.action !== "preference" ||
      typeof body.key !== "string" ||
      !Object.hasOwn(columns, body.key) ||
      typeof body.value !== "boolean"
    )
      throw new RequestError("Неверная настройка");
    await tx.execute(
      sql`UPDATE mg_telegram_connections SET ${columns[body.key as keyof typeof columns]}=${body.value} WHERE user_id=${userId}`,
    );
    if (!body.value && body.key !== "shareRatings")
      await discardNotices(
        tx,
        userId,
        body.key === "siteNotifications"
          ? "site"
          : body.key === "friendRatings"
            ? "rating"
            : body.key === "dailyQuiz"
              ? "daily"
              : undefined,
      );
  });
}
async function enqueueReply(
  tx: Queryable,
  u: AssistantUpdate,
  userId: number | null,
  reply: BotReply,
) {
  await tx.execute(
    sql`INSERT INTO mg_telegram_outbox(user_id,chat_id,category,payload) VALUES(${userId},${u.telegramId},'command',${JSON.stringify(reply)}::jsonb)`,
  );
}
function filmReply(films: Film[], heading: string, saved = false): BotReply {
  if (!films.length) return { text: heading };
  return {
    text: `${heading}\n\n${films.map((f, i) => `${i + 1}. ${publicText(f.title, 160)}${f.year ? ` (${f.year})` : ""} · ${publicText(f.category, 35)}`).join("\n")}`,
    reply_markup: {
      inline_keyboard: films.map((f, i) =>
        filmButtons(f.id).map((b) =>
          saved && b.callback_data
            ? {
                text: `${i + 1}. Убрать из списка`,
                callback_data: `remove:${f.id}`,
              }
            : { ...b, text: `${i + 1}. ${b.text}` },
        ),
      ),
    },
  };
}
/** Mutation and webhook receipt commit together. Re-delivery cannot toggle or double-save. */
export async function handleAssistantUpdate(u: AssistantUpdate) {
  return db.transaction(async (tx) => {
    // Per-sender lock serializes preference/save commands and enforces the rate window.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`telegram:${u.telegramId}`},0))`,
    );
    const inserted = await rows(
      tx,
      sql`INSERT INTO mg_telegram_updates(update_id,telegram_id) VALUES(${u.id},${u.telegramId}) ON CONFLICT DO NOTHING RETURNING update_id`,
    );
    if (!inserted.length) return "duplicate";
    const [rate] = await rows<{ n: number }>(
      tx,
      sql`SELECT count(*)::int n FROM mg_telegram_updates WHERE telegram_id=${u.telegramId} AND created_at>now()-interval '1 minute'`,
    );
    if (rate.n > 20) return "limited";
    const userId = await identity(tx, u.telegramId);
    if (!userId) {
      await enqueueReply(tx, u, null, {
        text: "Сначала войди на сайт и привяжи Telegram в «Профиль → Способы входа». Затем вернись и нажми /start. Бот не создаёт второй аккаунт и не объединяет профили по имени.",
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "Привязать Telegram на сайте",
                url: siteLink("/profile?section=security")!,
              },
            ],
          ],
        },
      });
      return "unlinked";
    }
    await tx.execute(
      sql`SELECT id FROM mg_users WHERE id=${userId} FOR UPDATE`,
    );
    const command = u.callbackId
      ? u.text
      : u.text
          .replace(/^\/(\w+)@[A-Za-z0-9_]+(?=\s|$)/, "/$1")
          .split(/\s/)[0]
          .toLowerCase();
    let c = await connection(tx, userId);
    if (!c || c.telegram_id !== u.telegramId) {
      if (command !== "/start") {
        await enqueueReply(tx, u, null, {
          text: "Начнём с /start — он подключит бота к твоему существующему профилю. Уведомления включаются отдельно.",
        });
        return "not-started";
      }
      await tx.execute(
        sql`INSERT INTO mg_telegram_connections(user_id,telegram_id) VALUES(${userId},${u.telegramId}) ON CONFLICT(user_id) DO UPDATE SET telegram_id=excluded.telegram_id,enabled=false,share_ratings=false,started_at=now()`,
      );
      await discardNotices(tx, userId);
      await revokeRetention(tx, userId);
      c = (await connection(tx, userId))!;
    }
    let reply: BotReply;
    if (command === "/start") {
      reply = {
        text: "Привет! Я связан с твоим профилем moviemovie. Пришли название — помогу отложить фильм на вечер.\n\nУведомления включаются только с твоего согласия. Историю не рассылаю. Оценки не публикую без отдельного разрешения. /help — все возможности.",
        reply_markup: {
          inline_keyboard: [
            ...miniAppButton().map((button) => [button]),
            [{ text: "Настроить уведомления", callback_data: "settings" }],
            [{ text: "Мой список", callback_data: "watchlist" }],
          ],
        },
      };
    } else if (command === "/quiz") {
      reply =
        process.env.TELEGRAM_MINI_APP_ENABLED === "true"
          ? await dailyBotReply(userId, tx)
          : { text: "Квиз ещё не включён администратором." };
    } else if (u.callbackId && /^quiz:\d{4}-\d{2}-\d{2}:[0-3]$/.test(command)) {
      const [, day, choice] = command.split(":");
      try {
        if (process.env.TELEGRAM_MINI_APP_ENABLED !== "true")
          throw new RequestError("Квиз ещё не включён администратором.", 503);
        await answerDailyInTransaction(tx, userId, day, Number(choice));
        reply = await dailyBotReply(userId, tx);
      } catch (e) {
        if (e instanceof RequestError) reply = { text: e.message };
        else throw e;
      }
    } else if (["/settings", "settings"].includes(command))
      reply = await settingsReply(tx, c);
    else if (command === "/stop" || command === "/disconnect") {
      if (command === "/disconnect") {
        await revokeGroupConsent(tx, userId);
        await revokeRetention(tx, userId);
      }
      await tx.execute(
        sql`UPDATE mg_telegram_connections SET enabled=false,daily_quiz=CASE WHEN ${command === "/disconnect"} THEN false ELSE daily_quiz END,share_ratings=CASE WHEN ${command === "/disconnect"} THEN false ELSE share_ratings END WHERE user_id=${userId}`,
      );
      await discardNotices(tx, userId);
      reply = {
        text:
          command === "/stop"
            ? "Уведомления на паузе. Поиск и список доступны. Публикация оценок — отдельная настройка в /settings. Вход через Telegram не изменён."
            : "Уведомления и публикация оценок отключены. Вход через Telegram и твой список на сайте сохранены. Для настройки — /settings.",
      };
    } else if (
      u.callbackId &&
      /^pref:(streak|anniversary|social|reviews):[01]$/.test(command)
    ) {
      const [, key, value] = command.split(":");
      const keys = {
        streak: "streakReminder",
        anniversary: "ratingAnniversary",
        social: "socialDiscovery",
        reviews: "shareReviews",
      };
      await changeRetentionPreference(
        tx,
        userId,
        keys[key as keyof typeof keys],
        value === "1",
      );
      reply = await settingsReply(tx, (await connection(tx, userId))!);
    } else if (
      u.callbackId &&
      /^pref:(enabled|site|friends|share|daily):[01]$/.test(command)
    ) {
      const [, key, value] = command.split(":");
      const columns = {
        enabled: sql`enabled`,
        site: sql`site_notifications`,
        friends: sql`friend_ratings`,
        daily: sql`daily_quiz`,
        share: sql`share_ratings`,
      };
      await tx.execute(
        sql`UPDATE mg_telegram_connections SET ${columns[key as keyof typeof columns]}=${value === "1"} WHERE user_id=${userId}`,
      );
      if (value === "0" && key !== "share")
        await discardNotices(
          tx,
          userId,
          key === "site"
            ? "site"
            : key === "friends"
              ? "rating"
              : key === "daily"
                ? "daily"
                : undefined,
        );
      reply = await settingsReply(tx, (await connection(tx, userId))!);
    } else if (
      u.callbackId &&
      /^save:[1-9]\d{0,9}$/.test(command) &&
      Number(command.slice(5)) <= 2147483647
    ) {
      const id = Number(command.slice(5));
      const film = (
        await rows<Film>(
          tx,
          sql`SELECT id,title,year,category FROM mg_movies WHERE id=${id} FOR KEY SHARE`,
        )
      )[0];
      if (!film)
        reply = {
          text: "Этот материал больше не доступен. Пришли другое название.",
        };
      else {
        const watched = await rows(
          tx,
          sql`SELECT id FROM mg_watches WHERE user_id=${userId} AND movie_id=${id} LIMIT 1`,
        );
        const saved = watched.length
          ? []
          : await rows(
              tx,
              sql`INSERT INTO mg_bookmarks(user_id,movie_id) VALUES(${userId},${id}) ON CONFLICT DO NOTHING RETURNING id`,
            );
        reply = {
          text: `${publicText(film.title, 180)}: ${watched.length ? "уже просмотрено — повторно в список не добавляю" : saved.length ? "добавлено в «Буду смотреть»" : "уже в «Буду смотреть»"}.`,
          reply_markup: {
            inline_keyboard: [
              [{ text: "Открыть материал", url: siteLink(`/movie/${id}`)! }],
            ],
          },
        };
      }
    } else if (
      u.callbackId &&
      /^remove:[1-9]\d{0,9}$/.test(command) &&
      Number(command.slice(7)) <= 2147483647
    ) {
      const id = Number(command.slice(7));
      const removed = await rows(
        tx,
        sql`DELETE FROM mg_bookmarks WHERE user_id=${userId} AND movie_id=${id} RETURNING id`,
      );
      reply = {
        text: removed.length
          ? "Убрано из «Буду смотреть». Просмотры и оценки не изменены. /watchlist — обновить список."
          : "Этого материала уже нет в твоём списке. /watchlist — обновить список.",
      };
    } else if (["/watchlist", "watchlist", "/random"].includes(command)) {
      const films = await rows<Film>(
        tx,
        sql`SELECT m.id,m.title,m.year,m.category FROM mg_bookmarks b JOIN mg_movies m ON m.id=b.movie_id WHERE b.user_id=${userId} AND NOT EXISTS(SELECT 1 FROM mg_watches w WHERE w.user_id=b.user_id AND w.movie_id=b.movie_id) ORDER BY ${command === "/random" ? sql`random()` : sql`b.id DESC`} LIMIT ${command === "/random" ? 1 : 10}`,
      );
      reply = filmReply(
        films,
        films.length
          ? command === "/random"
            ? "На этот вечер из твоего списка:"
            : "Первые 10 в «Буду смотреть» (новые сверху):"
          : "Список пока пуст. Пришли название фильма — найдём его в каталоге.",
        true,
      );
      reply.reply_markup = {
        inline_keyboard: [
          ...(reply.reply_markup?.inline_keyboard ?? []),
          [{ text: "Весь список на сайте", url: siteLink("/watchlist")! }],
        ],
      };
    } else if (command === '/assist' || command === '/assistant' || (!u.callbackId && !command.startsWith('/') && /^(?:я\s+)?(?:посмотрел|оценил|оцени\s|поставь\s|отложи\s|сохрани\s|добавь\s|подбери|посоветуй|найди\s)|фантаст|комеди|триллер|до двух часов|буду смотреть|что посмотреть/iu.test(u.text))) {
      try {
        const text = u.text.replace(/^\/(?:assist|assistant)(?:@[A-Za-z0-9_]+)?\s*/iu,'');
        reply = cinemaAssistantBotReply(await askCinemaAssistant(tx,userId,text));
      } catch {
        reply = {text:'Не удалось разобрать запрос или подготовить черновик. Попробуй: «Триллер до 120 минут, не смотрел» или «Посмотрел Интерстеллар, 9 из 10». Обычный поиск — пришли только название.'};
      }
    } else if (command === "/help") reply = { text: ASSISTANT_HELP };
    else if (u.callbackId || command.startsWith("/"))
      reply = {
        text: "Не знаю эту команду или кнопка устарела. /help — возможности, /settings — уведомления.",
      };
    else {
      const query = searchText(u.text);
      if (query.length < 2)
        reply = {
          text: "Напиши хотя бы две буквы названия. Например: Интерстеллар.",
        };
      else {
        // Parameterized literal substring, not SQL LIKE wildcards or a remote search.
        const films = await rows<Film>(
          tx,
          sql`SELECT id,title,year,category FROM mg_movies WHERE strpos(lower(title),lower(${query}))>0 OR strpos(lower(coalesce(original_title,'')),lower(${query}))>0 ORDER BY CASE WHEN lower(title)=lower(${query}) THEN 0 ELSE 1 END,title,id LIMIT 5`,
        );
        reply = filmReply(
          films,
          films.length
            ? "Нашёл в каталоге. Выбери нужную версию — сам ничего не добавляю:"
            : "Не нашёл точного фрагмента. Пришли только название без цитаты, ссылки или года; можно на языке оригинала.",
        );
      }
    }
    await enqueueReply(tx, u, userId, reply);
    return "handled";
  });
}

export class TelegramDeliveryError extends Error {
  constructor(
    public code: number,
    public retryAfter?: number,
  ) {
    super("Telegram delivery failed");
  }
}
/** Never log provider payloads, tokens, request URLs, chat IDs or message text. */
export async function telegramCall(
  method:
    | "sendMessage"
    | "answerCallbackQuery"
    | "answerInlineQuery"
    | "getChatMember",
  body: Record<string, unknown>,
) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new TelegramDeliveryError(503);
  const response = await fetch(
    `https://api.telegram.org/bot${token}/${method}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    },
  );
  let data;
  try {
    data = await response.json();
  } catch {
    throw new TelegramDeliveryError(response.status || 502);
  }
  if (!response.ok || data.ok !== true)
    throw new TelegramDeliveryError(
      Number(data.error_code) || response.status || 502,
      Number.isFinite(data.parameters?.retry_after)
        ? Number(data.parameters.retry_after)
        : undefined,
    );
  return data.result;
}
type Job = {
  id: number;
  user_id: number | null;
  chat_id: string;
  category: string;
  notification_id: number | null;
  payload: BotReply | null;
  attempts: number;
  lease: string;
  quiz_day: string | null;
};
async function deliverable(job: Job): Promise<BotReply | null> {
  if (job.chat_id.startsWith("-")) {
    if (process.env.TELEGRAM_SOCIAL_ENABLED !== "true") return null;
    const group = await rows<{ enabled: boolean }>(
      db,
      sql`SELECT enabled FROM mg_tg_group_chats WHERE chat_id=${job.chat_id}`,
    );
    return group[0]?.enabled ? job.payload : null;
  }
  if (job.user_id !== null) {
    const c = await connection(db, job.user_id);
    if (
      !c ||
      c.telegram_id !== job.chat_id ||
      (await identity(db, job.chat_id)) !== job.user_id
    )
      return null;
    if (job.category === "retention")
      return c.enabled ? retentionReply(db, job.id, job.user_id) : null;
    if (
      job.category !== "command" &&
      (!c.enabled ||
        (job.category === "daily"
          ? !c.daily_quiz
          : job.category === "rating"
            ? !c.friend_ratings
            : !c.site_notifications))
    )
      return null;
  }
  if (job.category === "daily") {
    const current = new Date().toISOString().slice(0, 10);
    if (job.quiz_day !== current) return null;
    const played = await rows(
      db,
      sql`SELECT 1 FROM mg_tg_daily_attempts WHERE user_id=${job.user_id} AND day=${current}`,
    );
    return played.length ? null : job.payload;
  }
  if (job.category === "command") return job.payload;
  const notice = (
    await rows<{
      message: string;
      link: string | null;
      actor_id: number | null;
    }>(
      db,
      sql`SELECT message,link,actor_id FROM mg_notifications WHERE id=${job.notification_id} AND user_id=${job.user_id} AND NOT coalesce(read,false)`,
    )
  )[0];
  if (!notice) return null;
  if (job.category === "rating") {
    const allowed = await rows(
      db,
      sql`SELECT 1 FROM mg_friendships f JOIN mg_telegram_connections c ON c.user_id=${notice.actor_id} JOIN mg_users u ON u.id=c.user_id WHERE c.share_ratings AND NOT u.is_suspended AND f.status='accepted' AND ((f.from_id=${job.user_id} AND f.to_id=${notice.actor_id}) OR (f.to_id=${job.user_id} AND f.from_id=${notice.actor_id})) LIMIT 1`,
    );
    if (!allowed.length) return null;
  }
  if (job.payload) return job.payload;
  const url = notice.link && siteLink(notice.link);
  return {
    text: `${job.category === "rating" ? "🎬 Оценка друга" : "🔔 moviemovie"}\n\n${publicText(notice.message)}\n\nНастройки: /settings · Пауза: /stop`,
    ...(url
      ? {
          reply_markup: {
            inline_keyboard: [
              ...miniAppButton().map((button) => [button]),
              [
                {
                  text:
                    job.category === "rating"
                      ? "Обсудить на сайте"
                      : "Открыть на сайте",
                  url,
                },
              ],
            ],
          },
        }
      : {}),
  };
}
/** Leases + SKIP LOCKED support overlapping webhook/cron workers. Bounded, at-least-once delivery. */
export async function dispatchAssistant(limit = 10) {
  // Keep no delivery payload after completion; retain minimal receipts for 30 days.
  await db.execute(
    sql`DELETE FROM mg_telegram_updates WHERE created_at<now()-interval '30 days'`,
  );
  await db.execute(
    sql`DELETE FROM mg_telegram_outbox WHERE finished_at<now()-interval '30 days'`,
  );
  if (process.env.TELEGRAM_SOCIAL_ENABLED === "true") {
    const ready = await rows<{ name: string | null }>(
      db,
      sql`SELECT to_regclass('public.mg_tg_group_members') AS name`,
    );
    if (ready[0]?.name)
      await db.execute(
        sql`DELETE FROM mg_tg_group_members WHERE joined_at<=now()-interval '30 days'`,
      );
  }
  let sent = 0,
    skipped = 0,
    retried = 0,
    deferred = 0;
  const deadline = Date.now() + 20000;
  for (let n = 0; n < Math.min(20, limit) && Date.now() < deadline; n++) {
    const lease = randomUUID();
    const job = (
      await rows<Job>(
        db,
        sql`UPDATE mg_telegram_outbox SET status='sending',attempts=attempts+1,lease=${lease},locked_until=now()+interval '60 seconds' WHERE id=(SELECT id FROM mg_telegram_outbox WHERE ((status='pending' AND available_at<=now()) OR (status='sending' AND locked_until<now())) ORDER BY CASE WHEN category='command' THEN 0 ELSE 1 END,id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,
      )
    )[0];
    if (!job) break;
    const finish = async (status: "sent" | "dead") =>
      db.execute(
        sql`UPDATE mg_telegram_outbox SET status=${status},finished_at=now(),lease=null,locked_until=null,payload=null WHERE id=${job.id} AND lease=${lease}`,
      );
    try {
      const reply = await deliverable(job);
      const old = await rows(
        db,
        sql`SELECT 1 FROM mg_telegram_outbox WHERE id=${job.id} AND created_at<now()-interval '24 hours'`,
      );
      if (!reply || old.length || job.attempts > 8) {
        await finish("dead");
        skipped++;
        continue;
      }
      // Across workers, reserve a chat slot: commands each second, notices every three.
      const slot = await rows(
        db,
        sql`UPDATE mg_telegram_connections SET last_sent_at=now() WHERE telegram_id=${job.chat_id} AND (last_sent_at IS NULL OR last_sent_at<now()-${job.category === "command" ? 1 : 3}*interval '1 second') RETURNING user_id`,
      );
      const exists = await rows(
        db,
        sql`SELECT 1 FROM mg_telegram_connections WHERE telegram_id=${job.chat_id}`,
      );
      const groupSlot = job.chat_id.startsWith("-")
        ? await rows(
            db,
            sql`UPDATE mg_tg_group_chats SET last_sent_at=now() WHERE chat_id=${job.chat_id} AND enabled AND (last_sent_at IS NULL OR last_sent_at<now()-interval '3 seconds') RETURNING chat_id`,
          )
        : null;
      if ((exists.length && !slot.length) || (groupSlot && !groupSlot.length)) {
        await db.execute(
          sql`UPDATE mg_telegram_outbox SET status='pending',attempts=attempts-1,available_at=now()+interval '1 second',lease=null,locked_until=null WHERE id=${job.id} AND lease=${lease}`,
        );
        deferred++;
        continue;
      }
      await telegramCall("sendMessage", {
        chat_id: job.chat_id,
        ...reply,
        link_preview_options: { is_disabled: true },
      });
      await finish("sent");
      sent++;
    } catch (error) {
      const code = error instanceof TelegramDeliveryError ? error.code : 0;
      if (code === 403) {
        await db.execute(
          sql`UPDATE mg_telegram_connections SET enabled=false WHERE telegram_id=${job.chat_id}`,
        );
      }
      if ([400, 403].includes(code) || job.attempts >= 8) {
        await finish("dead");
        skipped++;
      } else {
        const delay = retryDelay(
          job.attempts,
          error instanceof TelegramDeliveryError ? error.retryAfter : undefined,
        );
        await db.execute(
          sql`UPDATE mg_telegram_outbox SET status='pending',available_at=now()+${delay}*interval '1 second',lease=null,locked_until=null WHERE id=${job.id} AND lease=${lease}`,
        );
        retried++;
      }
    }
  }
  return { sent, skipped, retried, deferred };
}
