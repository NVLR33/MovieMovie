import { and, asc, desc, eq, gt, sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  adminAudit,
  cinemaPets,
  movies,
  popcornLedger,
  premiereAwards,
  premiereCapsule,
  premierePreferences,
  users,
} from '@/db/schema';
import { ensurePet } from './cinema-pet-server';
import { databaseId, RequestError } from './request-validation';
import {
  PREMIERE_GIFT,
  premiereClock,
  premiereMessage,
  type PremiereSnapshot,
} from './site-premiere';

export async function premiereSnapshot(
  userId: number | null,
  now = new Date(),
): Promise<PremiereSnapshot> {
  const clock = premiereClock(now);
  const [preference] = userId
    ? await db
        .select()
        .from(premierePreferences)
        .where(eq(premierePreferences.userId, userId))
        .limit(1)
    : [];
  const awards = userId
    ? await db
        .select({ year: premiereAwards.year })
        .from(premiereAwards)
        .where(eq(premiereAwards.userId, userId))
        .orderBy(desc(premiereAwards.year))
    : [];
  const years = await db
    .selectDistinct({ year: premiereCapsule.year })
    .from(premiereCapsule)
    .innerJoin(users, eq(users.id, premiereCapsule.userId))
    .where(
      and(
        eq(users.isSuspended, false),
        sql`${premiereCapsule.year} <= ${clock.year}`,
      ),
    )
    .orderBy(desc(premiereCapsule.year));
  return {
    ...clock,
    serverNow: now.toISOString(),
    signedIn: Boolean(userId),
    seen: preference?.seenYear === clock.year,
    festive: preference?.festive ?? true,
    claimed: awards.some((a) => a.year === clock.year),
    gift: PREMIERE_GIFT,
    awards: awards.map((a) => a.year),
    years: [...new Set([clock.year, ...years.map((y) => y.year)])],
  };
}
const entryFields = {
  id: premiereCapsule.id,
  year: premiereCapsule.year,
  message: premiereCapsule.message,
  userId: users.id,
  username: users.username,
  movieId: movies.id,
  title: movies.title,
  poster: movies.poster,
};
export async function premiereEntries(
  year: number,
  viewerId: number | null,
  cursor = 0,
) {
  const entries = await db
    .select(entryFields)
    .from(premiereCapsule)
    .innerJoin(users, eq(users.id, premiereCapsule.userId))
    .innerJoin(movies, eq(movies.id, premiereCapsule.movieId))
    .where(
      and(
        eq(premiereCapsule.year, year),
        eq(users.isSuspended, false),
        gt(premiereCapsule.id, cursor),
      ),
    )
    .orderBy(asc(premiereCapsule.id))
    .limit(25);
  const [mine] = viewerId
    ? await db
        .select(entryFields)
        .from(premiereCapsule)
        .innerJoin(users, eq(users.id, premiereCapsule.userId))
        .innerJoin(movies, eq(movies.id, premiereCapsule.movieId))
        .where(
          and(
            eq(premiereCapsule.year, year),
            eq(premiereCapsule.userId, viewerId),
          ),
        )
        .limit(1)
    : [];
  return {
    entries: entries.slice(0, 24),
    nextCursor: entries.length > 24 ? entries[23].id : null,
    mine: mine || null,
  };
}
export async function mutatePremiere(
  userId: number,
  body: Record<string, unknown>,
  now = new Date(),
) {
  await db.transaction(async (tx) => {
    const [actor] = await tx
      .select({
        id: users.id,
        username: users.username,
        role: users.role,
        isSuspended: users.isSuspended,
      })
      .from(users)
      .where(eq(users.id, userId))
      .for('update');
    if (!actor || actor.isSuspended)
      throw new RequestError('Войди в аккаунт', 401);
    const clock = premiereClock(now);
    if (body.action === 'preferences') {
      if (typeof body.festive !== 'boolean')
        throw new RequestError('Проверь настройку оформления', 400);
      await tx
        .insert(premierePreferences)
        .values({ userId, festive: body.festive })
        .onConflictDoUpdate({
          target: premierePreferences.userId,
          set: { festive: body.festive },
        });
      return;
    }
    if (body.action === 'remove') {
      const id = databaseId(body.id);
      const [entry] = await tx
        .select()
        .from(premiereCapsule)
        .where(eq(premiereCapsule.id, id))
        .limit(1);
      if (!entry || (entry.userId !== userId && actor.role !== 'admin'))
        throw new RequestError('Запись не найдена или недоступна', 404);
      await tx.delete(premiereCapsule).where(eq(premiereCapsule.id, id));
      if (entry.userId !== userId)
        await tx
          .insert(adminAudit)
          .values({
            actorId: userId,
            actorName: actor.username,
            action: 'premiere_remove',
            targetType: 'premiere_capsule',
            targetId: id,
            summary: 'Удалена рекомендация из праздничной капсулы',
            details: { year: entry.year, userId: entry.userId },
          });
      return;
    }
    if (!clock.active)
      throw new RequestError(
        'Подарки и новые рекомендации откроются 30 сентября по Москве',
        409,
      );
    if (body.action === 'dismiss') {
      await tx
        .insert(premierePreferences)
        .values({ userId, seenYear: clock.year })
        .onConflictDoUpdate({
          target: premierePreferences.userId,
          set: { seenYear: clock.year },
        });
      return;
    }
    if (body.action === 'recommend') {
      const movieId = databaseId(body.movieId, 'фильм');
      let message: string;
      try {
        message = premiereMessage(body.message);
      } catch (error) {
        throw new RequestError(
          error instanceof Error ? error.message : 'Проверь записку',
          400,
        );
      }
      const [movie] = await tx
        .select({ id: movies.id })
        .from(movies)
        .where(eq(movies.id, movieId))
        .limit(1);
      if (!movie)
        throw new RequestError('Материал больше не доступен в каталоге', 404);
      await tx
        .insert(premiereCapsule)
        .values({ userId, year: clock.year, movieId, message, createdAt: now })
        .onConflictDoUpdate({
          target: [premiereCapsule.userId, premiereCapsule.year],
          set: { movieId, message },
        });
      return;
    }
    if (body.action !== 'claim')
      throw new RequestError('Неизвестное действие', 400);
    const award = await tx
      .insert(premiereAwards)
      .values({ userId, year: clock.year, createdAt: now })
      .onConflictDoNothing()
      .returning({ id: premiereAwards.id });
    if (!award.length) return;
    await ensurePet(tx, userId);
    const entry = await tx
      .insert(popcornLedger)
      .values({
        userId,
        sourceKey: `premiere:${clock.year}`,
        kind: 'premiere',
        delta: PREMIERE_GIFT,
        experienceDelta: 0,
        createdAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: popcornLedger.id });
    if (entry.length)
      await tx
        .update(cinemaPets)
        .set({ balance: sql`${cinemaPets.balance} + ${PREMIERE_GIFT}` })
        .where(eq(cinemaPets.userId, userId));
  });
  return premiereSnapshot(userId, now);
}
