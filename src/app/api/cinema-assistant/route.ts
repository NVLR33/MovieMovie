import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { db } from "@/db";
import {
  askCinemaAssistant,
  assistantRateLimit,
  confirmCinemaAssistant,
} from "@/lib/cinema-assistant-server";
import { readJsonObject, RequestError } from "@/lib/request-validation";
const headers = { "Cache-Control": "private, no-store" };
export async function POST(req: Request) {
  try {
    const body = await readJsonObject(req),
      user = await getUser();
    if (user?.isSuspended) throw new RequestError("Аккаунт недоступен", 403);
    assistantRateLimit(user ? `user:${user.id}` : "guest");
    if (body.action === "query") {
      if (typeof body.text !== "string")
        throw new RequestError("Напиши запрос");
      return NextResponse.json(
        await db.transaction((tx) =>
          askCinemaAssistant(tx, user?.id ?? null, body.text),
        ),
        { headers },
      );
    }
    if (body.action === "confirm") {
      if (!user) throw new RequestError("Войди в аккаунт", 401);
      if (typeof body.id !== "string")
        throw new RequestError("Неверный черновик");
      return NextResponse.json(await confirmCinemaAssistant(user.id, body.id), {
        headers,
      });
    }
    throw new RequestError("Неизвестное действие");
  } catch (e) {
    if (e instanceof RequestError)
      return NextResponse.json(
        { error: e.message },
        { status: e.status, headers },
      );
    // Do not log private queries, review drafts, SQL parameters or account data.
    console.error("[CINEMA-ASSISTANT] Request unavailable");
    return NextResponse.json(
      {
        error:
          "Помощник временно недоступен. Обычный каталог продолжает работать.",
      },
      { status: 503, headers },
    );
  }
}
