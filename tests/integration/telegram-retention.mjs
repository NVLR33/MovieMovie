// Real PostgreSQL-compatible SQL, migrations, services and consent. No provider requests.
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import { resolve, dirname } from "node:path";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
const pg = new PGlite(),
  env = { ...process.env },
  oldFetch = global.fetch;
try {
  await pg.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
  await pg.exec(
    fs.readFileSync(
      "tests/integration/fixtures/pre-economy-schema.sql",
      "utf8",
    ),
  );
  await pg.exec(
    "INSERT INTO mg_users(id,email,username)VALUES(99001,'legacy@retention.test','Legacy'); INSERT INTO mg_movies(id,title,description,category,genre,year,duration,poster)VALUES(99001,'Legacy','Legacy','Фильм','Драма',2000,90,'/brand/moviemovie-logo.png'); INSERT INTO mg_ratings(user_id,movie_id,value)VALUES(99001,99001,10);",
  );
  const upgrade = fs.readFileSync("scripts/supabase/01-upgrade.sql", "utf8");
  await pg.exec(upgrade);
  await pg.exec(upgrade);
  const q = async (s, p = []) => (await pg.query(s, p)).rows;
  assert.deepEqual(
    (
      await q(fs.readFileSync("scripts/supabase/03-schema-audit.sql", "utf8"))
    ).filter((r) => r.result !== "OK"),
    [],
  );
  assert.equal(
    (await q("select count(*)::int n from mg_rating_moments"))[0].n,
    0,
    "No invented legacy rating dates",
  );
  Object.assign(process.env, {
    TELEGRAM_RETENTION_ENABLED: "true",
    TELEGRAM_BOT_TOKEN: "isolated-no-network",
    TELEGRAM_WEBHOOK_SECRET: "w".repeat(40),
    TELEGRAM_DISPATCH_SECRET: "d".repeat(40),
    NEXT_PUBLIC_TELEGRAM_BOT_NAME: "isolated_bot",
    SITE_URL: "https://moviemovie.test",
  });
  global.fetch = async () => {
    throw Error("No external requests permitted in retention integration");
  };
  global.__retentionDb = drizzle(pg);
  const compiled = await build({
    stdin: {
      contents:
        "export * from './src/lib/telegram-retention-server';export {changeAssistantSettings,assistantSnapshot} from './src/lib/telegram-assistant-server';",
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
        name: "fixture",
        setup(b) {
          b.onResolve({ filter: /^@\/db$/ }, () => ({
            path: "db",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            loader: "js",
            contents: "export const db=globalThis.__retentionDb;",
          }));
        },
      },
    ],
  });
  const file = resolve("tests/integration/retention-fixture.cjs"),
    mod = new Module(file);
  mod.paths = Module._nodeModulePaths(dirname(file));
  mod._compile(compiled.outputFiles[0].text, file);
  const api = mod.exports,
    tx = global.__retentionDb;
  for (const [id, name] of [
    [101, "Recipient"],
    [102, "Author"],
  ])
    await q(
      "INSERT INTO mg_users(id,email,username,telegram_id)VALUES($1,$2,$3,$4)",
      [id, `${id}@retention.test`, name, String(800000 + id)],
    );
  await q(
    "INSERT INTO mg_telegram_connections(user_id,telegram_id,enabled,quiz_timezone) SELECT id,telegram_id,true,'UTC' FROM mg_users WHERE id IN (101,102)",
  );
  for (let i = 1; i <= 45; i++)
    await q(
      "INSERT INTO mg_movies(id,title,description,category,genre,year,duration,poster,created_at)VALUES($1,$2,'Fixture','Фильм','Драма',2020,90,'/brand/moviemovie-logo.png','2028-01-01')",
      [i, `Film ${i}`],
    );
  assert.equal((await api.assistantSnapshot(101)).streakReminder, false);
  assert.equal(
    (await api.queueRetention(new Date("2030-06-15T18:00Z"))).queued,
    0,
  );
  await assert.rejects(() =>
    api.changeAssistantSettings(101, {
      action: "preference",
      key: "role",
      value: true,
    }),
  );
  const pref = async (user, key, value = true) =>
    api.changeAssistantSettings(user, { action: "preference", key, value });
  const now = new Date("2030-06-15T18:00:00Z");
  for (let i = 1; i <= 14; i++)
    await q(
      "INSERT INTO mg_watches(user_id,movie_id,watched_at)VALUES(101,$1,$2::timestamptz-$1::integer*interval '1 day')",
      [i, "2030-06-15T12:00:00Z"],
    );
  await pref(101, "streakReminder");
  assert.equal(
    (
      await Promise.all([api.queueRetention(now), api.queueRetention(now)])
    ).reduce((sum, r) => sum + r.queued, 0),
    1,
    "Concurrent enqueue reserves once",
  );
  assert.equal((await api.queueRetention(now)).queued, 0);
  assert.equal(
    (
      await Promise.all([api.queueRetention(now), api.queueRetention(now)])
    ).reduce((n, x) => n + x.queued, 0),
    0,
  );
  const event = async (kind) =>
    (
      await q(
        "SELECT * FROM mg_tg_retention_events WHERE user_id=101 AND kind=$1 ORDER BY id DESC LIMIT 1",
        [kind],
      )
    )[0];
  let e = await event("streak");
  const streak = await api.retentionReply(tx, e.outbox_id, 101, now);
  assert(streak.text.includes("14 дней"));
  assert(streak.text.includes("Одна оценка или переход"));
  assert.equal(
    streak.reply_markup.inline_keyboard[0][0].url,
    "https://moviemovie.test/catalog#cinema-roulette",
  );
  const before = (await q("select xp from mg_users where id=101"))[0].xp;
  assert.equal(
    (await q("select count(*)::int n from mg_watches where user_id=101"))[0].n,
    14,
    "No passive watch",
  );
  assert.equal((await q("select xp from mg_users where id=101"))[0].xp, before);
  await q(
    "INSERT INTO mg_watches(user_id,movie_id,watched_at)VALUES(101,30,$1)",
    [now.toISOString()],
  );
  assert.equal(
    await api.retentionReply(tx, e.outbox_id, 101, now),
    null,
    "Saved streak cancels queued notice",
  );
  await q("DELETE FROM mg_watches WHERE user_id=101 AND movie_id=30");
  await pref(101, "streakReminder", false);
  assert.equal(
    (
      await q("SELECT status FROM mg_telegram_outbox WHERE id=$1", [
        e.outbox_id,
      ])
    )[0].status,
    "dead",
  );
  await pref(101, "streakReminder");
  assert.equal(
    (await api.queueRetention(now)).queued,
    0,
    "Re-consent cannot bypass daily reservation",
  );
  await pref(101, "streakReminder", false);

  // Exact anniversary dates only, repeated 10/10 edits retain the first moment.
  await q("INSERT INTO mg_ratings(user_id,movie_id,value)VALUES(101,20,10)");
  const rating = (
    await q("SELECT id FROM mg_ratings WHERE user_id=101 AND movie_id=20")
  )[0].id;
  const first = (
    await q("SELECT perfect_at FROM mg_rating_moments WHERE rating_id=$1", [
      rating,
    ])
  )[0].perfect_at;
  await q("UPDATE mg_ratings SET value=10 WHERE id=$1", [rating]);
  assert.deepEqual(
    (
      await q("SELECT perfect_at FROM mg_rating_moments WHERE rating_id=$1", [
        rating,
      ])
    )[0].perfect_at,
    first,
  );
  await q("UPDATE mg_ratings SET value=9 WHERE id=$1", [rating]);
  assert.equal(
    (
      await q("SELECT perfect_at FROM mg_rating_moments WHERE rating_id=$1", [
        rating,
      ])
    )[0].perfect_at,
    null,
  );
  await q("UPDATE mg_ratings SET value=10 WHERE id=$1", [rating]);
  await q(
    "UPDATE mg_rating_moments SET perfect_at='2029-06-16T12:00Z' WHERE rating_id=$1",
    [rating],
  );
  await q(
    "UPDATE mg_movies SET created_at='2029-09-01',genre='Драма, Комедия' WHERE id=30",
  );
  await q(
    "UPDATE mg_movies SET created_at='2029-09-01',genre='Мелодрама' WHERE id=31",
  );
  await pref(101, "ratingAnniversary");
  const anniversaryNow = new Date("2030-06-16T18:00Z");
  assert.equal((await api.queueRetention(anniversaryNow)).queued, 1);
  e = await event("anniversary");
  const anniversary = await api.retentionReply(
    tx,
    e.outbox_id,
    101,
    anniversaryNow,
  );
  assert(anniversary.text.includes("ровно год назад"));
  assert(
    anniversary.reply_markup.inline_keyboard
      .flat()
      .some((b) => b.url.endsWith("/movie/30")),
  );
  assert(
    !anniversary.reply_markup.inline_keyboard
      .flat()
      .some((b) => b.url.endsWith("/movie/31")),
    "Genre matching is literal",
  );
  await q("UPDATE mg_ratings SET value=9 WHERE id=$1", [rating]);
  assert.equal(
    await api.retentionReply(tx, e.outbox_id, 101, anniversaryNow),
    null,
  );
  await pref(101, "ratingAnniversary", false);

  // Social discovery requires both consents, author rating-sharing, friendship and >=10 scores.
  const socialNow = new Date("2030-06-17T18:00Z");
  await pref(101, "socialDiscovery");
  await q(
    "UPDATE mg_tg_retention_preferences SET social_since='2030-06-17T10:00Z' WHERE user_id=101",
  );
  for (let i = 1; i <= 9; i++)
    await q(
      "INSERT INTO mg_ratings(user_id,movie_id,value)VALUES(101,$1,8),(102,$1,8.5)",
      [i],
    );
  const comment = (
    await q(
      "INSERT INTO mg_comments(user_id,movie_id,body,created_at)VALUES(102,30,$1,'2030-06-17T17:00Z')RETURNING id",
      ["SECRET SPOILER ".repeat(12)],
    )
  )[0].id;
  assert.equal((await api.queueRetention(socialNow)).queued, 0);
  await pref(102, "shareReviews");
  await q(
    "UPDATE mg_tg_retention_preferences SET share_reviews_since='2030-06-17T10:00Z' WHERE user_id=102",
  );
  assert.equal((await api.queueRetention(socialNow)).queued, 0);
  await q(
    "UPDATE mg_telegram_connections SET share_ratings=true WHERE user_id=102",
  );
  assert.equal((await api.queueRetention(socialNow)).queued, 0);
  await q(
    "INSERT INTO mg_friendships(from_id,to_id,status)VALUES(101,102,'pending')",
  );
  assert.equal((await api.queueRetention(socialNow)).queued, 0);
  await q(
    "UPDATE mg_friendships SET status='accepted' WHERE from_id=101 AND to_id=102",
  );
  assert.equal(
    (await api.queueRetention(socialNow)).queued,
    0,
    "Nine common scores are insufficient",
  );
  await q(
    "INSERT INTO mg_ratings(user_id,movie_id,value)VALUES(101,10,8),(102,10,8.5)",
  );
  // Even an eligible comment posted before either consent cannot be used.
  await q("UPDATE mg_comments SET created_at='2030-06-17T09:00Z' WHERE id=$1", [
    comment,
  ]);
  assert.equal((await api.queueRetention(socialNow)).queued, 0);
  await q("UPDATE mg_comments SET created_at='2030-06-17T17:00Z' WHERE id=$1", [
    comment,
  ]);
  assert.equal((await api.queueRetention(socialNow)).queued, 1);
  e = await event("social");
  const social = await api.retentionReply(tx, e.outbox_id, 101, socialNow);
  assert(social.text.includes("95% по 10"));
  assert(!social.text.includes("SECRET"));
  assert(
    social.reply_markup.inline_keyboard[0][0].url.endsWith(
      `/movie/30?discussion=1&comment=${comment}`,
    ),
  );
  const newerComment = (
    await q(
      "INSERT INTO mg_comments(user_id,movie_id,body,created_at) VALUES(102,31,$1,'2030-06-17T17:30Z') RETURNING id",
      ["Another new review ".repeat(10)],
    )
  )[0].id;
  assert.deepEqual(
    await api.retentionReply(tx, e.outbox_id, 101, socialNow),
    social,
    "A newer source must not replace the reserved comment",
  );
  await q("UPDATE mg_comments SET body='removed' WHERE id=$1", [comment]);
  assert.equal(
    await api.retentionReply(tx, e.outbox_id, 101, socialNow),
    null,
    "Invalid source must not be replaced by another comment",
  );
  await q("UPDATE mg_comments SET body=$2 WHERE id=$1", [
    comment,
    "SECRET SPOILER ".repeat(12),
  ]);
  await q("DELETE FROM mg_comments WHERE id=$1", [newerComment]);
  for (const [update, restore] of [
    [
      "UPDATE mg_tg_retention_preferences SET share_reviews=false WHERE user_id=102",
      "UPDATE mg_tg_retention_preferences SET share_reviews=true WHERE user_id=102",
    ],
    [
      "UPDATE mg_telegram_connections SET share_ratings=false WHERE user_id=102",
      "UPDATE mg_telegram_connections SET share_ratings=true WHERE user_id=102",
    ],
    [
      "UPDATE mg_users SET is_suspended=true WHERE id=102",
      "UPDATE mg_users SET is_suspended=false WHERE id=102",
    ],
    [
      "UPDATE mg_users SET telegram_id=NULL WHERE id=102",
      "UPDATE mg_users SET telegram_id='800102' WHERE id=102",
    ],
    [
      "UPDATE mg_friendships SET status='pending' WHERE from_id=101",
      "UPDATE mg_friendships SET status='accepted' WHERE from_id=101",
    ],
    [
      `UPDATE mg_comments SET spoiler=true WHERE id=${comment}`,
      `UPDATE mg_comments SET spoiler=false WHERE id=${comment}`,
    ],
    [
      `UPDATE mg_comments SET parent_id=1 WHERE id=${comment}`,
      `UPDATE mg_comments SET parent_id=NULL WHERE id=${comment}`,
    ],
  ]) {
    await q(update);
    assert.equal(
      await api.retentionReply(tx, e.outbox_id, 101, socialNow),
      null,
      update,
    );
    await q(restore);
  }
  assert.equal(
    await api.retentionReply(
      tx,
      e.outbox_id,
      101,
      new Date("2030-06-17T22:00Z"),
    ),
    null,
    "Quiet hours rechecked",
  );
  process.env.TELEGRAM_RETENTION_ENABLED = "false";
  assert.equal(await api.retentionReply(tx, e.outbox_id, 101, socialNow), null);
  process.env.TELEGRAM_RETENTION_ENABLED = "true";
  // Three reserved notices in seven days cap all retention kinds together.
  await pref(101, "ratingAnniversary");
  await q("UPDATE mg_ratings SET value=10 WHERE id=$1", [rating]);
  await q(
    "UPDATE mg_rating_moments SET perfect_at='2029-06-18T12:00Z' WHERE rating_id=$1",
    [rating],
  );
  assert.equal(
    (await api.queueRetention(new Date("2030-06-18T18:00Z"))).queued,
    0,
    "Weekly shared cap",
  );
  await api.changeAssistantSettings(101, { action: "disconnect" });
  const disconnected = await api.retentionSnapshot(tx, 101);
  assert.equal(disconnected.socialDiscovery, false);
  assert.equal(disconnected.ratingAnniversary, false);
  assert.equal(await api.retentionReply(tx, e.outbox_id, 101, socialNow), null);

  // Local anniversary date and quiet hours do not depend on the SQL session timezone.
  await q(
    "INSERT INTO mg_users(id,email,username,telegram_id)VALUES(103,'103@retention.test','Timezone','800103')",
  );
  await q(
    "INSERT INTO mg_telegram_connections(user_id,telegram_id,enabled,quiz_timezone)VALUES(103,'800103',true,'Asia/Yekaterinburg')",
  );
  await pref(103, "ratingAnniversary");
  await q(
    "INSERT INTO mg_ratings(user_id,movie_id,value)VALUES(103,40,10),(103,41,10)",
  );
  await q(
    "UPDATE mg_rating_moments SET perfect_at='2029-06-20T23:30Z' WHERE rating_id IN(SELECT id FROM mg_ratings WHERE user_id=103)",
  );
  await q("SET TIME ZONE 'Pacific/Honolulu'");
  assert.equal(
    (await api.queueRetention(new Date("2030-06-20T18:00Z"))).queued,
    0,
    "23:00 local is quiet",
  );
  const zoneNow = new Date("2030-06-21T05:00Z");
  assert.equal(
    (await api.queueRetention(zoneNow)).queued,
    1,
    "Previous UTC date is this local anniversary",
  );
  const zoneEvent = (
    await q("SELECT * FROM mg_tg_retention_events WHERE user_id=103")
  )[0];
  assert.equal(zoneEvent.local_day, "2030-06-21");
  assert(
    (
      await api.retentionReply(tx, zoneEvent.outbox_id, 103, zoneNow)
    ).text.includes("Film 40"),
  );
  await q(
    "UPDATE mg_rating_moments SET perfect_at=NULL WHERE rating_id IN(SELECT id FROM mg_ratings WHERE user_id=103 AND movie_id=40)",
  );
  assert.equal(
    await api.retentionReply(tx, zoneEvent.outbox_id, 103, zoneNow),
    null,
    "Another anniversary never replaces the reserved source",
  );
  await q("SET TIME ZONE 'UTC'");
  await q("DELETE FROM mg_comments WHERE id=$1", [comment]);
  assert.equal(
    await api.retentionReply(tx, e.outbox_id, 101, socialNow),
    null,
    "Deleted comment cannot be delivered",
  );
  // Safe rolling upgrade: existing assistant remains readable without the new tables.
  await pg.exec(
    "ALTER TABLE mg_tg_retention_preferences RENAME TO retention_test_missing",
  );
  assert.equal((await api.assistantSnapshot(102)).retentionAvailable, false);
  assert.equal((await api.queueRetention(socialNow)).status, "unavailable");
  await assert.rejects(() => pref(102, "socialDiscovery"));
  await pg.exec(
    "ALTER TABLE retention_test_missing RENAME TO mg_tg_retention_preferences",
  );
  await pg.exec(upgrade); // Also idempotent after real retention reservations exist.
  await pg.exec("SET ROLE anon");
  await assert.rejects(() => q("select * from mg_tg_retention_events"));
  await assert.rejects(() => q("select * from mg_rating_moments"));
  await pg.exec("RESET ROLE");
  console.log(
    "PASS retention: real repeatable migrations/RLS, no fabricated legacy dates, exact perfect-score anniversary/reset/related genres, canonical UTC streak and cancellation, both social consents/friendship/10-score agreement/no spoilers, identity and source revalidation, per-day/per-week reservations/concurrency, quiet hours, disconnect and missing-schema fallback. No provider network, production writes or passive XP/watch actions.",
  );
} finally {
  global.fetch = oldFetch;
  process.env = env;
  delete global.__retentionDb;
  await pg.close();
}
