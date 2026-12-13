import { sql } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { databaseErrorCode } from "./auth-errors";
import { RequestError } from "./request-validation";

// Explicit projection and JSON lookup keep the existing inbox readable during
// rolling deployment, before the additive cleared_at migration is applied.
export const notificationInboxFields = {
  id: notifications.id,
  eventType: notifications.eventType,
  userId: notifications.userId,
  actorId: notifications.actorId,
  message: notifications.message,
  link: notifications.link,
  read: notifications.read,
  createdAt: notifications.createdAt,
};
export const visibleNotification = sql`(to_jsonb(${notifications})->>'cleared_at') IS NULL`;

/** Server identity only. Retain events used by recommendations/collectibles. */
export async function clearNotifications(userId: number, confirmed: unknown) {
  if (confirmed !== true)
    throw new RequestError("Подтверди очистку уведомлений");
  try {
    const result = await db.execute(sql`
      WITH cleared AS (
        UPDATE mg_notifications SET cleared_at=statement_timestamp(),read=true
        WHERE user_id=${userId} AND cleared_at IS NULL RETURNING id
      ) SELECT count(*)::int AS count FROM cleared
    `);
    return { ok: true, cleared: Number(result.rows[0].count) };
  } catch (error) {
    if (["42703", "42P01"].includes(databaseErrorCode(error) || ""))
      throw new RequestError(
        "Очистка пока недоступна: администратору нужно применить миграцию истории уведомлений.",
        503,
      );
    throw error;
  }
}
