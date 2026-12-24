export const COLLECTIBLE_BACKFILL_USAGE = `Usage:
  npm run collection:backfill -- [--dry-run] [--batch-size=100]
  npm run collection:backfill -- --apply --confirm=cinema-collectibles [--batch-size=100]

Dry-run is the default and uses read-only transactions. Only the ten collectible
cards are in scope; no XP, popcorn, titles, showcase changes or notifications.
Use server-side MIGRATION_DATABASE_URL or DATABASE_URL; never pass secrets as flags.
Apply commits per user. A failed/interrupted run can be safely repeated.
`;
export function parseCollectibleBackfillOptions(args: readonly string[]) {
  if (args.length === 1 && args[0] === "--help") return { help: true as const };
  let apply = false,
    batchSize = 100;
  const seen = new Set<string>();
  for (const arg of args) {
    const key = arg.split("=")[0];
    if (seen.has(key)) throw new Error(COLLECTIBLE_BACKFILL_USAGE);
    seen.add(key);
    if (arg === "--apply") apply = true;
    else if (arg === "--dry-run" || arg === "--confirm=cinema-collectibles") {
      /* checked together below */
    } else if (/^--batch-size=\d+$/.test(arg)) {
      batchSize = Number(arg.slice("--batch-size=".length));
      if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 500)
        throw new Error(COLLECTIBLE_BACKFILL_USAGE);
    } else throw new Error(COLLECTIBLE_BACKFILL_USAGE);
  }
  if (
    (apply && (seen.has("--dry-run") || !seen.has("--confirm"))) ||
    (!apply && seen.has("--confirm"))
  )
    throw new Error(COLLECTIBLE_BACKFILL_USAGE);
  return { help: false as const, apply, batchSize };
}
