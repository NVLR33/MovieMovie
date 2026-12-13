import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { readJsonObject, requestFailure } from "@/lib/request-validation";
import { executeSiteAction } from "@/lib/site-action-server";
export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user)
    return NextResponse.json(
      { error: "Войдите в аккаунт, чтобы продолжить" },
      { status: 401 },
    );
  try {
    return await executeSiteAction(user, await readJsonObject(req));
  } catch (error) {
    return requestFailure(error);
  }
}
