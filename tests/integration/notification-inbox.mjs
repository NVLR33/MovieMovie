// Actual site routes + isolated PostgreSQL. Never connects to production.
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import { resolve, dirname } from "node:path";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { NextRequest } from "next/server.js";
const pg = new PGlite();
try {
  await pg.exec(
    fs.readFileSync(
      "tests/integration/fixtures/pre-economy-schema.sql",
      "utf8",
    ),
  );
  await pg.exec(fs.readFileSync("scripts/supabase/01-upgrade.sql", "utf8"));
  await pg.exec(fs.readFileSync("scripts/supabase/01-upgrade.sql", "utf8"));
  await pg.exec(`INSERT INTO mg_users(id,email,username,xp) VALUES(1,'one@test','One',123),(2,'two@test','Two',456);
    INSERT INTO mg_notifications(user_id,actor_id,message,read) VALUES(1,2,'Друг рекомендует фильм',false),(1,2,'Прочитанное',true),(2,1,'Чужое',false);`);
  global.__inboxDb = drizzle(pg);
  global.__inboxUser = null;
  const built = await build({
    stdin: {
      contents:
        "export {POST as action} from './src/app/api/action/route';export {GET as data} from './src/app/api/data/route';",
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
          b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({
            contents:
              a.path === "db"
                ? "export const db=globalThis.__inboxDb;"
                : "export const getUser=async()=>globalThis.__inboxUser;export const publicUser=u=>u;",
            loader: "js",
          }));
        },
      },
    ],
  });
  const file = resolve("tests/integration/inbox-isolated.cjs"),
    compiled = new Module(file);
  compiled.paths = Module._nodeModulePaths(dirname(file));
  compiled._compile(built.outputFiles[0].text, file);
  const api = compiled.exports;
  const q = async (sql) => (await pg.query(sql)).rows;
  const one = async (sql) => (await q(sql))[0];
  const act = async (body, status = 200, origin) => {
    const r = await api.action(
      new NextRequest("https://test.local/api/action", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(origin ? { origin } : {}),
        },
        body: JSON.stringify(body),
      }),
    );
    const data = await r.json();
    assert.equal(r.status, status, JSON.stringify(data));
    assert(
      !/Failed query|UPDATE mg_|password_hash/i.test(JSON.stringify(data)),
    );
    if (status === 200 && body.action === "notifyClear")
      assert.match(r.headers.get("cache-control"), /private.*no-store/);
    return data;
  };
  const snapshot = async () => {
    const r = await api.data();
    assert.equal(r.status, 200);
    return r.json();
  };
  await act({ action: "notifyClear", confirmed: true }, 401);
  global.__inboxUser = { id: 1, username: "One", role: "visitor", xp: 123 };
  await act({ action: "notifyClear" }, 400);
  await act({ action: "notifyClear", confirmed: "true" }, 400);
  await act(
    { action: "notifyClear", confirmed: true },
    403,
    "https://evil.test",
  );
  assert.equal((await snapshot()).notifications.length, 2);
  const beforeRevision = (
    await one("select revision from mg_realtime_versions where audience_id=1")
  ).revision;
  assert.deepEqual(
    await act({ action: "notifyClear", confirmed: true, userId: 2 }),
    { ok: true, cleared: 2 },
  );
  assert.equal((await snapshot()).notifications.length, 0);
  assert.equal(
    (await one("select count(*)::int n from mg_notifications")).n,
    3,
    "History retained for aggregate achievements",
  );
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_notifications where message like '%рекомендует%'",
      )
    ).n,
    1,
  );
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_notifications where user_id=1 and cleared_at is not null and read",
      )
    ).n,
    2,
  );
  assert.equal(
    (await one("select read from mg_notifications where user_id=2")).read,
    false,
  );
  assert.equal((await one("select xp from mg_users where id=1")).xp, 123);
  assert(
    Number(
      (
        await one(
          "select revision from mg_realtime_versions where audience_id=1",
        )
      ).revision,
    ) > Number(beforeRevision),
  );
  await act({ action: "notifyRead", id: 1, read: false }, 404);
  assert.deepEqual(await act({ action: "notifyClear", confirmed: true }), {
    ok: true,
    cleared: 0,
  });
  await pg.exec(
    "INSERT INTO mg_notifications(user_id,message) VALUES(1,'Новое после очистки')",
  );
  assert.equal((await snapshot()).notifications.length, 1);
  await Promise.all([
    act({ action: "notifyClear", confirmed: true }),
    act({ action: "notifyClear", confirmed: true }),
  ]);
  assert.equal((await snapshot()).notifications.length, 0);
  global.__inboxUser = { id: 2, username: "Two", role: "visitor", xp: 456 };
  assert.equal((await snapshot()).notifications.length, 1);
  // Safe rolling deployment: a missing additive column cannot break login/data.
  await pg.exec("ALTER TABLE mg_notifications DROP COLUMN cleared_at");
  assert.equal((await snapshot()).notifications.length, 1);
  const failure = await act({ action: "notifyClear", confirmed: true }, 503);
  assert.match(failure.error, /миграцию/);
  assert.equal(
    (await one("select read from mg_notifications where user_id=2")).read,
    false,
  );
  await pg.exec(
    fs.readFileSync(
      "scripts/migrations/20261122-zzzzzzzzzzzzzzzzzz-notification-inbox.sql",
      "utf8",
    ),
  );
  assert.deepEqual(await act({ action: "notifyClear", confirmed: true }), {
    ok: true,
    cleared: 1,
  });
  console.log(
    "PASS notification inbox: actual site actions/data, auth/CSRF/confirmation/ownership, read+unread clear, retained statistics/XP, private realtime revision, idempotence/concurrency, new arrivals, missing migration keeps data readable and clear fails safely.",
  );
} finally {
  await pg.close();
  delete global.__inboxDb;
  delete global.__inboxUser;
}
