import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { featureApiFailure } from '@/lib/feature-api-error';
import {
  databaseId,
  readJsonObject,
  RequestError,
} from '@/lib/request-validation';
import {
  birthdayDirectory,
  birthdayPublic,
  birthdaySnapshot,
  birthdayUpcoming,
  mutateBirthday,
} from '@/lib/birthdays-server';

const headers = { 'Cache-Control': 'private, no-store' };
export async function GET(req: NextRequest) {
  try {
    const user = await getUser();
    const target = req.nextUrl.searchParams.get('userId');
    if (target !== null)
      return NextResponse.json(
        await birthdayPublic(user?.id || null, databaseId(target)),
        { headers },
      );
    if (!user)
      return NextResponse.json(
        { error: 'Войди в аккаунт' },
        { status: 401, headers },
      );
    const mode = req.nextUrl.searchParams.get('mode');
    if (mode === 'upcoming')
      return NextResponse.json(await birthdayUpcoming(user.id), { headers });
    if (mode === 'calendar') {
      const month = Number(req.nextUrl.searchParams.get('month')),
        cursor = Number(req.nextUrl.searchParams.get('cursor') || 0);
      if (
        !Number.isInteger(month) ||
        month < 1 ||
        month > 12 ||
        !Number.isSafeInteger(cursor) ||
        cursor < 0 ||
        cursor > 2147483647
      )
        throw new RequestError('Неверные параметры календаря', 400);
      return NextResponse.json(
        await birthdayDirectory(user.id, month, cursor),
        { headers },
      );
    }
    if (mode) throw new RequestError('Неизвестный раздел', 400);
    return NextResponse.json(await birthdaySnapshot(user.id), { headers });
  } catch (error) {
    return featureApiFailure(error, 'birthdays');
  }
}
export async function POST(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user)
      return NextResponse.json(
        { error: 'Войди в аккаунт' },
        { status: 401, headers },
      );
    return NextResponse.json(
      await mutateBirthday(user.id, await readJsonObject(req)),
      { headers },
    );
  } catch (error) {
    return featureApiFailure(error, 'birthdays');
  }
}
