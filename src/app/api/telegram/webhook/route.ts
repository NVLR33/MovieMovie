import { telegramIdentity } from "@/lib/telegram-identity-server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { confirmCinemaAssistantTelegram } from "@/lib/cinema-assistant-server";
import { parseSocialUpdate } from "@/lib/telegram-social";
import { handleSocialUpdate } from "@/lib/telegram-social-server";
import { after, NextResponse } from "next/server";
import { parseAssistantUpdate, secretMatches } from "@/lib/telegram-assistant";
import {
  assistantReady,
  dispatchAssistant,
  handleAssistantUpdate,
  telegramCall,
} from "@/lib/telegram-assistant-server";
import { readJsonObject, RequestError } from "@/lib/request-validation";
import { featureApiFailure } from "@/lib/feature-api-error";
export async function POST(req: Request) {
  if (
    !secretMatches(
      req.headers.get("x-telegram-bot-api-secret-token"),
      process.env.TELEGRAM_WEBHOOK_SECRET,
    )
  )
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    if (!assistantReady())
      throw new RequestError("Assistant is not configured", 503);
    const raw = await readJsonObject(req);
    const social = parseSocialUpdate(raw);
    if (social) {
      await handleSocialUpdate(social);
      if (social.kind === "group")
        after(async () => {
          try {
            for (let attempt = 0; attempt < 2; attempt++) {
              const delivery = await dispatchAssistant(5);
              if (!delivery.deferred) break;
              if (attempt === 0)
                await new Promise((resolve) => setTimeout(resolve, 3100));
            }
          } catch {
            console.error("[TELEGRAM] Group delivery unavailable");
          }
        });
      return NextResponse.json({ ok: true });
    }
    const update = parseAssistantUpdate(raw);
    if (!update) return NextResponse.json({ ok: true });
    let result: string;
    if (update.callbackId && /^cin:confirm:[a-f0-9]{32}$/.test(update.text)) {
      const reply = await confirmCinemaAssistantTelegram(
        update.telegramId,
        update.text.slice(12),
      );
      const ownerId = await telegramIdentity(db, update.telegramId);
      await db.execute(
        sql`INSERT INTO mg_telegram_outbox(user_id,chat_id,category,dedupe_key,payload) VALUES(${ownerId},${update.telegramId},'command',${`cinema-confirm:${update.id}`},${JSON.stringify(reply)}::jsonb) ON CONFLICT DO NOTHING`,
      );
      result = "handled";
    } else result = await handleAssistantUpdate(update);
    after(async () => {
      if (update.callbackId) {
        try {
          await telegramCall("answerCallbackQuery", {
            callback_query_id: update.callbackId,
            text:
              result === "limited"
                ? "Слишком часто. Подожди минуту."
                : "Готово",
          });
        } catch {
          /* Expired callback must not undo a committed command. */
        }
      }
      try {
        // Keep interactive replies responsive without bypassing per-chat rate slots.
        for (let attempt = 0; attempt < 3; attempt++) {
          const delivery = await dispatchAssistant(5);
          if (!delivery.deferred) break;
          await new Promise((resolve) => setTimeout(resolve, 1100));
        }
      } catch {
        console.error("[TELEGRAM] Background delivery unavailable");
      }
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return featureApiFailure(e, "telegram");
  }
}
