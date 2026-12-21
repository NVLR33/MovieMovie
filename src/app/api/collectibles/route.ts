import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import {
  databaseId,
  readJsonObject,
  RequestError,
  requestFailure,
} from "@/lib/request-validation";
import {
  getCinemaCollectibles,
  getPublicCollectibles,
  mutateCinemaCollectibles,
} from "@/lib/cinema-collectibles-server";
const headers = { "Cache-Control": "private, no-store" };
export async function GET(req: NextRequest) {
  try {
    const target = req.nextUrl.searchParams.get("userId");
    if (target !== null)
      return NextResponse.json(
        { items: await getPublicCollectibles(databaseId(target)) },
        { headers },
      );
    const user = await getUser();
    if (!user) throw new RequestError("Войдите в аккаунт", 401);
    return NextResponse.json(await getCinemaCollectibles(user.id), { headers });
  } catch (error) {
    return requestFailure(
      error,
      "Не удалось загрузить коллекцию. Проверьте миграции базы.",
    );
  }
}
export async function POST(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user) throw new RequestError("Войдите в аккаунт", 401);
    return NextResponse.json(
      await mutateCinemaCollectibles(user.id, await readJsonObject(req)),
      { headers },
    );
  } catch (error) {
    return requestFailure(error, "Не удалось сохранить коллекцию");
  }
}
