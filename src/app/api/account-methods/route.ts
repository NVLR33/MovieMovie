import { NextRequest, NextResponse } from 'next/server';
import { getUser, accountSession } from '@/lib/auth';
import { readJsonObject, RequestError } from '@/lib/request-validation';
import { databaseErrorCode } from '@/lib/auth-errors';
import {
  accountMethodsSnapshot,
  confirmEmailLink,
  createYandexLink,
  linkTelegram,
  requestEmailLink,
} from '@/lib/account-methods-server';
const headers = { 'Cache-Control': 'private, no-store' };
function failure(error: unknown) {
  if (error instanceof RequestError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status, headers },
    );
  if (databaseErrorCode(error) === '23505')
    return NextResponse.json(
      {
        error:
          'Этот способ уже используется. Аккаунты не объединяются автоматически.',
      },
      { status: 409, headers },
    );
  console.error('[ACCOUNT-METHODS] Request failed', {
    code: databaseErrorCode(error),
  });
  return NextResponse.json(
    { error: 'Не удалось обновить способы входа. Попробуй позже.' },
    { status: 500, headers },
  );
}
export async function GET() {
  try {
    const user = await getUser();
    if (!user) throw new RequestError('Войди в аккаунт', 401);
    return NextResponse.json(
      await accountMethodsSnapshot(user, await accountSession(user)),
      { headers },
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(req: NextRequest) {
  try {
    const body = await readJsonObject(req),
      user = await getUser();
    if (!user) throw new RequestError('Войди в аккаунт', 401);
    const session = await accountSession(user);
    if (body.action === 'telegram')
      await linkTelegram(user.id, session, body.telegramData);
    else if (body.action === 'email-request')
      await requestEmailLink(user.id, session, body.email, body.password);
    else if (body.action === 'email-confirm')
      await confirmEmailLink(user.id, session, body.code);
    else if (body.action === 'yandex')
      return NextResponse.json(
        { url: await createYandexLink(user.id, session) },
        { headers },
      );
    else throw new RequestError('Неизвестное действие', 400);
    const updated = await getUser();
    if (!updated) throw new RequestError('Войди снова', 401);
    return NextResponse.json(
      await accountMethodsSnapshot(updated, await accountSession(updated)),
      { headers },
    );
  } catch (error) {
    return failure(error);
  }
}
