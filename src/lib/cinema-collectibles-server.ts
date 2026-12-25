import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { cinemaCollectibles, movies, users, watches } from "@/db/schema";
import {
  collectibleById,
  collectibleProgress,
  validateCollectibleSlots,
  type CollectibleAward,
} from "./cinema-collectibles";
import { RequestError } from "./request-validation";
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function progress(connection: Transaction | typeof db, userId: number) {
  const rows = await connection
    .select({
      movieId: watches.movieId,
      genre: movies.genre,
      category: movies.category,
    })
    .from(watches)
    .innerJoin(movies, eq(watches.movieId, movies.id))
    .where(eq(watches.userId, userId));
  return collectibleProgress(rows);
}
function serialize(
  rows: (typeof cinemaCollectibles.$inferSelect)[],
): CollectibleAward[] {
  return rows.flatMap((row) => {
    const card = collectibleById(row.collectibleId);
    return card
      ? [{ id: card.id, earnedAt: row.earnedAt.toISOString(), slot: row.slot }]
      : [];
  });
}
/** Shared authoritative eligibility for individual claims and maintenance previews. */
export async function eligibleCinemaCollectibles(
  tx: Transaction,
  userId: number,
) {
  const state = await progress(tx, userId);
  return Object.entries(state)
    .filter(([, value]) => value.eligible)
    .map(([id]) => id);
}
/** Caller holds the user's lock. Permanent awards; unwatch/re-watch cannot duplicate them. */
export async function awardCinemaCollectibles(tx: Transaction, userId: number) {
  const ids = await eligibleCinemaCollectibles(tx, userId);
  if (!ids.length) return [];
  return tx
    .insert(cinemaCollectibles)
    .values(ids.map((collectibleId) => ({ userId, collectibleId })))
    .onConflictDoNothing({
      target: [cinemaCollectibles.userId, cinemaCollectibles.collectibleId],
    })
    .returning({ id: cinemaCollectibles.collectibleId });
}
export async function getCinemaCollectibles(userId: number) {
  const [rows, state] = await Promise.all([
    db
      .select()
      .from(cinemaCollectibles)
      .where(eq(cinemaCollectibles.userId, userId)),
    progress(db, userId),
  ]);
  return { awards: serialize(rows), progress: state };
}
export async function getPublicCollectibles(userId: number) {
  const rows = await db
    .select()
    .from(cinemaCollectibles)
    .where(
      and(
        eq(cinemaCollectibles.userId, userId),
        isNotNull(cinemaCollectibles.slot),
      ),
    );
  // Public response deliberately excludes unlock dates, progress and unequipped inventory.
  return serialize(rows)
    .sort((a, b) => a.slot! - b.slot!)
    .map(({ id, slot }) => ({ id, slot }));
}
export async function mutateCinemaCollectibles(
  userId: number,
  body: Record<string, unknown>,
) {
  await db.transaction(async (tx) => {
    const [owner] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    if (!owner) throw new RequestError("Аккаунт не найден", 404);
    if (body.action === "claim") {
      await awardCinemaCollectibles(tx, userId);
      return;
    }
    if (body.action !== "equip")
      throw new RequestError("Неизвестное действие коллекции");
    let ids;
    try {
      ids = validateCollectibleSlots(body.ids);
    } catch {
      throw new RequestError("Выбери до трёх разных предметов коллекции");
    }
    const owned = await tx
      .select({ id: cinemaCollectibles.collectibleId })
      .from(cinemaCollectibles)
      .where(eq(cinemaCollectibles.userId, userId));
    if (ids.some((id) => !owned.some((item) => item.id === id)))
      throw new RequestError("Сначала получи этот предмет");
    // Clear first to support swapping two slots without a transient unique violation.
    await tx
      .update(cinemaCollectibles)
      .set({ slot: null })
      .where(eq(cinemaCollectibles.userId, userId));
    for (const [index, id] of ids.entries())
      await tx
        .update(cinemaCollectibles)
        .set({ slot: index + 1 })
        .where(
          and(
            eq(cinemaCollectibles.userId, userId),
            eq(cinemaCollectibles.collectibleId, id),
          ),
        );
  });
  return getCinemaCollectibles(userId);
}
