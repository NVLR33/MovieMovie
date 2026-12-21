// Real transactional services + disposable PGlite, no network or production database.
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import { resolve, dirname } from "node:path";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
const pg = new PGlite();
const previous = global.__petProgressionDb;
try {
  await pg.exec(
    fs.readFileSync(
      "tests/integration/fixtures/pre-economy-schema.sql",
      "utf8",
    ),
  );
  await pg.exec(fs.readFileSync("scripts/supabase/01-upgrade.sql", "utf8"));
  await pg.exec(
    "INSERT INTO mg_users(id,email,username,xp) SELECT n,'pet-progress-'||n||'@example.test','Pet'||n,42 FROM generate_series(1,9)n",
  );
  global.__petProgressionDb = drizzle(pg);
  const bundle = await build({
    stdin: {
      contents:
        "export * from './src/lib/cinema-pet-server';export {petCarePolicy,petUpgradePrice,PET_FLAVORS} from './src/lib/cinema-pet';",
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
        name: "isolated-pet",
        setup(b) {
          b.onResolve({ filter: /^@\/db$/ }, () => ({
            path: "db",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents: "export const db=globalThis.__petProgressionDb;",
            loader: "js",
          }));
        },
      },
    ],
  });
  const file = resolve("tests/integration/pet-progression-fixture.cjs"),
    loaded = new Module(file);
  loaded.paths = Module._nodeModulePaths(dirname(file));
  loaded._compile(bundle.outputFiles[0].text, file);
  const api = loaded.exports;
  const query = async (s, p = []) => (await pg.query(s, p)).rows;
  const mutate = (id, body) => api.mutatePet(id, body);
  const get = (id) => api.getPetSnapshot(id);
  await assert.rejects(
    () => mutate(1, { action: "evolve", flavor: "caramel" }),
    /Сначала/,
  );
  for (let id = 1; id <= 9; id++) await mutate(id, { action: "adopt" });
  // Explicit fixture funding enters the same ledger: reconciliation must remain exact.
  await query(
    "INSERT INTO mg_popcorn_ledger(user_id,source_key,kind,delta) SELECT n,'fixture:fund','collect',20000 FROM generate_series(1,9)n",
  );
  await query(
    "UPDATE mg_cinema_pets SET balance=balance+20000,experience=950,archive_level=3,projector_level=5",
  );
  let pet = await get(1);
  assert.equal(pet.level, 8);
  for (const kind of ["feed", "play", "train"]) {
    const policy = api.petCarePolicy(kind, pet.experience, pet.archiveLevel);
    const before = { balance: pet.balance, experience: pet.experience };
    await assert.rejects(() => mutate(1, { action: "care", kind }), /Цена/);
    await assert.rejects(
      () =>
        mutate(1, {
          action: "care",
          kind,
          expectedCost: 1,
          cost: 1,
          xp: 99999,
        }),
      /Цена/,
    );
    pet = await mutate(1, {
      action: "care",
      kind,
      expectedCost: policy.cost,
      userId: 2,
      cost: 0,
      xp: 99999,
    });
    assert.equal(pet.balance, before.balance - policy.cost);
    assert.equal(pet.experience, before.experience + policy.xp);
    await assert.rejects(
      () => mutate(1, { action: "care", kind, expectedCost: policy.cost }),
      /уже выполнено|Цена/,
    );
  }
  assert.equal((await get(2)).experience, 950, "body.userId is ignored");
  // Stale level/quote cannot charge a different price; no silent discounts or extra rewards.
  const stale = api.petCarePolicy("feed", 950, 3).cost;
  await query("UPDATE mg_cinema_pets SET experience=1350 WHERE user_id=2");
  const beforeStale = await get(2);
  await assert.rejects(
    () => mutate(2, { action: "care", kind: "feed", expectedCost: stale }),
    /Цена/,
  );
  assert.equal((await get(2)).balance, beforeStale.balance);
  for (const kind of ["lighting", "sound", "decor"]) {
    for (let tier = 0; tier < 4; tier++) {
      const price = api.petUpgradePrice(kind, tier, pet.experience),
        balance = pet.balance,
        xp = pet.experience;
      await assert.rejects(
        () =>
          mutate(1, {
            action: "upgrade",
            kind,
            expectedLevel: tier,
            expectedCost: 0,
          }),
        /Цена/,
      );
      pet = await mutate(1, {
        action: "upgrade",
        kind,
        expectedLevel: tier,
        expectedCost: price,
      });
      assert.equal(pet.balance, balance - price);
      assert.equal(pet.experience, xp);
      assert.equal(pet.room[kind], tier + 1);
      assert.equal(pet.projectorLevel, 5);
      assert.equal(pet.archiveLevel, 3);
      await assert.rejects(
        () =>
          mutate(1, {
            action: "upgrade",
            kind,
            expectedLevel: tier,
            expectedCost: price,
          }),
        /Уровень/,
      );
    }
    await assert.rejects(
      () =>
        mutate(1, {
          action: "upgrade",
          kind,
          expectedLevel: 4,
          expectedCost: 1,
        }),
      /максимальное/,
    );
  }
  await assert.rejects(
    () => mutate(1, { action: "equip", id: "room:lighting:1" }),
    /не куплен/,
  );
  await assert.rejects(
    () => mutate(1, { action: "buy", id: "flavor:caramel" }),
    /не найден/,
  );
  await assert.rejects(
    () =>
      mutate(1, { action: "upgrade", kind: "constructor", expectedLevel: 0 }),
    /Неизвестное/,
  );
  await assert.rejects(
    () => mutate(1, { action: "evolve", flavor: "caramel" }),
    /12 уровне/,
  );
  await query(
    "UPDATE mg_cinema_pets SET experience=3500 WHERE user_id BETWEEN 1 AND 8",
  );
  for (let id = 1; id <= 6; id++) {
    const flavor = api.PET_FLAVORS[id - 1].id,
      before = await get(id);
    assert.equal(
      before.flavor,
      null,
      "existing max-level pets get a choice without reset",
    );
    await assert.rejects(
      () => mutate(id, { action: "evolve", flavor: "fake" }),
      /шести/,
    );
    const evolved = await mutate(id, {
      action: "evolve",
      flavor,
      userId: 9,
      price: 1000,
      experience: 0,
    });
    assert.equal(evolved.flavor, flavor);
    assert.equal(evolved.balance, before.balance);
    assert.equal(evolved.experience, before.experience);
    assert.equal(evolved.projectorLevel, 5);
    assert.equal(evolved.archiveLevel, 3);
    await assert.rejects(
      () => mutate(id, { action: "evolve", flavor: "salt" }),
      /уже выбран/,
    );
    const publicPet = await api.getPublicPet(id);
    assert.equal(publicPet.flavor, flavor);
    assert.deepEqual(publicPet.room, evolved.room);
    assert(!("owned" in publicPet));
    assert(!("balance" in publicPet));
  }
  const attempts = await Promise.allSettled(
    ["berry", "rainbow"].map((flavor) =>
      mutate(7, { action: "evolve", flavor }),
    ),
  );
  assert.equal(
    attempts.filter((r) => r.status === "fulfilled").length,
    1,
    "one permanent choice under concurrent requests",
  );
  assert.equal(
    (
      await query(
        "SELECT count(*)::int n FROM mg_popcorn_ledger WHERE user_id=7 AND source_key='evolution:flavor'",
      )
    )[0].n,
    1,
  );
  // A tiny wallet fails without partial room inventory/ledger changes.
  await query("UPDATE mg_cinema_pets SET balance=0 WHERE user_id=8");
  await assert.rejects(
    () =>
      mutate(8, {
        action: "upgrade",
        kind: "sound",
        expectedLevel: 0,
        expectedCost: api.petUpgradePrice("sound", 0, 3500),
      }),
    /Не хватает/,
  );
  assert.equal((await get(8)).room.sound, 0);
  for (let id = 1; id <= 7; id++) {
    const snapshot = await get(id),
      sum = (
        await query(
          "SELECT coalesce(sum(delta),0)::int n FROM mg_popcorn_ledger WHERE user_id=$1",
          [id],
        )
      )[0].n;
    assert.equal(snapshot.balance, sum);
  }
  assert(
    (await query("SELECT xp FROM mg_users")).every((row) => row.xp === 42),
    "never award account XP",
  );
  assert.equal((await query("SELECT count(*)::int n FROM mg_watches"))[0].n, 0);
  console.log(
    "PASS pet progression: level-scaled integer care/upgrades, stale quote/level and forged fields rejected, three earned room tracks with caps, existing upgrades preserved, six free permanent final flavors, concurrency/replay/ownership/level/funds guards, public privacy, exact ledger reconciliation; no account XP or watches. Isolated DB only.",
  );
} finally {
  global.__petProgressionDb = previous;
  await pg.close();
}
