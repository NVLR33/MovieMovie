import { and, eq } from 'drizzle-orm';
import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from '@/db';
import { accountChallenges, accountIdentities, users } from '@/db/schema';
import { RequestError } from './request-validation';
import { sessionSecret, verifyTelegramLogin } from './auth-validation';
import {
  backupEmail,
  backupNeeded,
  backupPassword,
  type AccountMethods,
} from './account-methods';
import { accountMailReady, sendAccountCode } from './account-mail';

type Session = { hash: string; version: number; recent: boolean };
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export const accountTokenHash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const emailHash = (userId: number, session: Session, code: string) =>
  createHmac('sha256', sessionSecret())
    .update(`${userId}:${session.hash}:${code}`)
    .digest('hex');
function recent(session: Session) {
  if (!session.recent)
    throw new RequestError(
      'Для безопасности сначала повтори вход в свой аккаунт, затем вернись сюда. Подтверждение действует 10 минут.',
      428,
    );
}
async function actor(tx: Tx, userId: number, session: Session) {
  const [user] = await tx
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .for('update');
  if (!user || user.isSuspended || user.sessionVersion !== session.version)
    throw new RequestError('Сессия устарела. Войди снова.', 401);
  return user;
}
export async function accountMethodsSnapshot(
  user: typeof users.$inferSelect,
  session: Session,
): Promise<AccountMethods> {
  const identities = await db
    .select({ provider: accountIdentities.provider })
    .from(accountIdentities)
    .where(eq(accountIdentities.userId, user.id));
  const telegram = Boolean(
    user.telegramId || identities.some((i) => i.provider === 'telegram'),
  );
  const yandex = Boolean(
    (user.provider === 'yandex' && user.providerId) ||
    identities.some((i) => i.provider === 'yandex'),
  );
  const email = Boolean(user.passwordHash);
  return {
    email: email ? user.email : null,
    telegram,
    yandex,
    needsBackup: backupNeeded({ email, telegram, yandex }),
    recent: session.recent,
    available: {
      email: accountMailReady(),
      telegram: Boolean(
        process.env.TELEGRAM_BOT_TOKEN &&
        process.env.NEXT_PUBLIC_TELEGRAM_BOT_NAME,
      ),
      yandex: Boolean(
        process.env.YANDEX_CLIENT_ID && process.env.YANDEX_CLIENT_SECRET,
      ),
    },
  };
}
async function attach(
  tx: Tx,
  user: typeof users.$inferSelect,
  provider: 'telegram' | 'yandex',
  subject: string,
) {
  const [occupied] = await tx
    .select()
    .from(accountIdentities)
    .where(
      and(
        eq(accountIdentities.provider, provider),
        eq(accountIdentities.subject, subject),
      ),
    )
    .limit(1);
  const [existing] = await tx
    .select()
    .from(accountIdentities)
    .where(
      and(
        eq(accountIdentities.provider, provider),
        eq(accountIdentities.userId, user.id),
      ),
    )
    .limit(1);
  // Also protect legacy rows created by an older instance during rolling deployments.
  const [legacy] = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      provider === 'telegram'
        ? eq(users.telegramId, subject)
        : and(eq(users.provider, 'yandex'), eq(users.providerId, subject)),
    )
    .limit(1);
  if (
    (occupied && occupied.userId !== user.id) ||
    (legacy && legacy.id !== user.id)
  )
    throw new RequestError(
      'Этот способ входа уже привязан к другому профилю. Аккаунты не объединяются автоматически.',
      409,
    );
  if (
    (existing && existing.subject !== subject) ||
    (provider === 'telegram' &&
      user.telegramId &&
      user.telegramId !== subject) ||
    (provider === 'yandex' &&
      user.provider === 'yandex' &&
      user.providerId &&
      user.providerId !== subject)
  )
    throw new RequestError(
      'Другой аккаунт этого сервиса уже привязан. Замена здесь недоступна.',
      409,
    );
  if (!existing)
    await tx
      .insert(accountIdentities)
      .values({ userId: user.id, provider, subject });
  if (provider === 'telegram')
    await tx
      .update(users)
      .set({ telegramId: subject })
      .where(eq(users.id, user.id));
}
export async function linkTelegram(
  userId: number,
  session: Session,
  data: unknown,
) {
  recent(session);
  const bot = process.env.TELEGRAM_BOT_TOKEN;
  if (!bot) throw new RequestError('Telegram пока не настроен', 503);
  const now = Math.floor(Date.now() / 1000);
  if (!verifyTelegramLogin(data, bot, now) || now - data.auth_date > 300)
    throw new RequestError(
      'Подтверди Telegram заново: данные недействительны или устарели.',
      401,
    );
  await db.transaction(async (tx) => {
    const user = await actor(tx, userId, session);
    await attach(tx, user, 'telegram', String(data.id));
  });
}
export async function requestEmailLink(
  userId: number,
  session: Session,
  email: unknown,
  password: unknown,
) {
  recent(session);
  if (!accountMailReady())
    throw new RequestError(
      'Отправка писем пока не настроена. Можно привязать Яндекс.',
      503,
    );
  let mail: string, pass: string;
  try {
    mail = backupEmail(email);
    pass = backupPassword(password);
  } catch (e) {
    throw new RequestError(
      e instanceof Error ? e.message : 'Проверь почту и пароль',
    );
  }
  const code = String(randomInt(100000, 1000000)),
    hash = await bcrypt.hash(pass, 10),
    now = new Date();
  await db.transaction(async (tx) => {
    const user = await actor(tx, userId, session);
    if (user.passwordHash)
      throw new RequestError(
        'Почта и пароль уже подключены. Изменение пароля — отдельная операция.',
        409,
      );
    const [prior] = await tx
      .select()
      .from(accountChallenges)
      .where(
        and(
          eq(accountChallenges.userId, userId),
          eq(accountChallenges.purpose, 'email'),
        ),
      )
      .limit(1);
    if (prior && now.getTime() - prior.createdAt.getTime() < 60000)
      throw new RequestError('Повторная отправка доступна через минуту.', 429);
    const sameWindow = Boolean(
      prior && now.getTime() - prior.windowAt.getTime() < 3600000,
    );
    if (sameWindow && prior!.sends >= 5)
      throw new RequestError('Слишком много писем. Попробуй через час.', 429);
    const [occupied] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, mail))
      .limit(1);
    if (occupied && occupied.id !== userId)
      throw new RequestError(
        'Эта почта недоступна для привязки. Войди в существующий профиль или укажи другую.',
        409,
      );
    const value = {
      userId,
      purpose: 'email',
      target: mail,
      passwordHash: hash,
      tokenHash: emailHash(userId, session, code),
      sessionHash: session.hash,
      sessionVersion: session.version,
      expiresAt: new Date(now.getTime() + 600000),
      createdAt: now,
      attempts: 0,
      sends: sameWindow ? prior!.sends + 1 : 1,
      windowAt: sameWindow ? prior!.windowAt : now,
    };
    await tx
      .insert(accountChallenges)
      .values(value)
      .onConflictDoUpdate({
        target: [accountChallenges.userId, accountChallenges.purpose],
        set: value,
      });
  });
  // Sending is outside the DB lock. A mail failure never attaches the credential;
  // the same rate-limit cooldown still applies, preventing retries from spamming SMTP.
  await sendAccountCode(mail, code);
}
export async function confirmEmailLink(
  userId: number,
  session: Session,
  code: unknown,
) {
  recent(session);
  if (typeof code !== 'string' || !/^\d{6}$/.test(code))
    throw new RequestError('Введи шестизначный код из письма');
  const result = await db.transaction(async (tx) => {
    const user = await actor(tx, userId, session);
    const [challenge] = await tx
      .select()
      .from(accountChallenges)
      .where(
        and(
          eq(accountChallenges.userId, userId),
          eq(accountChallenges.purpose, 'email'),
        ),
      )
      .limit(1);
    if (
      !challenge ||
      challenge.sessionHash !== session.hash ||
      challenge.sessionVersion !== session.version ||
      challenge.expiresAt.getTime() <= Date.now() ||
      challenge.attempts >= 5
    )
      return 'Код устарел. Запроси новое письмо.';
    const matches = timingSafeEqual(
      Buffer.from(challenge.tokenHash, 'hex'),
      Buffer.from(emailHash(userId, session, code), 'hex'),
    );
    if (!matches) {
      await tx
        .update(accountChallenges)
        .set({ attempts: challenge.attempts + 1 })
        .where(eq(accountChallenges.id, challenge.id));
      return 'Неверный код. Проверь письмо.';
    }
    if (user.passwordHash) return 'Почта и пароль уже подключены.';
    await tx
      .update(users)
      .set({ email: challenge.target, passwordHash: challenge.passwordHash })
      .where(eq(users.id, userId));
    await tx
      .delete(accountChallenges)
      .where(eq(accountChallenges.id, challenge.id));
    return null;
  });
  // Throw after commit so failed-code counters cannot be rolled back by retries.
  if (result) throw new RequestError(result, 400);
}
export async function createYandexLink(userId: number, session: Session) {
  recent(session);
  if (!process.env.YANDEX_CLIENT_ID || !process.env.YANDEX_CLIENT_SECRET)
    throw new RequestError('Яндекс пока не настроен', 503);
  const token = randomBytes(32).toString('hex'),
    now = new Date();
  await db.transaction(async (tx) => {
    await actor(tx, userId, session);
    const value = {
      userId,
      purpose: 'yandex',
      tokenHash: accountTokenHash(token),
      target: '',
      sessionHash: session.hash,
      sessionVersion: session.version,
      expiresAt: new Date(now.getTime() + 600000),
      createdAt: now,
    };
    await tx
      .insert(accountChallenges)
      .values(value)
      .onConflictDoUpdate({
        target: [accountChallenges.userId, accountChallenges.purpose],
        set: value,
      });
  });
  return `/api/oauth/yandex?link=${token}`;
}
export async function beginYandexLink(
  userId: number,
  session: Session,
  token: string,
  state: string,
) {
  recent(session);
  await db.transaction(async (tx) => {
    await actor(tx, userId, session);
    const [challenge] = await tx
      .select()
      .from(accountChallenges)
      .where(
        and(
          eq(accountChallenges.userId, userId),
          eq(accountChallenges.purpose, 'yandex'),
        ),
      )
      .limit(1);
    if (
      !challenge ||
      challenge.tokenHash !== accountTokenHash(token) ||
      challenge.sessionHash !== session.hash ||
      challenge.sessionVersion !== session.version ||
      challenge.expiresAt.getTime() <= Date.now()
    )
      throw new RequestError(
        'Привязка устарела. Начни заново из профиля.',
        400,
      );
    await tx
      .update(accountChallenges)
      .set({ tokenHash: accountTokenHash(state) })
      .where(eq(accountChallenges.id, challenge.id));
  });
}
export async function finishYandexLink(
  userId: number,
  session: Session,
  state: string,
  subject: string,
) {
  await db.transaction(async (tx) => {
    const user = await actor(tx, userId, session);
    const [challenge] = await tx
      .select()
      .from(accountChallenges)
      .where(
        and(
          eq(accountChallenges.userId, userId),
          eq(accountChallenges.purpose, 'yandex'),
        ),
      )
      .limit(1);
    if (
      !challenge ||
      challenge.tokenHash !== accountTokenHash(state) ||
      challenge.sessionHash !== session.hash ||
      challenge.sessionVersion !== session.version ||
      challenge.expiresAt.getTime() <= Date.now()
    )
      throw new RequestError(
        'Привязка устарела. Начни заново из профиля.',
        400,
      );
    await attach(tx, user, 'yandex', subject);
    await tx
      .delete(accountChallenges)
      .where(eq(accountChallenges.id, challenge.id));
  });
}
