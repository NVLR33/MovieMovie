import { and, asc, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  birthdayProfiles,
  birthdayAwards,
  users,
  friendships,
  favorites,
  movies,
  popcornLedger,
  cinemaPets,
} from '@/db/schema';
import { ensurePet } from './cinema-pet-server';
import {
  BIRTHDAY_GIFT,
  birthdayClock,
  birthdayDistance,
  birthdayTimezone,
  birthdayVisible,
  validBirthday,
  type BirthdaySnapshot,
  type BirthdayVisibility,
} from './birthdays';
import { RequestError } from './request-validation';

const CHANGE_DELAY = 30 * 86400000;
export async function birthdaySnapshot(
  userId: number,
  now = new Date(),
): Promise<BirthdaySnapshot> {
  const [profile] = await db
    .select()
    .from(birthdayProfiles)
    .where(eq(birthdayProfiles.userId, userId))
    .limit(1);
  const settings = profile || {
    day: null,
    month: null,
    visibility: 'hidden',
    calendar: false,
    timezone: 'UTC',
    festive: true,
    changedAt: null,
    seenYear: null,
  };
  const clock = birthdayClock(now, settings.timezone);
  const today = Boolean(
    settings.day &&
    settings.month &&
    birthdayDistance(
      { day: settings.day, month: settings.month },
      now,
      settings.timezone,
    ) === 0,
  );
  const awards = await db
    .select({ year: birthdayAwards.year })
    .from(birthdayAwards)
    .where(eq(birthdayAwards.userId, userId))
    .orderBy(desc(birthdayAwards.year));
  const films = today
    ? await db
        .select({ id: movies.id, title: movies.title, poster: movies.poster })
        .from(favorites)
        .innerJoin(movies, eq(movies.id, favorites.movieId))
        .where(eq(favorites.userId, userId))
        .orderBy(desc(favorites.id))
        .limit(5)
    : [];
  return {
    settings: {
      day: settings.day,
      month: settings.month,
      visibility: settings.visibility as BirthdayVisibility,
      calendar: settings.calendar,
      timezone: settings.timezone,
      festive: settings.festive,
      changeAfter: settings.changedAt
        ? new Date(settings.changedAt.getTime() + CHANGE_DELAY).toISOString()
        : null,
    },
    today,
    year: clock.year,
    seen: settings.seenYear === clock.year,
    claimed: awards.some((a) => a.year === clock.year),
    awards: awards.map((a) => a.year),
    gift: BIRTHDAY_GIFT,
    favorites: films,
  };
}
export async function mutateBirthday(
  userId: number,
  body: Record<string, unknown>,
  now = new Date(),
) {
  await db.transaction(async (tx) => {
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for('update');
    await tx.insert(birthdayProfiles).values({ userId }).onConflictDoNothing();
    const [profile] = await tx
      .select()
      .from(birthdayProfiles)
      .where(eq(birthdayProfiles.userId, userId))
      .for('update');
    if (body.action === 'save') {
      const clear = body.day === null && body.month === null;
      if (!clear && !validBirthday(body.day, body.month))
        throw new RequestError('Проверь день и месяц рождения', 400);
      if (
        !['hidden', 'friends', 'all'].includes(String(body.visibility)) ||
        typeof body.calendar !== 'boolean' ||
        typeof body.festive !== 'boolean'
      )
        throw new RequestError('Проверь настройки видимости', 400);
      let timezone: string;
      try {
        timezone = birthdayTimezone(body.timezone);
      } catch {
        throw new RequestError('Выбери корректный часовой пояс', 400);
      }
      const changed = body.day !== profile.day || body.month !== profile.month;
      if (
        changed &&
        !clear &&
        profile.changedAt &&
        now.getTime() < profile.changedAt.getTime() + CHANGE_DELAY
      )
        throw new RequestError(
          'Дату можно менять раз в 30 дней. Скрыть или удалить её можно в любой момент.',
          409,
        );
      await tx
        .update(birthdayProfiles)
        .set({
          day: clear ? null : Number(body.day),
          month: clear ? null : Number(body.month),
          visibility: body.visibility as string,
          calendar: clear ? false : body.calendar,
          festive: body.festive,
          timezone,
          changedAt: changed && !clear ? now : profile.changedAt,
        })
        .where(eq(birthdayProfiles.userId, userId));
      return;
    }
    const clock = birthdayClock(now, profile.timezone);
    const today =
      profile.day &&
      profile.month &&
      birthdayDistance(
        { day: profile.day, month: profile.month },
        now,
        profile.timezone,
      ) === 0;
    if (!today)
      throw new RequestError(
        'Подарок и открытка доступны в день рождения',
        409,
      );
    if (body.action === 'dismiss') {
      await tx
        .update(birthdayProfiles)
        .set({ seenYear: clock.year })
        .where(eq(birthdayProfiles.userId, userId));
      return;
    }
    if (body.action !== 'claim')
      throw new RequestError('Неизвестное действие', 400);
    const awarded = await tx
      .insert(birthdayAwards)
      .values({ userId, year: clock.year, createdAt: now })
      .onConflictDoNothing()
      .returning({ id: birthdayAwards.id });
    if (!awarded.length) return; // Replays and concurrent clicks return the same committed state.
    await ensurePet(tx, userId); // Wallet exists without implicitly adopting a pet.
    const entry = await tx
      .insert(popcornLedger)
      .values({
        userId,
        sourceKey: `birthday:${clock.year}`,
        kind: 'birthday',
        delta: BIRTHDAY_GIFT,
        experienceDelta: 0,
        createdAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: popcornLedger.id });
    if (entry.length)
      await tx
        .update(cinemaPets)
        .set({ balance: sql`${cinemaPets.balance} + ${BIRTHDAY_GIFT}` })
        .where(eq(cinemaPets.userId, userId));
  });
  return birthdaySnapshot(userId, now);
}
async function friendIds(userId: number) {
  const rows = await db
    .select({ from: friendships.fromId, to: friendships.toId })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, 'accepted'),
        or(eq(friendships.fromId, userId), eq(friendships.toId, userId)),
      ),
    );
  return [...new Set(rows.map((r) => (r.from === userId ? r.to : r.from)))];
}
export async function birthdayDirectory(
  viewerId: number,
  month: number,
  cursor = 0,
) {
  // No day, timezone, claim timestamps or exact-date-derived sort keys in this projection.
  const rows = await db
    .select({ id: users.id, username: users.username, avatar: users.avatar })
    .from(birthdayProfiles)
    .innerJoin(users, eq(users.id, birthdayProfiles.userId))
    .where(
      and(
        eq(birthdayProfiles.month, month),
        eq(birthdayProfiles.calendar, true),
        eq(users.isSuspended, false),
        gt(users.id, cursor),
      ),
    )
    .orderBy(asc(users.id))
    .limit(25);
  return {
    people: rows.slice(0, 24),
    nextCursor: rows.length > 24 ? rows[23].id : null,
    month,
  };
}
export async function birthdayUpcoming(viewerId: number, now = new Date()) {
  const ids = await friendIds(viewerId);
  if (!ids.length) return { people: [] };
  const [viewer] = await db
    .select({ timezone: birthdayProfiles.timezone })
    .from(birthdayProfiles)
    .where(eq(birthdayProfiles.userId, viewerId))
    .limit(1);
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      avatar: users.avatar,
      day: birthdayProfiles.day,
      month: birthdayProfiles.month,
    })
    .from(birthdayProfiles)
    .innerJoin(users, eq(users.id, birthdayProfiles.userId))
    .where(
      and(
        inArray(users.id, ids),
        inArray(birthdayProfiles.visibility, ['friends', 'all']),
        eq(users.isSuspended, false),
      ),
    );
  const people = rows
    .filter((r) => r.day && r.month)
    .map((r) => ({
      ...r,
      days: birthdayDistance(
        { day: r.day!, month: r.month! },
        now,
        viewer?.timezone || 'UTC',
      ),
    }))
    .filter((r) => r.days <= 30)
    .sort((a, b) => a.days - b.days || a.id - b.id);
  return { people };
}
export async function birthdayPublic(
  viewerId: number | null,
  targetId: number,
) {
  const [row] = await db
    .select({
      day: birthdayProfiles.day,
      month: birthdayProfiles.month,
      visibility: birthdayProfiles.visibility,
    })
    .from(birthdayProfiles)
    .innerJoin(users, eq(users.id, birthdayProfiles.userId))
    .where(and(eq(users.id, targetId), eq(users.isSuspended, false)))
    .limit(1);
  if (!row?.day || !row.month) return { birthday: null };
  const isFriend = viewerId
    ? (await friendIds(viewerId)).includes(targetId)
    : false;
  return {
    birthday: birthdayVisible(row.visibility, isFriend, viewerId === targetId)
      ? { day: row.day, month: row.month }
      : null,
  };
}
