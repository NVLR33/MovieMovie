import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { RequestError, readJsonObject } from "@/lib/request-validation";
import { featureApiFailure } from "@/lib/feature-api-error";
import {
  assistantSnapshot,
  changeAssistantSettings,
} from "@/lib/telegram-assistant-server";
const headers = { "Cache-Control": "private, no-store" };
export async function GET() {
  try {
    const user = await getUser();
    if (!user) throw new RequestError("Войди в аккаунт", 401);
    return NextResponse.json(await assistantSnapshot(user.id), { headers });
  } catch (e) {
    return featureApiFailure(e, "telegram");
  }
}
export async function POST(req: Request) {
  try {
    const body = await readJsonObject(req),
      user = await getUser();
    if (!user) throw new RequestError("Войди в аккаунт", 401);
    await changeAssistantSettings(user.id, body);
    return NextResponse.json(await assistantSnapshot(user.id), { headers });
  } catch (e) {
    return featureApiFailure(e, "telegram");
  }
}
