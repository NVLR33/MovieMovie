import { and, asc, desc, eq, gt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { cinemaCollectibles, users } from "@/db/schema";
import { CINEMA_COLLECTIBLES, type CollectibleId } from "./cinema-collectibles";
import {
  awardCinemaCollectibles,
  eligibleCinemaCollectibles,
} from "./cinema-collectibles-server";

// Deliberately scoped to these ten designs, not future rewards added to the app.
export const BACKFILL_COLLECTIBLE_IDS = [
  "first-ticket",
  "neon-pursuit",
  "orbital-relic",
  "golden-projector",
  "last-take",
  "midnight-screen",
  "star-courier",
  "quiet-harbor",
  "sky-castle",
  "above-credits",
] as const satisfies readonly CollectibleId[];
export type CollectibleBackfillReport = {
  mode: "dry-run" | "apply";
  usersScanned: number;
  usersWithNewAwards: number;
  newAwards: number;
  lastUserId: number;
  upperUserId: number;
  complete: boolean;
  byCollectible: { id: CollectibleId; name: string; count: number }[];
};

/** Trusted maintenance entry point, never an HTTP endpoint or a page-load side effect. */
export async function backfillCinemaCollectibles(
  options: {
    apply?: boolean;
    batchSize?: number;
    onProgress?: (report: CollectibleBackfillReport) => void;
  } = {},
): Promise<CollectibleBackfillReport> {
  const { apply = false, batchSize = 100, onProgress } = options;
  if (
    typeof apply !== "boolean" ||
    !Number.isSafeInteger(batchSize) ||
    batchSize < 1 ||
    batchSize > 500
  )
    throw new Error("Invalid collectible backfill options");
  if (
    CINEMA_COLLECTIBLES.length !== BACKFILL_COLLECTIBLE_IDS.length ||
    CINEMA_COLLECTIBLES.some(
      (card) => !BACKFILL_COLLECTIBLE_IDS.some((id) => id === card.id),
    )
  )
    throw new Error(
      "Review backfill scope: expected exactly the ten approved collectible designs",
    );
  const [last] = await db
    .select({ id: users.id })
    .from(users)
    .orderBy(desc(users.id))
    .limit(1);
  const report: CollectibleBackfillReport = {
    mode: apply ? "apply" : "dry-run",
    usersScanned: 0,
    usersWithNewAwards: 0,
    newAwards: 0,
    lastUserId: 0,
    upperUserId: last?.id ?? 0,
    complete: false,
    byCollectible: CINEMA_COLLECTIBLES.map((card) => ({
      id: card.id,
      name: card.name,
      count: 0,
    })),
  };
  const notify = () =>
    onProgress?.({
      ...report,
      byCollectible: report.byCollectible.map((row) => ({ ...row })),
    });
  notify();
  while (report.lastUserId < report.upperUserId) {
    const batch = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(gt(users.id, report.lastUserId), lte(users.id, report.upperUserId)),
      )
      .orderBy(asc(users.id))
      .limit(batchSize);
    if (!batch.length) break;
    for (const user of batch) {
      // Only one user's transaction at a time. Use the same lock order as claim/watch.
      // Dry-run is enforced READ ONLY by PostgreSQL, not merely by a JS branch.
      const newIds = await db.transaction(
        async (tx) => {
          await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
          await tx.execute(sql`SET LOCAL statement_timeout = '30s'`);
          const ownerQuery = tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, user.id));
          const [owner] = await (apply ? ownerQuery.for("update") : ownerQuery);
          if (!owner) return [];
          if (apply)
            return (await awardCinemaCollectibles(tx, user.id)).map(
              (row) => row.id,
            );
          const eligible = await eligibleCinemaCollectibles(tx, user.id);
          const owned = new Set(
            (
              await tx
                .select({ id: cinemaCollectibles.collectibleId })
                .from(cinemaCollectibles)
                .where(eq(cinemaCollectibles.userId, user.id))
            ).map((row) => row.id),
          );
          return eligible.filter((id) => !owned.has(id));
        },
        apply
          ? { isolationLevel: "read committed" }
          : { isolationLevel: "repeatable read", accessMode: "read only" },
      );
      report.usersScanned++;
      report.lastUserId = user.id;
      if (newIds.length) report.usersWithNewAwards++;
      report.newAwards += newIds.length;
      for (const id of newIds) {
        const row = report.byCollectible.find((item) => item.id === id);
        if (row) row.count++;
      }
      notify();
    }
  }
  report.complete = true;
  notify();
  return report;
}
