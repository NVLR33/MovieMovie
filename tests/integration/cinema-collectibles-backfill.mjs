// Disposable migrated SQL only. No production connection or environment needed.
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import { resolve, dirname } from "node:path";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
const pg = new PGlite();
try {
  await pg.exec(
    fs.readFileSync(
      "tests/integration/fixtures/pre-economy-schema.sql",
      "utf8",
    ),
  );
  await pg.exec(fs.readFileSync("scripts/supabase/01-upgrade.sql", "utf8"));
  global.__collectibleBackfillDb = drizzle(pg);
  const bundle = await build({
    stdin: {
      contents: "export * from './src/lib/cinema-collectibles-backfill'",
      resolveDir: process.cwd(),
      loader: "ts",
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    packages: "external",
    plugins: [
      {
        name: "isolated-db",
        setup(b) {
          b.onResolve({ filter: /^@\/db$/ }, () => ({
            path: "db",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents: "export const db=globalThis.__collectibleBackfillDb",
            loader: "js",
          }));
        },
      },
    ],
  });
  const file = resolve("tests/integration/collectible-backfill-fixture.cjs"),
    loaded = new Module(file);
  loaded.paths = Module._nodeModulePaths(dirname(file));
  loaded._compile(bundle.outputFiles[0].text, file);
  const { backfillCinemaCollectibles } = loaded.exports;
  const q = async (s, p = []) => (await pg.query(s, p)).rows;
  const snapshot = async (includeCollection = true) => {
    const tables = await q(
      "select tablename from pg_tables where schemaname='public' order by tablename",
    );
    const result = {};
    for (const { tablename } of tables) {
      if (!includeCollection && tablename === "mg_cinema_collectibles")
        continue;
      const name = `"${tablename.replaceAll('"', '""')}"`;
      result[tablename] = (
        await q(
          `select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]')::text as content from ${name} t`,
        )
      )[0].content;
    }
    return result;
  };
  const empty = await backfillCinemaCollectibles();
  assert.equal(empty.newAwards, 0);
  assert.equal(empty.usersScanned, 0);
  assert.equal(empty.complete, true);
  for (const batchSize of [0, 501, 1.5, NaN])
    await assert.rejects(
      () => backfillCinemaCollectibles({ batchSize }),
      /Invalid/,
    );
  await q(
    "insert into mg_users(id,email,username,xp) values (1,'a@example.test','A',42),(4,'b@example.test','B',43),(50,'c@example.test','C',44),(101,'d@example.test','D',45)",
  );
  for (let i = 1; i <= 50; i++) {
    await q(
      "insert into mg_movies(id,title,description,category,genre,year,duration,poster) values($1,$2,'fixture',$3,'Триллер, Фантастика, Ужасы, Приключения, Драма, Фэнтези',2026,100,'')",
      [
        i,
        `Film ${i}`,
        ["Фильм", "Сериал", "Мультфильм", "Аниме-сериал", "Аниме-фильм"][i % 5],
      ],
    );
    await q("insert into mg_watches(user_id,movie_id) values(1,$1)", [i]);
    if (i <= 3)
      await q("insert into mg_watches(user_id,movie_id) values(4,$1)", [i]);
    if (i <= 5)
      await q("insert into mg_watches(user_id,movie_id) values(101,$1)", [i]);
  }
  // User 101 also meets the four five-genre thresholds; user 4 meets thriller + horror.
  await q(
    "insert into mg_cinema_collectibles(user_id,collectible_id,earned_at,slot) values(1,'first-ticket','2020-01-01',2),(4,'above-credits','2020-02-01',1)",
  );
  const before = await snapshot(),
    otherSystems = await snapshot(false);
  const oldAwards = await q("select * from mg_cinema_collectibles order by id");
  const plan = await backfillCinemaCollectibles({ batchSize: 2 });
  assert.equal(plan.mode, "dry-run");
  assert.equal(plan.usersScanned, 4);
  assert.equal(plan.usersWithNewAwards, 3);
  assert.equal(plan.newAwards, 20);
  assert.equal(plan.byCollectible.length, 10);
  assert.equal(
    plan.byCollectible.reduce((sum, row) => sum + row.count, 0),
    20,
  );
  assert.deepEqual(
    await snapshot(),
    before,
    "dry-run leaves every table unchanged",
  );
  // Fail on the last user: earlier users stay committed, failed user is all-or-nothing.
  await pg.exec(`create function fixture_collectible_failure() returns trigger language plpgsql as $$ begin if NEW.user_id=101 then raise exception 'fixture failure'; end if; return NEW; end $$;
    create trigger fixture_collectible_failure before insert on mg_cinema_collectibles for each row execute function fixture_collectible_failure();`);
  let progress;
  await assert.rejects(() =>
    backfillCinemaCollectibles({
      apply: true,
      batchSize: 1,
      onProgress(report) {
        progress = report;
      },
    }),
  );
  assert.equal(progress.usersScanned, 3);
  assert.equal(progress.newAwards, 12);
  assert.equal(
    (
      await q(
        "select count(*)::int as n from mg_cinema_collectibles where user_id=101",
      )
    )[0].n,
    0,
  );
  await pg.exec(
    "drop trigger fixture_collectible_failure on mg_cinema_collectibles; drop function fixture_collectible_failure()",
  );
  const applied = await backfillCinemaCollectibles({
    apply: true,
    batchSize: 1,
  });
  assert.equal(applied.mode, "apply");
  assert.equal(applied.newAwards, 8);
  assert.equal(applied.usersScanned, 4);
  assert.equal(applied.complete, true);
  assert.deepEqual(
    await snapshot(false),
    otherSystems,
    "all other tables including XP/wallet/titles/notifications remain unchanged",
  );
  const after = await q("select * from mg_cinema_collectibles order by id");
  for (const old of oldAwards)
    assert.deepEqual(
      after.find((row) => row.id === old.id),
      old,
      "existing award date and slot unchanged even if no longer eligible",
    );
  for (const row of after.filter(
    (row) => !oldAwards.some((old) => old.id === row.id),
  ))
    assert.equal(row.slot, null, "new awards never equip themselves");
  assert.equal((await backfillCinemaCollectibles()).newAwards, 0);
  assert.equal(
    (await backfillCinemaCollectibles({ apply: true })).newAwards,
    0,
  );
  await q("delete from mg_watches");
  await backfillCinemaCollectibles({ apply: true });
  assert.deepEqual(
    await q("select * from mg_cinema_collectibles order by id"),
    after,
    "awards remain permanent and reruns do not rewrite timestamps/slots",
  );
  console.log(
    "PASS collectible backfill: ten-design scope, default read-only preview, empty DB, keyset batches/gaps, trusted historical diary conditions, existing awards/slots retained, per-user rollback/restart/idempotency, no mutations to any other public table. Disposable migrated SQL only.",
  );
} finally {
  delete global.__collectibleBackfillDb;
  await pg.close();
}
