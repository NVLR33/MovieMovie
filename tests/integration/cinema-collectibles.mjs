// Actual transactional services and route handlers against disposable, migrated SQL.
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
  global.__collectionDb = drizzle(pg);
  global.__collectionUser = { id: 1 };
  const bundle = await build({
    stdin: {
      contents:
        "export * from './src/lib/cinema-collectibles-server'; export * from './src/app/api/collectibles/route'; export {NextRequest} from 'next/server';",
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
        name: "isolated",
        setup(b) {
          b.onResolve({ filter: /^@\/db$/ }, () => ({
            path: "db",
            namespace: "fixture",
          }));
          b.onResolve({ filter: /^@\/lib\/auth$/ }, () => ({
            path: "auth",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({
            contents:
              args.path === "db"
                ? "export const db=globalThis.__collectionDb;"
                : "export async function getUser(){return globalThis.__collectionUser;}",
            loader: "js",
          }));
        },
      },
    ],
  });
  const file = resolve("tests/integration/collection-fixture.cjs"),
    loaded = new Module(file);
  loaded.paths = Module._nodeModulePaths(dirname(file));
  loaded._compile(bundle.outputFiles[0].text, file);
  const api = loaded.exports;
  const q = async (s, p = []) => (await pg.query(s, p)).rows;
  await q(
    "insert into mg_users(id,email,username,xp) values (1,'one@example.test','One',42),(2,'two@example.test','Two',42)",
  );
  const get = () => api.getCinemaCollectibles(1),
    mutate = (body) => api.mutateCinemaCollectibles(1, body);
  assert.equal((await get()).awards.length, 0);
  await assert.rejects(
    () => mutate({ action: "equip", ids: ["first-ticket"] }),
    /Сначала/,
  );
  for (let i = 1; i <= 20; i++) {
    const category = [
      "Фильм",
      "Сериал",
      "Мультфильм",
      "Аниме-сериал",
      "Аниме-фильм",
    ][i % 5];
    await q(
      "insert into mg_movies(id,title,description,category,genre,year,duration,poster) values($1,$2,'fixture',$3,'Фантастика, Триллер',2026,100,'')",
      [i, `Fixture ${i}`, category],
    );
    await q("insert into mg_watches(user_id,movie_id) values(1,$1)", [i]);
  }
  await assert.rejects(
    () => mutate({ action: "equip", ids: ["sky-castle"] }),
    /Сначала/,
  );
  const before = (await q("select xp from mg_users where id=1"))[0].xp;
  await Promise.all([
    mutate({
      action: "claim",
      ids: ["forged"],
      rarity: "legendary",
      userId: 2,
    }),
    mutate({ action: "claim" }),
  ]);
  assert.equal((await get()).awards.length, 5);
  assert.equal((await api.getCinemaCollectibles(2)).awards.length, 0);
  const dates = (await get()).awards.map((a) => a.earnedAt);
  await mutate({ action: "claim" });
  assert.deepEqual(
    (await get()).awards.map((a) => a.earnedAt),
    dates,
  );
  assert.equal((await q("select xp from mg_users where id=1"))[0].xp, before);
  await mutate({
    action: "equip",
    ids: ["first-ticket", "neon-pursuit", "orbital-relic"],
  });
  await mutate({
    action: "equip",
    ids: ["orbital-relic", "first-ticket", "neon-pursuit"],
  });
  assert.deepEqual(
    (await api.getPublicCollectibles(1)).map((a) => a.id),
    ["orbital-relic", "first-ticket", "neon-pursuit"],
  );
  const valid = await api.getPublicCollectibles(1);
  for (const ids of [
    ["first-ticket", "first-ticket"],
    ["bad"],
    ["first-ticket", "neon-pursuit", "orbital-relic", "golden-projector"],
    null,
  ])
    await assert.rejects(() => mutate({ action: "equip", ids }));
  assert.deepEqual(
    await api.getPublicCollectibles(1),
    valid,
    "failed replacement rolls back",
  );
  for (const item of valid)
    assert.deepEqual(Object.keys(item).sort(), ["id", "slot"]);
  await Promise.all([
    mutate({ action: "equip", ids: ["first-ticket"] }),
    mutate({ action: "equip", ids: ["golden-projector", "orbital-relic"] }),
  ]);
  const concurrent = await api.getPublicCollectibles(1);
  assert([1, 2].includes(concurrent.length));
  assert.deepEqual(
    concurrent.map((a) => a.slot),
    concurrent.map((_, i) => i + 1),
  );
  await q("delete from mg_watches where user_id=1");
  await mutate({ action: "claim" });
  assert.equal(
    (await get()).awards.length,
    5,
    "earned collection is permanent",
  );
  await mutate({ action: "equip", ids: [] });
  assert.deepEqual(await api.getPublicCollectibles(1), []);
  // All six additions use authoritative diary rows and the existing permanent table.
  for (let i = 21; i <= 70; i++) {
    await q(
      "insert into mg_movies(id,title,description,category,genre,year,duration,poster) values($1,$2,'fixture',$3,'Ужасы, Приключения, Драма, Фэнтези',2026,100,'')",
      [
        i,
        `Expansion ${i}`,
        ["Фильм", "Сериал", "Мультфильм", "Аниме-сериал", "Аниме-фильм"][i % 5],
      ],
    );
    await q("insert into mg_watches(user_id,movie_id) values(2,$1)", [i]);
  }
  await Promise.all([
    api.mutateCinemaCollectibles(2, { action: "claim" }),
    api.mutateCinemaCollectibles(2, { action: "claim" }),
  ]);
  const expansionAwards = (await api.getCinemaCollectibles(2)).awards;
  assert.equal(expansionAwards.length, 8); // all except the thriller and sci-fi awards
  assert.equal(new Set(expansionAwards.map((item) => item.id)).size, 8);
  await api.mutateCinemaCollectibles(2, {
    action: "equip",
    ids: ["midnight-screen", "sky-castle", "above-credits"],
  });
  assert.deepEqual(
    (await api.getPublicCollectibles(2)).map((item) => item.id),
    ["midnight-screen", "sky-castle", "above-credits"],
  );
  await q("delete from mg_watches where user_id=2");
  await api.mutateCinemaCollectibles(2, { action: "claim" });
  assert.equal((await api.getCinemaCollectibles(2)).awards.length, 8);
  await api.mutateCinemaCollectibles(2, { action: "equip", ids: [] });
  // Real API authentication, cache boundaries, origin and malformed input.
  const request = (path = "", body, headers = {}) =>
    new api.NextRequest("http://localhost/api/collectibles" + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  global.__collectionUser = null;
  assert.equal((await api.GET(request())).status, 401);
  assert.equal((await api.POST(request("", { action: "claim" }))).status, 401);
  let publicResponse = await api.GET(request("?userId=1"));
  assert.equal(publicResponse.status, 200);
  assert.match(publicResponse.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await publicResponse.json(), { items: [] });
  for (const id of ["-1", "nan", "1.2", "2147483648"])
    assert.equal((await api.GET(request("?userId=" + id))).status, 400);
  global.__collectionUser = { id: 1 };
  assert.equal(
    (
      await api.POST(
        request(
          "",
          { action: "equip", ids: [] },
          { origin: "https://evil.test" },
        ),
      )
    ).status,
    403,
  );
  assert.equal(
    (await api.POST(request("", { action: "equip", ids: ["bad"] }))).status,
    400,
  );
  assert.equal(
    (
      await api.POST(
        request("", { action: "equip", ids: ["golden-projector"], userId: 2 }),
      )
    ).status,
    200,
  );
  assert.equal((await api.getPublicCollectibles(2)).length, 0);
  assert.equal(
    (await q("select count(*)::int n from mg_popcorn_ledger"))[0].n,
    0,
  );
  const checks = (
    await q(
      "select relrowsecurity from pg_class where relname='mg_cinema_collectibles'",
    )
  )[0];
  assert.equal(checks.relrowsecurity, true);
  await assert.rejects(() =>
    q(
      "update mg_cinema_collectibles set slot=4 where user_id=1 and collectible_id='first-ticket'",
    ),
  );
  console.log(
    "PASS collection: migrated actual API/services; trusted diary-derived permanent rewards, no duplicates/XP/popcorn, locked-item/forged-input guards, 0–3 slots/reorder/atomic rollback/concurrency, private inventory vs explicit public showcase, auth/origin/no-store/IDs, SQL constraints and RLS. No live data.",
  );
} finally {
  delete global.__collectionDb;
  delete global.__collectionUser;
  await pg.close();
}
