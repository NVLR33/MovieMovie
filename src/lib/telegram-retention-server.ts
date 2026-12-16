import { sql } from "drizzle-orm";
import { db } from "@/db";
import { RequestError } from "./request-validation";
import { telegramIdentity } from "./telegram-identity-server";
import { publicText, siteLink, type BotReply } from "./telegram-assistant";
import {
  retentionAffinity,
  retentionStreak,
  RETENTION_KEYS,
  type RetentionKey,
} from "./telegram-retention";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Queryable = Pick<Tx, "execute">;
type Kind = "streak" | "anniversary" | "social";
type Pref = {
  user_id: number;
  telegram_id: string;
  username: string;
  streak: boolean;
  anniversary: boolean;
  social: boolean;
  share_reviews: boolean;
  local_day: string;
  local_hour: number;
  quiz_timezone: string;
};
const columns = {
  streakReminder: sql`streak`,
  ratingAnniversary: sql`anniversary`,
  socialDiscovery: sql`social`,
  shareReviews: sql`share_reviews`,
};
async function rows<T>(tx: Queryable, q: ReturnType<typeof sql>) {
  return (await tx.execute(q)).rows as T[];
}
export async function retentionReady(tx: Queryable = db) {
  return !!(
    await rows<{ ready: boolean }>(
      tx,
      sql`SELECT to_regclass('public.mg_tg_retention_preferences') IS NOT NULL AND to_regclass('public.mg_tg_retention_events') IS NOT NULL AND to_regclass('public.mg_rating_moments') IS NOT NULL AS ready`,
    )
  )[0]?.ready;
}
export async function retentionSnapshot(tx: Queryable, userId: number) {
  const ready = await retentionReady(tx);
  const p = ready
    ? (
        await rows<{
          streak: boolean;
          anniversary: boolean;
          social: boolean;
          share_reviews: boolean;
        }>(
          tx,
          sql`SELECT * FROM mg_tg_retention_preferences WHERE user_id=${userId}`,
        )
      )[0]
    : null;
  return {
    retentionAvailable: ready,
    streakReminder: p?.streak ?? false,
    ratingAnniversary: p?.anniversary ?? false,
    socialDiscovery: p?.social ?? false,
    shareReviews: p?.share_reviews ?? false,
  };
}
export async function changeRetentionPreference(
  tx: Queryable,
  userId: number,
  key: string,
  value: boolean,
) {
  if (!RETENTION_KEYS.includes(key as RetentionKey))
    throw new RequestError("Неверная настройка");
  if (!(await retentionReady(tx)))
    throw new RequestError(
      "Для умных напоминаний нужно обновить базу сайта.",
      503,
    );
  await tx.execute(
    sql`INSERT INTO mg_tg_retention_preferences(user_id) VALUES(${userId}) ON CONFLICT DO NOTHING`,
  );
  const stamp =
    key === "socialDiscovery"
      ? sql`,social_since=CASE WHEN NOT social AND ${value} THEN timezone('UTC',now()) ELSE social_since END`
      : key === "shareReviews"
        ? sql`,share_reviews_since=CASE WHEN NOT share_reviews AND ${value} THEN timezone('UTC',now()) ELSE share_reviews_since END`
        : sql``;
  await tx.execute(
    sql`UPDATE mg_tg_retention_preferences SET ${columns[key as RetentionKey]}=${value}${stamp} WHERE user_id=${userId}`,
  );
  await tx.execute(
    sql`UPDATE mg_telegram_outbox SET status='dead',finished_at=now() WHERE user_id=${userId} AND category='retention' AND status='pending'`,
  );
}
export async function revokeRetention(tx: Queryable, userId: number) {
  if (await retentionReady(tx))
    await tx.execute(
      sql`UPDATE mg_tg_retention_preferences SET streak=false,anniversary=false,social=false,share_reviews=false WHERE user_id=${userId}`,
    );
}
async function preferences(tx: Queryable, userId: number, now: Date) {
  return (
    await rows<Pref>(
      tx,
      sql`SELECT p.*,c.telegram_id,c.quiz_timezone,u.username,to_char(${now.toISOString()}::timestamptz AT TIME ZONE c.quiz_timezone,'YYYY-MM-DD') AS local_day,extract(hour from ${now.toISOString()}::timestamptz AT TIME ZONE c.quiz_timezone)::int AS local_hour FROM mg_tg_retention_preferences p JOIN mg_telegram_connections c ON c.user_id=p.user_id JOIN mg_users u ON u.id=p.user_id WHERE p.user_id=${userId} AND c.enabled AND NOT u.is_suspended`,
    )
  )[0];
}
function reply(
  text: string,
  buttons: { text: string; path: string }[],
): BotReply {
  return {
    text: text + "\n\nНастройки: /settings · Пауза: /stop",
    reply_markup: {
      inline_keyboard: buttons.flatMap((b) => {
        const url = siteLink(b.path);
        return url ? [[{ text: b.text, url }]] : [];
      }),
    },
  };
}
async function candidate(
  tx: Queryable,
  p: Pref,
  kind: Kind,
  now: Date,
  sourceKey = "",
) {
  if (!p[kind]) return null;
  const utcDay = now.toISOString().slice(0, 10);
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
  if (kind === "streak") {
    const watches = await rows<{ movieId: number; watchedAt: string }>(
      tx,
      sql`SELECT w.movie_id AS "movieId",to_char(max(w.watched_at),'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "watchedAt" FROM mg_watches w JOIN mg_movies m ON m.id=w.movie_id WHERE w.user_id=${p.user_id} AND w.watched_at<=${now.toISOString()}::timestamp GROUP BY w.movie_id`,
    );
    const streak = retentionStreak(watches, now);
    if (!streak) return null;
    return {
      key: `streak:${utcDay}`,
      expires: end,
      reply: reply(
        `🔥 ${publicText(p.username, 80)}, твой стрик просмотров — ${streak.days} дней!\nСегодня ещё нет отметки. До конца дня UTC осталось около ${streak.hours} ч. Если уже посмотрел кино — отметь просмотр на сайте. Одна оценка или переход по кнопке стрик не продлевают.`,
        [{ text: "Выбрать случайный фильм", path: "/catalog#cinema-roulette" }],
      ),
    };
  }
  if (kind === "anniversary") {
    const film = (
      await rows<{
        id: number;
        title: string;
        genre: string;
        perfect_at: string;
      }>(
        tx,
        sql`SELECT m.id,m.title,m.genre,to_char(t.perfect_at,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS perfect_at FROM mg_rating_moments t JOIN mg_ratings r ON r.id=t.rating_id JOIN mg_movies m ON m.id=r.movie_id WHERE r.user_id=${p.user_id} AND r.value=10 AND (${sourceKey}='' OR ${sourceKey}='anniversary:'||m.id||':'||${p.local_day}) AND (t.perfect_at AT TIME ZONE 'UTC' AT TIME ZONE ${p.quiz_timezone})::date=((${now.toISOString()}::timestamptz AT TIME ZONE ${p.quiz_timezone})::date-interval '1 year')::date ORDER BY m.id LIMIT 1`,
      )
    )[0];
    if (!film) return null;
    const related = await rows<{ id: number; title: string }>(
      tx,
      sql`SELECT m.id,m.title FROM mg_movies m WHERE m.id<>${film.id} AND m.created_at>${film.perfect_at}::timestamp AND m.created_at<=${now.toISOString()}::timestamp AND NOT EXISTS(SELECT 1 FROM mg_watches w WHERE w.user_id=${p.user_id} AND w.movie_id=m.id) AND EXISTS(SELECT 1 FROM unnest(string_to_array(m.genre,',')) a JOIN unnest(string_to_array(${film.genre},',')) b ON lower(btrim(a))=lower(btrim(b)) WHERE btrim(a)<>'') ORDER BY m.created_at DESC,m.id LIMIT 2`,
    );
    return {
      key: `anniversary:${film.id}:${p.local_day}`,
      expires: new Date(now.getTime() + 12 * 3600000),
      reply: reply(
        `🎞 ${publicText(p.username, 80)}, ровно год назад ты поставил 10/10 фильму «${publicText(film.title, 180)}». Оценка всё ещё максимальная. Не пора ли пересмотреть?${related.length ? "\nНашлись и непросмотренные истории того же жанра, добавленные с тех пор." : ""}`,
        [
          { text: "Открыть фильм", path: `/movie/${film.id}` },
          ...related.map((m) => ({
            text: `Новое: ${publicText(m.title, 48)}`,
            path: `/movie/${m.id}`,
          })),
        ],
      ),
    };
  }
  const comments = await rows<{
    id: number;
    movie_id: number;
    username: string;
    title: string;
    shared: number;
    gap: number;
    actor_id: number;
    actor_telegram_id: string;
  }>(
    tx,
    sql`SELECT c.id,c.movie_id,u.username,m.title,affinity.shared,affinity.gap,c.user_id AS actor_id,ac.telegram_id AS actor_telegram_id FROM mg_comments c JOIN mg_users u ON u.id=c.user_id JOIN mg_movies m ON m.id=c.movie_id JOIN mg_tg_retention_preferences ap ON ap.user_id=c.user_id JOIN mg_telegram_connections ac ON ac.user_id=c.user_id JOIN mg_tg_retention_preferences rp ON rp.user_id=${p.user_id} JOIN LATERAL(SELECT count(*)::int AS shared,avg(abs(a.value-b.value))::float8 AS gap FROM mg_ratings a JOIN mg_ratings b ON b.movie_id=a.movie_id AND b.user_id=c.user_id WHERE a.user_id=${p.user_id} AND a.value BETWEEN 0.5 AND 10 AND b.value BETWEEN 0.5 AND 10) affinity ON true WHERE c.user_id<>${p.user_id} AND (${sourceKey}='' OR ${sourceKey}='social:'||c.id) AND ap.share_reviews AND ac.enabled AND ac.share_ratings AND NOT u.is_suspended AND NOT c.spoiler AND c.parent_id IS NULL AND length(btrim(c.body))>=80 AND c.created_at>=rp.social_since AND c.created_at>=ap.share_reviews_since AND c.created_at>${now.toISOString()}::timestamp-interval '24 hours' AND c.created_at<=${now.toISOString()}::timestamp AND affinity.shared>=10 AND affinity.gap<=1.425 AND EXISTS(SELECT 1 FROM mg_friendships f WHERE f.status='accepted' AND ((f.from_id=${p.user_id} AND f.to_id=c.user_id) OR(f.to_id=${p.user_id} AND f.from_id=c.user_id))) AND NOT EXISTS(SELECT 1 FROM mg_tg_retention_events e WHERE e.user_id=${p.user_id} AND e.source_key='social:'||c.id AND e.source_key<>${sourceKey}) ORDER BY affinity.gap,c.created_at DESC,c.id LIMIT 1`,
  );
  const comment = comments[0];
  if (
    !comment ||
    (await telegramIdentity(tx, comment.actor_telegram_id)) !== comment.actor_id
  )
    return null;
  const score = retentionAffinity(comment.shared, comment.gap);
  if (score === null) return null;
  return {
    key: `social:${comment.id}`,
    expires: new Date(now.getTime() + 6 * 3600000),
    reply: reply(
      `🍿 Друг с близкими оценками — ${publicText(comment.username, 80)} — оставил комментарий к «${publicText(comment.title, 180)}».\nСходство оценок: ${score}% по ${comment.shared} общим фильмам. Это сравнение баллов, не гарантия согласия. Сам текст и спойлеры в Telegram не пересылаем.`,
      [
        {
          text: "Читать комментарий",
          path: `/movie/${comment.movie_id}?discussion=1&comment=${comment.id}`,
        },
      ],
    ),
  };
}

/** Daily/weekly reservations are serialized per user and survive outbox retries. */
export async function queueRetention(now = new Date()) {
  if (process.env.TELEGRAM_RETENTION_ENABLED !== "true")
    return { queued: 0, status: "disabled" };
  if (!(await retentionReady())) return { queued: 0, status: "unavailable" };
  const users = await rows<{ user_id: number }>(
    db,
    sql`SELECT p.user_id FROM mg_tg_retention_preferences p JOIN mg_telegram_connections c ON c.user_id=p.user_id WHERE c.enabled AND (p.streak OR p.anniversary OR p.social) ORDER BY p.last_checked_at NULLS FIRST,p.user_id LIMIT 50`,
  );
  let queued = 0;
  for (const { user_id } of users)
    queued += await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT id FROM mg_users WHERE id=${user_id} FOR UPDATE`,
      );
      await tx.execute(
        sql`UPDATE mg_tg_retention_preferences SET last_checked_at=${now.toISOString()}::timestamp WHERE user_id=${user_id}`,
      );
      const p = await preferences(tx, user_id, now);
      if (
        !p ||
        p.local_hour < 9 ||
        p.local_hour >= 22 ||
        (await telegramIdentity(tx, p.telegram_id)) !== user_id
      )
        return 0;
      const reserved = await rows(
        tx,
        sql`SELECT 1 FROM mg_tg_retention_events WHERE user_id=${user_id} AND (local_day=${p.local_day} OR created_at>${now.toISOString()}::timestamp-interval '7 days') GROUP BY user_id HAVING bool_or(local_day=${p.local_day} OR created_at>${now.toISOString()}::timestamp-interval '24 hours') OR count(*)>=3`,
      );
      if (reserved.length) return 0;
      for (const kind of ["streak", "anniversary", "social"] as const) {
        const next = await candidate(tx, p, kind, now);
        if (!next) continue;
        if (
          (
            await rows(
              tx,
              sql`SELECT 1 FROM mg_tg_retention_events WHERE user_id=${user_id} AND source_key=${next.key}`,
            )
          ).length
        )
          continue;
        const job = (
          await rows<{ id: number }>(
            tx,
            sql`INSERT INTO mg_telegram_outbox(user_id,chat_id,category,dedupe_key) VALUES(${user_id},${p.telegram_id},'retention',${`retention:${user_id}:${p.local_day}`}) ON CONFLICT DO NOTHING RETURNING id`,
          )
        )[0];
        if (!job) return 0;
        await tx.execute(
          sql`INSERT INTO mg_tg_retention_events(user_id,outbox_id,kind,source_key,local_day,expires_at,created_at) VALUES(${user_id},${job.id},${kind},${next.key},${p.local_day},${next.expires.toISOString()}::timestamp,${now.toISOString()}::timestamp)`,
        );
        return 1;
      }
      return 0;
    });
  return { queued, status: "ok" };
}
/** Rebuild from current source/consent just before sending; never trust a stale payload. */
export async function retentionReply(
  tx: Queryable,
  jobId: number,
  userId: number,
  now = new Date(),
): Promise<BotReply | null> {
  if (
    process.env.TELEGRAM_RETENTION_ENABLED !== "true" ||
    !(await retentionReady(tx))
  )
    return null;
  const e = (
    await rows<{ kind: Kind; source_key: string; local_day: string }>(
      tx,
      sql`SELECT * FROM mg_tg_retention_events WHERE outbox_id=${jobId} AND user_id=${userId} AND expires_at>${now.toISOString()}::timestamp`,
    )
  )[0];
  const p = await preferences(tx, userId, now);
  if (
    !e ||
    !p ||
    e.local_day !== p.local_day ||
    p.local_hour < 9 ||
    p.local_hour >= 22 ||
    (await telegramIdentity(tx, p.telegram_id)) !== userId
  )
    return null;
  const next = await candidate(tx, p, e.kind, now, e.source_key);
  return next?.key === e.source_key ? next.reply : null;
}
