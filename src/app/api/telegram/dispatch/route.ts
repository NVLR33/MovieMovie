import { queueRetention } from "@/lib/telegram-retention-server";
import { queueDailyQuizzes } from "@/lib/telegram-quiz-server";
import { NextResponse } from "next/server";
import { secretMatches } from "@/lib/telegram-assistant";
import {
  assistantReady,
  dispatchAssistant,
} from "@/lib/telegram-assistant-server";
import { featureApiFailure } from "@/lib/feature-api-error";
export async function POST(req: Request) {
  const bearer = req.headers.get("authorization");
  if (
    !bearer?.startsWith("Bearer ") ||
    !secretMatches(bearer.slice(7), process.env.TELEGRAM_DISPATCH_SECRET)
  )
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!assistantReady())
    return NextResponse.json(
      { error: "Assistant is not configured" },
      { status: 503 },
    );
  try {
    let queued = 0,
      dailyStatus = "ok";
    try {
      queued = await queueDailyQuizzes();
    } catch {
      dailyStatus = "unavailable";
      console.error("[TELEGRAM] Daily quiz enqueue unavailable");
    }
    let retentionQueued = 0,
      retentionStatus = "disabled";
    try {
      const result = await queueRetention();
      retentionQueued = result.queued;
      retentionStatus = result.status;
    } catch {
      retentionStatus = "unavailable";
      console.error("[TELEGRAM] Retention enqueue unavailable");
    }
    return NextResponse.json(
      {
        ...(await dispatchAssistant(20)),
        queued,
        dailyStatus,
        retentionQueued,
        retentionStatus,
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (e) {
    return featureApiFailure(e, "telegram");
  }
}
