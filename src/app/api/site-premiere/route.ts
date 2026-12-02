import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import {
  readJsonObject,
  RequestError,
  requestFailure,
} from '@/lib/request-validation';
import {
  mutatePremiere,
  premiereEntries,
  premiereSnapshot,
} from '@/lib/site-premiere-server';
import { premiereClock, premiereYear } from '@/lib/site-premiere';
const headers = { 'Cache-Control': 'private, no-store' };
export async function GET(req: NextRequest) {
  try {
    const user = await getUser();
    const mode = req.nextUrl.searchParams.get('mode');
    if (mode === 'capsule') {
      let year: number;
      try {
        year = premiereYear(
          req.nextUrl.searchParams.get('year') || premiereClock().year,
        );
      } catch {
        throw new RequestError('Выбери доступный год капсулы', 400);
      }
      const cursor = Number(req.nextUrl.searchParams.get('cursor') || 0);
      if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor > 2147483647)
        throw new RequestError('Неверная страница капсулы', 400);
      return NextResponse.json(
        await premiereEntries(year, user?.id || null, cursor),
        { headers },
      );
    }
    if (mode) throw new RequestError('Неизвестный раздел', 400);
    return NextResponse.json(await premiereSnapshot(user?.id || null), {
      headers,
    });
  } catch (error) {
    const response = requestFailure(error);
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
}
export async function POST(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user)
      return NextResponse.json(
        { error: 'Войди, чтобы участвовать в празднике' },
        { status: 401, headers },
      );
    return NextResponse.json(
      await mutatePremiere(user.id, await readJsonObject(req)),
      { headers },
    );
  } catch (error) {
    const response = requestFailure(error);
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
}
