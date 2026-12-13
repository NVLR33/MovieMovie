import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { telegramIdentity } from "./telegram-identity-server";
import { publicText, siteLink, type BotReply } from "./telegram-assistant";
import {
  escapeHtml,
  rankCompany,
  type SocialUpdate,
  type CompanyFilm,
} from "./telegram-social";
import {
  TelegramDeliveryError,
  telegramCall,
} from "./telegram-assistant-server";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function rows<T>(tx: Pick<Tx, "execute">, query: ReturnType<typeof sql>) {
  return (await tx.execute(query)).rows as T[];
}
async function catalogue(tx: Pick<Tx, "execute">, query: string) {
  const literal = query.replace(/[\\%_]/g, "\\$&");
  return rows<CompanyFilm>(
    tx,
    sql`SELECT id,title,genre,year,poster,category FROM mg_movies WHERE title ILIKE ${"%" + literal + "%"} ESCAPE '\\' OR coalesce(original_title,'') ILIKE ${"%" + literal + "%"} ESCAPE '\\' ORDER BY title,id LIMIT 10`,
  );
}
function photoUrl(raw: string) {
  if (!raw.trim()) return undefined;
  try {
    const u = new URL(raw, siteLink("/")!);
    return u.protocol === "https:" && !u.username && !u.password
      ? u.href
      : undefined;
  } catch {
    return undefined;
  }
}
export async function handleSocialUpdate(u: SocialUpdate) {
  if (process.env.TELEGRAM_SOCIAL_ENABLED !== "true") return "disabled";
  if (u.kind === "inline") {
    const accepted = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${`telegram:${u.telegramId}`},0))`,
      );
      const exists = await rows(
        tx,
        sql`INSERT INTO mg_telegram_updates(update_id,telegram_id)VALUES(${u.id},${u.telegramId})ON CONFLICT DO NOTHING RETURNING update_id`,
      );
      if (!exists.length) return false;
      const [rate] = await rows<{ n: number }>(
        tx,
        sql`SELECT count(*)::int n FROM mg_telegram_updates WHERE telegram_id=${u.telegramId} AND created_at>now()-interval '1 minute'`,
      );
      return rate.n <= 20;
    });
    if (!accepted) return "limited";
    try {
      const films = u.query.length >= 2 ? await catalogue(db, u.query) : [];
      await telegramCall("answerInlineQuery", {
        inline_query_id: u.queryId,
        cache_time: 30,
        is_personal: true,
        results: films.map((f) => ({
          type: "article",
          id: String(f.id),
          title: publicText(f.title, 200),
          description: `${f.year} · ${publicText(f.category, 40)} · ${publicText(f.genre, 120)}`,
          thumbnail_url: photoUrl(f.poster),
          input_message_content: {
            message_text: `🎬 <b>${escapeHtml(publicText(f.title, 200))}</b> (${f.year})\n${escapeHtml(publicText(f.genre, 200))}\n<a href="${escapeHtml(siteLink(`/movie/${f.id}`)!)}">Открыть карточку moviemovie</a>`,
            parse_mode: "HTML",
            link_preview_options: {
              url: siteLink(`/movie/${f.id}`),
              prefer_large_media: true,
            },
          },
          reply_markup: {
            inline_keyboard: [
              [{ text: "О фильме", url: siteLink(`/movie/${f.id}`) }],
            ],
          },
        })),
      });
    } catch (e) {
      if (e instanceof TelegramDeliveryError && [400, 403].includes(e.code))
        return "expired";
      await db.execute(
        sql`DELETE FROM mg_telegram_updates WHERE update_id=${u.id}`,
      );
      throw e;
    }
    return "handled";
  }
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`telegram:${u.telegramId}`},0))`,
    );
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`telegram-group:${u.chatId}`},0))`,
    );
    const inserted = await rows(
      tx,
      sql`INSERT INTO mg_telegram_updates(update_id,telegram_id)VALUES(${u.id},${u.telegramId})ON CONFLICT DO NOTHING RETURNING update_id`,
    );
    if (!inserted.length) return "duplicate";
    if (u.command === "removed") {
      await tx.execute(
        sql`DELETE FROM mg_tg_group_members WHERE chat_id=${u.chatId}`,
      );
      await tx.execute(
        sql`UPDATE mg_tg_group_chats SET enabled=false WHERE chat_id=${u.chatId}`,
      );
      await tx.execute(
        sql`UPDATE mg_telegram_outbox SET status='dead',payload=null,finished_at=now() WHERE chat_id=${u.chatId} AND status='pending'`,
      );
      return "removed";
    }
    const [rate] = await rows<{ n: number }>(
      tx,
      sql`SELECT count(*)::int n FROM mg_telegram_updates WHERE telegram_id=${u.telegramId} AND created_at>now()-interval '1 minute'`,
    );
    if (rate.n > 20) {
      // Consent withdrawal must work even when the sender exhausted the reply quota.
      if (u.command === "leave") {
        await tx.execute(
          sql`DELETE FROM mg_tg_group_members WHERE chat_id=${u.chatId} AND telegram_id=${u.telegramId}`,
        );
        return "handled";
      }
      return "limited";
    }
    await tx.execute(
      sql`INSERT INTO mg_tg_group_chats(chat_id)VALUES(${u.chatId})ON CONFLICT(chat_id) DO UPDATE SET enabled=true`,
    );
    await tx.execute(
      sql`DELETE FROM mg_tg_group_members WHERE chat_id=${u.chatId} AND joined_at<=now()-interval '30 days'`,
    );
    const reply = async (value: BotReply) => {
      await tx.execute(
        sql`INSERT INTO mg_telegram_outbox(chat_id,category,payload)VALUES(${u.chatId},'command',${JSON.stringify(value)}::jsonb)`,
      );
      return "handled";
    };
    if (u.command === "leave") {
      await tx.execute(
        sql`DELETE FROM mg_tg_group_members WHERE chat_id=${u.chatId} AND telegram_id=${u.telegramId}`,
      );
      return reply({
        text: "Твои вкусы больше не участвуют в подборе этой группы. /join — участвовать снова.",
      });
    }
    if (u.command === "help")
      return reply({
        text: "🎬 Кино для компании\n/join — согласиться учитывать мои вкусы и исключать просмотренное\n/leave — отозвать согласие\n/members — сколько участников в подборе\n/random — подобрать фильм компании\n\nБот не видит список всех участников: участвуют только явно присоединившиеся (до 20). Оценки и история поимённо не публикуются. Обычные сообщения не обрабатываются. Перед подбором проверяем членство в чате; если Telegram не разрешит проверку, участник не учитывается.",
      });
    const id = await telegramIdentity(tx, u.telegramId);
    if (!id)
      return reply({
        text: "Для участия сначала привяжи Telegram на сайте, затем отправь /join в этой группе.",
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "Привязать аккаунт",
                url: siteLink("/profile?section=security")!,
              },
            ],
          ],
        },
      });
    if (u.command === "join") {
      await tx.execute(sql`SELECT id FROM mg_users WHERE id=${id} FOR UPDATE`);
      const [count] = await rows<{ n: number }>(
        tx,
        sql`SELECT count(*)::int n FROM mg_tg_group_members WHERE chat_id=${u.chatId}`,
      );
      const own = await rows(
        tx,
        sql`SELECT 1 FROM mg_tg_group_members WHERE chat_id=${u.chatId} AND user_id=${id}`,
      );
      if (count.n >= 20 && !own.length)
        return reply({
          text: "В подборе уже 20 участников. Это лимит одной компании.",
        });
      await tx.execute(
        sql`INSERT INTO mg_tg_group_members(chat_id,user_id,telegram_id)VALUES(${u.chatId},${id},${u.telegramId})ON CONFLICT(chat_id,user_id)DO UPDATE SET telegram_id=excluded.telegram_id,joined_at=now()`,
      );
      return reply({
        text: "Ты участвуешь: бот учитывает твои оценки жанров и исключает просмотренное при подборе для этой компании. Согласие действует 30 дней. /leave — выйти, /join — продлить. Личные оценки и история в чат не публикуются.",
      });
    }
    const members = await rows<{ user_id: number; telegram_id: string }>(
      tx,
      sql`SELECT user_id,telegram_id FROM mg_tg_group_members WHERE chat_id=${u.chatId} AND joined_at>now()-interval '30 days' ORDER BY user_id LIMIT 20`,
    );
    if (u.command === "members")
      return reply({
        text: `Согласий на участие: ${members.length} (не список всех участников чата). Перед подбором дополнительно проверяем привязку и членство. /join — участвовать, /leave — выйти.`,
      });
    if (
      !members.some((m) => m.user_id === id && m.telegram_id === u.telegramId)
    )
      return reply({
        text: "Сначала отправь /join: это согласие учитывать твои вкусы в этой группе.",
      });
    const slot = await rows(
      tx,
      sql`UPDATE mg_tg_group_chats SET last_pick_at=now() WHERE chat_id=${u.chatId} AND (last_pick_at IS NULL OR last_pick_at<now()-interval '20 seconds')RETURNING chat_id`,
    );
    if (!slot.length) return "limited";
    const verified = await Promise.all(
      members.map(async (m) => {
        if ((await telegramIdentity(tx, m.telegram_id)) !== m.user_id)
          return null;
        try {
          const result = await telegramCall("getChatMember", {
            chat_id: u.chatId,
            user_id: Number(m.telegram_id),
          });
          return (result &&
            ["creator", "administrator", "member"].includes(result.status)) ||
            (result?.status === "restricted" && result.is_member === true)
            ? m
            : null;
        } catch {
          return null;
        }
      }),
    );
    const active = verified.filter(
      (m): m is NonNullable<typeof m> => m !== null,
    );
    if (!active.length)
      return reply({
        text: "Не удалось подтвердить участников через Telegram. Проверь права бота в группе (для надёжной проверки членства нужен администратор) и повтори /join. Без проверки личные данные не используем.",
      });
    const films = await rows<CompanyFilm>(
      tx,
      sql`SELECT id,title,genre,year,poster,category FROM mg_movies WHERE category='Фильм' ORDER BY id LIMIT 10000`,
    );
    const ids = sql.join(
      active.map((m) => sql`${m.user_id}`),
      sql`, `,
    );
    const seen = await rows<{ user_id: number; movie_id: number }>(
      tx,
      sql`SELECT DISTINCT user_id,movie_id FROM mg_watches WHERE user_id IN (${ids})`,
    );
    const rated = await rows<{ user_id: number; genre: string; value: number }>(
      tx,
      sql`SELECT r.user_id,m.genre,r.value FROM mg_ratings r JOIN mg_movies m ON m.id=r.movie_id WHERE r.user_id IN (${ids})`,
    );
    const profiles = active.map((member) => {
      const buckets: Record<string, number[]> = {};
      for (const r of rated.filter(
        (r) =>
          r.user_id === member.user_id &&
          Number.isFinite(r.value) &&
          r.value >= 0.5 &&
          r.value <= 10,
      ))
        for (const g of r.genre
          .split(",")
          .map((v) => v.trim().toLowerCase())
          .filter(Boolean))
          (buckets[g] ??= []).push(r.value);
      return {
        seen: seen
          .filter((s) => s.user_id === member.user_id)
          .map((s) => s.movie_id),
        genres: Object.fromEntries(
          Object.entries(buckets).map(([g, v]) => [
            g,
            v.reduce((a, b) => a + b, 0) / v.length,
          ]),
        ),
      };
    });
    const ranked = rankCompany(films, profiles);
    if (!ranked.length)
      return reply({
        text: "Не нашёл непросмотренный фильм для всей компании в доступном каталоге. Просмотренное не возвращаю в подбор.",
      });
    const best = ranked.filter((r) => r.score >= ranked[0].score - 0.35),
      pick = best[randomInt(best.length)].film;
    return reply({
      text: `🎬 Кино для компании: «${publicText(pick.title, 200)}» (${pick.year})\n${publicText(pick.genre, 200)}\n\nУчтено участников: ${active.length} из ${members.length} согласившихся. Исключено просмотренное любым из учтённых. Баланс жанровых оценок — рекомендация, не гарантия идеального совпадения. Если оценок мало, выбор нейтральный.`,
      reply_markup: {
        inline_keyboard: [
          [{ text: "Открыть фильм", url: siteLink(`/movie/${pick.id}`)! }],
        ],
      },
    });
  });
}
