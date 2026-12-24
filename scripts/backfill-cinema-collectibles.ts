import "dotenv/config";
import {
  COLLECTIBLE_BACKFILL_USAGE,
  parseCollectibleBackfillOptions,
} from "./collectible-backfill-options";
import type { CollectibleBackfillReport } from "../src/lib/cinema-collectibles-backfill";

async function main() {
  // Invalid flags/help never open a connection or load the write-capable service.
  let options;
  try {
    options = parseCollectibleBackfillOptions(process.argv.slice(2));
  } catch {
    console.error(COLLECTIBLE_BACKFILL_USAGE);
    process.exitCode = 1;
    return;
  }
  if (options.help) {
    console.log(COLLECTIBLE_BACKFILL_USAGE);
    return;
  }
  const connectionString =
    process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error(
      "Set server-side MIGRATION_DATABASE_URL or DATABASE_URL in the intended environment. No database connection opened.",
    );
    process.exitCode = 1;
    return;
  }
  process.env.DATABASE_URL = connectionString;
  process.env.DB_POOL_MAX = "1";
  const { pool } = await import("../src/db");
  let latest: CollectibleBackfillReport | undefined;
  try {
    const { backfillCinemaCollectibles } =
      await import("../src/lib/cinema-collectibles-backfill");
    console.log(
      options.apply
        ? "APPLY: ten collectible cards only; missing eligible awards commit per user. Existing slots/rewards and all other systems remain unchanged."
        : "DRY RUN: read-only eligibility report; nothing will be awarded.",
    );
    const report = await backfillCinemaCollectibles({
      ...options,
      onProgress(value) {
        latest = value;
        if (
          value.usersScanned &&
          value.usersScanned % options.batchSize === 0 &&
          !value.complete
        )
          console.log(
            JSON.stringify({
              usersScanned: value.usersScanned,
              usersWithNewAwards: value.usersWithNewAwards,
              newAwards: value.newAwards,
            }),
          );
      },
    });
    // Aggregate-only output: no emails, usernames, diary contents or connection strings.
    console.log(JSON.stringify(report, null, 2));
  } catch {
    console.error(
      "Collectible backfill stopped. Check database access/schema/locks in the intended environment. The current user's transaction was rolled back; earlier committed users remain awarded. Rerunning is safe. No raw database errors or credentials logged.",
    );
    if (latest) console.error(JSON.stringify({ ...latest, complete: false }));
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error(
    "Collectible backfill could not start. Check server-side database/TLS configuration. No raw error or credentials logged.",
  );
  process.exitCode = 1;
});
