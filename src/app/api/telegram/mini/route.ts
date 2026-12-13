import { mediaAdmin } from "@/lib/telegram-media-server";
import { miniLibrary, miniFilmAction } from "@/lib/telegram-library-server";
import { clearNotifications } from "@/lib/notification-inbox-server";
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getUser } from "@/lib/auth";
import { readJsonObject, RequestError } from "@/lib/request-validation";
import { featureApiFailure } from "@/lib/feature-api-error";
import {
  issueMiniToken,
  verifyMiniInitData,
  verifyMiniToken,
} from "@/lib/telegram-mini-auth";
import { telegramIdentity } from "@/lib/telegram-identity-server";
import {
  assistantSnapshot,
  changeAssistantSettings,
} from "@/lib/telegram-assistant-server";
import {
  answerDaily,
  dailySnapshot,
  createDuel,
  duelHistory,
  duelAction,
} from "@/lib/telegram-quiz-server";
import { getOverview } from "@/lib/data";
import { gameModes } from "@/lib/cinema-practice";
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
export async function POST(req: Request) {
  try {
    if (process.env.TELEGRAM_MINI_APP_ENABLED !== "true")
      throw new RequestError("Mini App ещё не включено администратором.", 503);
    const body = await readJsonObject(req);
    if (body.action === "authenticate") {
      const data = verifyMiniInitData(
        body.initData,
        process.env.TELEGRAM_BOT_TOKEN || "",
      );
      if (!data)
        throw new RequestError(
          "Не удалось подтвердить запуск. Закрой приложение и снова открой его из Telegram.",
          401,
        );
      const id = await telegramIdentity(db, data.telegramId);
      if (!id)
        throw new RequestError(
          "Привяжи Telegram к существующему профилю на сайте: Профиль → Способы входа. Новый аккаунт автоматически не создаётся.",
          409,
        );
      const cookieUser = await getUser();
      if (cookieUser && cookieUser.id !== id)
        throw new RequestError(
          "В этом браузере открыт другой профиль сайта. Выйди из него и повторно открой Mini App.",
          409,
        );
      const result = await db.execute(
          sql`SELECT id,username,role,coalesce(xp,0) xp,session_version FROM mg_users WHERE id=${id} AND NOT is_suspended`,
        ),
        u = result.rows[0];
      if (!u) throw new RequestError("Войди в аккаунт заново", 401);
      const token = await issueMiniToken({
        id,
        telegramId: data.telegramId,
        sessionVersion: Number(u.session_version),
      });
      return NextResponse.json(
        {
          token,
          user: {
            id,
            username: u.username,
            xp: u.xp,
            isAdmin: u.role === "admin",
          },
          startDuel: data.start,
          startDaily: data.daily === true,
        },
        { headers },
      );
    }
    const authorization = req.headers.get("authorization");
    const principal = authorization?.startsWith("Bearer ")
      ? await verifyMiniToken(authorization.slice(7))
      : null;
    if (
      !principal ||
      (await telegramIdentity(db, principal.telegramId)) !== principal.id
    )
      throw new RequestError(
        "Сессия закончилась. Закрой и снова открой приложение.",
        401,
      );
    const result = await db.execute(
        sql`SELECT id,username,role,coalesce(xp,0) xp,session_version FROM mg_users WHERE id=${principal.id} AND NOT is_suspended`,
      ),
      u = result.rows[0];
    if (!u || u.session_version !== principal.sessionVersion)
      throw new RequestError("Сессия отозвана. Открой приложение заново.", 401);
    const userId = principal.id;
    let output: unknown;
    if (body.action === "bootstrap") {
      const notices = await db.execute(
        sql`SELECT id,message,link,coalesce(read,false) read,created_at AS "createdAt" FROM mg_notifications WHERE user_id=${userId} AND (to_jsonb(mg_notifications)->>'cleared_at') IS NULL ORDER BY created_at DESC,id DESC LIMIT 50`,
      );
      const duels = await db.execute(
        sql`SELECT id,phase,starts_at AS "startsAt" FROM mg_tg_duels WHERE (host_id=${userId} OR guest_id=${userId}) AND expires_at>now() ORDER BY created_at DESC LIMIT 5`,
      );
      output = {
        user: {
          id: userId,
          username: u.username,
          xp: u.xp,
          isAdmin: u.role === "admin",
        },
        notices: notices.rows,
        settings: await assistantSnapshot(userId),
        duels: duels.rows,
      };
    } else if (body.action === "notices-clear") {
      output = await clearNotifications(userId, body.confirmed);
    } else if (body.action === "notice-read") {
      if (
        !Number.isInteger(body.id) ||
        Number(body.id) < 1 ||
        Number(body.id) > 2147483647
      )
        throw new RequestError("Неверное уведомление");
      const updated = await db.execute(
        sql`UPDATE mg_notifications SET read=true WHERE id=${Number(body.id)} AND user_id=${userId} AND (to_jsonb(mg_notifications)->>'cleared_at') IS NULL RETURNING id`,
      );
      if (!updated.rows.length)
        throw new RequestError("Уведомление не найдено", 404);
      output = { ok: true };
    } else if (body.action === "settings") {
      if (
        !body.change ||
        typeof body.change !== "object" ||
        Array.isArray(body.change)
      )
        throw new RequestError("Неверная настройка");
      await changeAssistantSettings(
        userId,
        body.change as Record<string, unknown>,
      );
      output = await assistantSnapshot(userId);
    } else if (body.action === "daily") output = await dailySnapshot(userId);
    else if (body.action === "daily-answer") {
      if (typeof body.day !== "string" || typeof body.choice !== "number")
        throw new RequestError("Неверный ответ");
      output = await answerDaily(userId, body.day, body.choice);
    } else if (
      ["quiz-media-list", "quiz-media-save", "quiz-media-disable"].includes(
        String(body.action),
      )
    )
      output = await mediaAdmin(userId, body);
    else if (body.action === "duel-history") output = await duelHistory(userId);
    else if (body.action === "duel-create") {
      if (body.rematchId !== undefined && typeof body.rematchId !== "string")
        throw new RequestError("Неверная ссылка реванша");
      if (
        body.friendId !== undefined &&
        (!Number.isInteger(body.friendId) ||
          Number(body.friendId) <= 0 ||
          Number(body.friendId) > 2147483647)
      )
        throw new RequestError("Неверный друг");
      if (
        body.topic !== undefined &&
        !(
          ["mixed", "frames"].includes(String(body.topic)) ||
          (typeof body.topic === "string" &&
            body.topic.startsWith("theme:") &&
            body.topic.length > 6 &&
            body.topic.length <= 86)
        )
      )
        throw new RequestError("Неизвестная тема");
      output = await createDuel(userId, {
        friendId: body.friendId as number | undefined,
        rematchId:
          typeof body.rematchId === "string" ? body.rematchId : undefined,
        topic: body.topic as string | undefined,
      });
    } else if (
      [
        "duel-read",
        "duel-join",
        "duel-ready",
        "duel-cancel",
        "duel-answer",
      ].includes(String(body.action))
    )
      output = await duelAction(userId, {
        ...body,
        action: String(body.action).slice(5),
      });
    else if (body.action === "library") output = await miniLibrary(userId);
    else if (body.action === "film-action")
      output = await miniFilmAction(userId, body);
    else if (body.action === "catalogue")
      output = { films: await getOverview() };
    else if (body.action === "practice") {
      if (
        typeof body.game !== "string" ||
        !gameModes.some((m) => m.id === body.game) ||
        typeof body.score !== "number" ||
        !Number.isInteger(body.score) ||
        body.score < 0 ||
        body.score > 5
      )
        throw new RequestError("Неверный результат");
      await db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT id FROM mg_users WHERE id=${userId} FOR UPDATE`,
        );
        const recent = await tx.execute(
          sql`SELECT count(*)::int n FROM mg_game_scores WHERE user_id=${userId} AND created_at>now()-interval '1 minute'`,
        );
        if (Number(recent.rows[0].n) >= 12)
          throw new RequestError(
            "Слишком много сохранений. Подожди минуту.",
            429,
          );
        await tx.execute(
          sql`INSERT INTO mg_game_scores(user_id,game,score) VALUES(${userId},${body.game as string},${body.score as number})`,
        );
      });
      output = { ok: true };
    } else throw new RequestError("Неизвестное действие");
    return NextResponse.json(output, { headers });
  } catch (e) {
    return featureApiFailure(e, "telegram");
  }
}
