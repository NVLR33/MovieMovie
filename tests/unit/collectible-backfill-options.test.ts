import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { parseCollectibleBackfillOptions } from "../../scripts/collectible-backfill-options";

test("collectible backfill defaults to preview and requires explicit scoped apply confirmation", () => {
  assert.deepEqual(parseCollectibleBackfillOptions([]), {
    help: false,
    apply: false,
    batchSize: 100,
  });
  assert.deepEqual(
    parseCollectibleBackfillOptions(["--dry-run", "--batch-size=1"]),
    { help: false, apply: false, batchSize: 1 },
  );
  assert.deepEqual(
    parseCollectibleBackfillOptions([
      "--apply",
      "--confirm=cinema-collectibles",
      "--batch-size=500",
    ]),
    { help: false, apply: true, batchSize: 500 },
  );
  assert.deepEqual(parseCollectibleBackfillOptions(["--help"]), { help: true });
  for (const args of [
    ["--apply"],
    ["--confirm=cinema-collectibles"],
    ["--apply", "--confirm=all"],
    ["--apply", "--dry-run", "--confirm=cinema-collectibles"],
    ["--help", "--apply"],
    ["--dry-run", "--dry-run"],
    ["--batch-size=0"],
    ["--batch-size=501"],
    ["--batch-size=1.5"],
    ["--batch-size=1", "--batch-size=2"],
    ["--database-url=postgres://secret"],
    ["--apply=true"],
    [
      "--confirm=cinema-collectibles",
      "--confirm=cinema-collectibles",
      "--apply",
    ],
  ]) {
    assert.throws(() => parseCollectibleBackfillOptions(args), /Usage:/);
  }
});

test("CLI help and invalid apply flags do not open database connections or echo environment secrets", () => {
  const env = {
    ...process.env,
    DATABASE_URL: "invalid-private-database-secret",
    MIGRATION_DATABASE_URL: "invalid-private-migration-secret",
  };
  for (const [args, expected] of [
    [["--help"], 0],
    [["--apply"], 1],
  ] as const) {
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/backfill-cinema-collectibles.ts", ...args],
      { env, encoding: "utf8", timeout: 15000 },
    );
    assert.equal(result.status, expected);
    const output = result.stdout + result.stderr;
    assert.match(output, /Usage:/);
    assert(
      !output.includes("private-database-secret") &&
        !output.includes("private-migration-secret"),
    );
    assert(
      !output.includes("backfill could not start"),
      "no database module loaded before flag validation/help",
    );
  }
});
