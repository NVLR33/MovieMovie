// All SQL/route/business logic is real; only auth context, Next after and Telegram HTTP mocked.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import Module from "node:module";
import { resolve, dirname } from "node:path";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { NextRequest } from "next/server.js";
const pg = new PGlite(),
  env = { ...process.env },
  fetchBefore = global.fetch;
try {
  await pg.exec("CREATE ROLE anon;CREATE ROLE authenticated;");
  await pg.exec(
    fs.readFileSync(
      "tests/integration/fixtures/pre-economy-schema.sql",
      "utf8",
    ),
  );
  await pg.exec(fs.readFileSync("scripts/supabase/01-upgrade.sql", "utf8"));
  await pg.exec(fs.readFileSync("scripts/supabase/01-upgrade.sql", "utf8"));
  assert.deepEqual(
    (
      await pg.query(
        fs.readFileSync("scripts/supabase/03-schema-audit.sql", "utf8"),
      )
    ).rows.filter((r) => r.result !== "OK"),
    [],
  );
  Object.assign(process.env, {
    SESSION_SECRET: "isolated-expansion-session-secret-0000000001",
    TELEGRAM_BOT_TOKEN: "isolated-expansion-token",
    NEXT_PUBLIC_TELEGRAM_BOT_NAME: "isolated_bot",
    TELEGRAM_WEBHOOK_SECRET: "w".repeat(40),
    TELEGRAM_DISPATCH_SECRET: "d".repeat(40),
    SITE_URL: "https://moviemovie.test",
    TELEGRAM_MINI_APP_ENABLED: "true",
    TELEGRAM_SOCIAL_ENABLED: "true",
  });
  global.__expansionDb = drizzle(pg);
  global.__expansionUser = null;
  global.__expansionAfter = [];
  const built = await build({
    stdin: {
      contents:
        "export {POST as mini} from './src/app/api/telegram/mini/route';export {POST as webhook} from './src/app/api/telegram/webhook/route';export {POST as action} from './src/app/api/action/route';export {GET as data} from './src/app/api/data/route';export * from './src/lib/telegram-social-server';export * from './src/lib/telegram-assistant-server';export * from './src/lib/telegram-media-server';",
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
          for (const [filter, path] of [
            [/^@\/db$/, "db"],
            [/^@\/lib\/auth$/, "auth"],
            [/^next\/server$/, "next"],
          ])
            b.onResolve({ filter }, () => ({ path, namespace: "fixture" }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({
            loader: "js",
            resolveDir: process.cwd(),
            contents:
              a.path === "db"
                ? "export const db=globalThis.__expansionDb;"
                : a.path === "auth"
                  ? "export const getUser=async()=>globalThis.__expansionUser;export const publicUser=u=>u;"
                  : "export {NextResponse} from 'next/server.js';export const after=fn=>globalThis.__expansionAfter.push(fn);",
          }));
        },
      },
    ],
  });
  const file = resolve("tests/integration/expansion-fixture.cjs"),
    mod = new Module(file);
  mod.paths = Module._nodeModulePaths(dirname(file));
  mod._compile(built.outputFiles[0].text, file);
  const api = mod.exports;
  const q = async (s, p = []) => (await pg.query(s, p)).rows,
    one = async (s, p = []) => (await q(s, p))[0];
  await pg.exec(
    "INSERT INTO mg_users(id,email,username,telegram_id,role)VALUES(1,'one@test','One','101','admin'),(2,'two@test','Two','202','visitor'),(3,'three@test','Three','303','visitor');INSERT INTO mg_friendships(from_id,to_id,status)VALUES(1,2,'accepted');",
  );
  for (let i = 1; i <= 10; i++)
    await q(
      "INSERT INTO mg_movies(id,title,description,category,genre,year,duration,poster,director,country)VALUES($1,$2,'Story','Фильм',$3,$4,100,'https://images.example.test/poster.jpg',$5,$6)",
      [
        i,
        i === 1 ? "Интерстеллар" : i === 10 ? "Film <b>& 10" : `Фильм ${i}`,
        i <= 7 ? "Фантастика" : "Драма",
        1980 + i,
        `Director ${i}`,
        `Country ${i}`,
      ],
    );
  const requests = [];
  let failInline = false,
    memberStatus = new Map([
      ["101", "member"],
      ["202", "member"],
      ["303", "left"],
    ]);
  global.fetch = async (url, options) => {
    const method = new URL(url).pathname.split("/").at(-1),
      body = JSON.parse(options.body);
    requests.push({ method, body });
    if (method === "getChatMember")
      return Response.json({
        ok: true,
        result: { status: memberStatus.get(String(body.user_id)) || "left" },
      });
    if (method === "answerInlineQuery" && failInline)
      return Response.json({ ok: false, error_code: 500 }, { status: 500 });
    assert(
      ["sendMessage", "answerInlineQuery", "answerCallbackQuery"].includes(
        method,
      ),
    );
    return Response.json({ ok: true, result: {} });
  };
  const sign = (id) => {
    const p = new URLSearchParams({
      user: JSON.stringify({ id }),
      auth_date: String(Math.floor(Date.now() / 1000)),
    });
    const key = createHmac("sha256", "WebAppData")
      .update(process.env.TELEGRAM_BOT_TOKEN)
      .digest();
    p.set(
      "hash",
      createHmac("sha256", key)
        .update(
          [...p]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => `${k}=${v}`)
            .join("\n"),
        )
        .digest("hex"),
    );
    return p.toString();
  };
  const call = async (fn, path, body, status = 200, token, headers = {}) => {
    const r = await fn(
      new NextRequest("https://moviemovie.test" + path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: "Bearer " + token } : {}),
          ...headers,
        },
        body: JSON.stringify(body),
      }),
    );
    const data = await r.json();
    assert.equal(r.status, status, JSON.stringify(data));
    assert(!/Failed query|postgresql:\/\//.test(JSON.stringify(data)));
    return data;
  };
  const mini = (body, t, status = 200) =>
    call(api.mini, "/api/telegram/mini", body, status, t);
  const a = (await mini({ action: "authenticate", initData: sign(101) })).token,
    b = (await mini({ action: "authenticate", initData: sign(202) })).token,
    c = (await mini({ action: "authenticate", initData: sign(303) })).token;
  await mini({ action: "film-action", command: "role", movieId: 10 }, a, 400);
  await mini(
    { action: "film-action", command: ["watch"], movieId: 10 },
    a,
    400,
  );
  await mini({ action: "duel-create", rematchId: 123 }, a, 400);
  await mini(
    { action: "film-action", command: "bookmark", movieId: 10 },
    a,
    400,
  );
  await mini(
    {
      action: "film-action",
      command: "bookmark",
      movieId: 10,
      saved: true,
      userId: 2,
    },
    a,
  );
  assert((await mini({ action: "library" }, a)).bookmarks.includes(10));
  assert(!(await mini({ action: "library" }, b)).bookmarks.includes(10));
  await Promise.all([
    mini({ action: "film-action", command: "watch", movieId: 10 }, a),
    mini({ action: "film-action", command: "watch", movieId: 10 }, a),
  ]);
  assert.equal((await one("select xp from mg_users where id=1")).xp, 35);
  await mini(
    { action: "film-action", command: "bookmark", movieId: 10, saved: true },
    a,
    400,
  );
  global.__expansionUser = (await q("select * from mg_users where id=1"))[0];
  // Shared website handler cannot mint the watch reward a second time.
  await call(api.action, "/api/action", { action: "watch", movieId: 10 });
  assert.equal((await one("select xp from mg_users where id=1")).xp, 35);
  await mini(
    { action: "film-action", command: "rate", movieId: 10, value: 9 },
    a,
  );
  await mini(
    { action: "film-action", command: "rate", movieId: 10, value: 8 },
    a,
  );
  assert.equal((await one("select xp from mg_users where id=1")).xp, 45);
  await mini(
    { action: "film-action", command: "rate", movieId: 10, value: 100 },
    a,
    400,
  );
  await mini({ action: "film-action", command: "favorite", movieId: 10 }, a);
  await mini({ action: "film-action", command: "favorite", movieId: 10 }, a);
  assert((await mini({ action: "library" }, a)).favorites.includes(10));
  await mini({ action: "film-action", command: "unfavorite", movieId: 10 }, a);
  await mini({ action: "film-action", command: "unwatch", movieId: 10 }, a);
  assert.equal((await one("select xp from mg_users where id=1")).xp, 10);
  global.__expansionUser = null;
  // Public inline search: no account needed, no private profile fields, literal wildcards, escaped HTML.
  let seq = 10000;
  const social = (u) => api.handleSocialUpdate({ id: seq++, ...u });
  await social({
    kind: "inline",
    telegramId: "999",
    queryId: "query-1",
    query: "Интер",
  });
  let result = requests.at(-1).body.results;
  assert.equal(result.length, 1);
  assert.equal(result[0].title, "Интерстеллар");
  assert(!JSON.stringify(result).includes("email"));
  await social({
    kind: "inline",
    telegramId: "999",
    queryId: "query-2",
    query: "%",
  });
  assert.equal(requests.at(-1).body.results.length, 0);
  await social({
    kind: "inline",
    telegramId: "999",
    queryId: "query-3",
    query: "Film",
  });
  assert.match(
    requests.at(-1).body.results[0].input_message_content.message_text,
    /&lt;b&gt;&amp;/,
  );
  failInline = true;
  const retry = {
    id: seq++,
    kind: "inline",
    telegramId: "888",
    queryId: "retry-query",
    query: "Интер",
  };
  await assert.rejects(() => api.handleSocialUpdate(retry));
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_telegram_updates where update_id=$1",
        [retry.id],
      )
    ).n,
    0,
  );
  failInline = false;
  await api.handleSocialUpdate(retry);
  const group = (telegramId, command, chatId = "-1001") =>
    social({ kind: "group", telegramId, command, chatId });
  const latest = async (chat = "-1001") =>
    (
      await one(
        "select payload from mg_telegram_outbox where chat_id=$1 order by id desc limit 1",
        [chat],
      )
    )?.payload;
  await group("999", "join");
  assert.match((await latest()).text, /привяжи/);
  await group("101", "join");
  await group("202", "join");
  assert.equal(
    (await one("select count(*)::int n from mg_tg_group_members")).n,
    2,
  );
  await pg.exec(
    "INSERT INTO mg_watches(user_id,movie_id)VALUES(1,1),(2,2);INSERT INTO mg_ratings(user_id,movie_id,value)VALUES(1,1,9),(2,2,8);",
  );
  const xpBefore = (await one("select xp from mg_users where id=1")).xp;
  await group("101", "random");
  let pick = await latest();
  assert.match(pick.text, /Учтено участников: 2 из 2/);
  assert(!pick.text.includes("One") && !pick.text.includes("Two"));
  const picked = Number(
    new URL(pick.reply_markup.inline_keyboard[0][0].url).pathname
      .split("/")
      .at(-1),
  );
  assert(![1, 2].includes(picked));
  assert.equal((await one("select xp from mg_users where id=1")).xp, xpBefore);
  const current = seq++;
  assert.equal(
    await api.handleSocialUpdate({
      id: current,
      kind: "group",
      telegramId: "101",
      command: "members",
      chatId: "-1001",
    }),
    "handled",
  );
  assert.equal(
    await api.handleSocialUpdate({
      id: current,
      kind: "group",
      telegramId: "101",
      command: "members",
      chatId: "-1001",
    }),
    "duplicate",
  );
  await group("303", "random");
  assert.match((await latest()).text, /Сначала отправь \/join/);
  await pg.exec("update mg_tg_group_chats set last_pick_at=null");
  memberStatus.set("202", "left");
  await group("101", "random");
  assert.match((await latest()).text, /Учтено участников: 1 из 2/);
  await pg.exec("update mg_tg_group_chats set last_pick_at=null");
  memberStatus.set("101", "left");
  await group("101", "random");
  assert.match((await latest()).text, /Не удалось подтвердить/);
  memberStatus.set("101", "member");
  memberStatus.set("202", "member");
  await group("202", "leave");
  assert.equal(
    (await one("select count(*)::int n from mg_tg_group_members")).n,
    1,
  );
  await group("101", "join", "-2002");
  await group("101", "removed");
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_tg_group_members where chat_id='-1001'",
      )
    ).n,
    0,
  );
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_tg_group_members where chat_id='-2002'",
      )
    ).n,
    1,
  );
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_telegram_outbox where chat_id='-1001' and status='pending'",
      )
    ).n,
    0,
  );
  // Mini App can revoke group consent even if the private bot has never been started.
  await mini({ action: "settings", change: { action: "leave-groups" } }, a);
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_tg_group_members where user_id=1",
      )
    ).n,
    0,
  );
  // Group and inline entry points pass through the secret-checked real webhook.
  await call(
    api.webhook,
    "/api/telegram/webhook",
    {
      update_id: seq++,
      inline_query: { id: "from-webhook", from: { id: 707 }, query: "Интер" },
    },
    403,
  );
  await call(
    api.webhook,
    "/api/telegram/webhook",
    {
      update_id: seq++,
      inline_query: { id: "from-webhook", from: { id: 707 }, query: "Интер" },
    },
    200,
    null,
    { "x-telegram-bot-api-secret-token": process.env.TELEGRAM_WEBHOOK_SECRET },
  );
  assert.equal(requests.at(-1).method, "answerInlineQuery");
  // Curated frames: administrator only, explicit rights confirmation and no arbitrary schemes.
  await mini({ action: "quiz-media-list" }, b, 403);
  await mini(
    {
      action: "quiz-media-save",
      movieId: 3,
      url: "https://images.example.test/frame.jpg",
      alt: "Космический корабль среди звёзд",
      rights: "Licensed test fixture",
    },
    a,
    400,
  );
  await mini(
    {
      action: "quiz-media-save",
      movieId: 3,
      url: "javascript:alert(1)",
      alt: "Космический корабль среди звёзд",
      rights: "Licensed test fixture",
      rightsConfirmed: true,
    },
    a,
    400,
  );
  for (let i = 3; i <= 7; i++)
    await mini(
      {
        action: "quiz-media-save",
        movieId: i,
        url: `https://images.example.test/frame-${i}.jpg`,
        alt: "Космический корабль среди звёзд",
        rights: "Licensed synthetic test fixture",
        rightsConfirmed: true,
        theme: "Космос",
      },
      a,
    );
  const day = await mini({ action: "daily" }, a);
  assert(day.question.image);
  assert(!JSON.stringify(day.question).includes("correct"));
  const dayCorrect = (
    await one("select question from mg_tg_daily_quizzes where day=$1", [
      day.day,
    ])
  ).question.correct;
  await mini({ action: "daily-answer", day: day.day, choice: dayCorrect }, a);
  await mini({ action: "daily-answer", day: day.day, choice: dayCorrect }, a);
  assert.equal(
    (await one("select xp from mg_users where id=1")).xp,
    xpBefore + 15,
  );
  // Directed invitation, history and rematch share participant checks and never grant XP.
  await pg.exec(
    "INSERT INTO mg_telegram_connections(user_id,telegram_id,enabled)VALUES(2,'202',true)",
  );
  await mini({ action: "duel-create", friendId: 3 }, a, 403);
  const duel = await mini(
    { action: "duel-create", friendId: 2, topic: "frames" },
    a,
  );
  assert.equal(duel.players.length, 2);
  const privateDuel = await one("select * from mg_tg_duels where id=$1", [
    duel.id,
  ]);
  assert.equal(privateDuel.questions.length, 5);
  assert(privateDuel.questions.every((q) => q.image));
  const notice = await one(
    "select * from mg_notifications where user_id=2 and event_type='duel_invite' order by id desc limit 1",
  );
  assert(notice);
  const job = await one(
    "select payload from mg_telegram_outbox where notification_id=$1",
    [notice.id],
  );
  assert(
    job.payload.reply_markup.inline_keyboard[0][0].url.includes(
      "startapp=duel_",
    ),
  );
  await mini({ action: "duel-create", rematchId: duel.id }, a, 409);
  await mini({ action: "duel-ready", duelId: duel.id }, a);
  const noticeCount = (
    await one(
      "select count(*)::int n from mg_notifications where event_type='duel_invite'",
    )
  ).n;
  await mini({ action: "duel-ready", duelId: duel.id }, a);
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_notifications where event_type='duel_invite'",
      )
    ).n,
    noticeCount,
  );
  await mini({ action: "duel-ready", duelId: duel.id }, b);
  await q(
    "update mg_tg_duels set starts_at=now()-interval '101 seconds' where id=$1",
    [duel.id],
  );
  const rematch = await mini({ action: "duel-create", rematchId: duel.id }, a),
    same = await mini({ action: "duel-create", rematchId: duel.id }, b);
  assert.equal(rematch.id, same.id);
  await mini({ action: "duel-create", rematchId: duel.id }, c, 403);
  assert(
    (await mini({ action: "duel-history" }, a)).history.some(
      (h) => h.id === duel.id,
    ),
  );
  assert(
    !(await mini({ action: "duel-history" }, c)).history.some(
      (h) => h.id === duel.id,
    ),
  );
  assert.equal(
    (await one("select xp from mg_users where id=1")).xp,
    xpBefore + 15,
  );
  const media = await mini({ action: "quiz-media-list" }, a);
  await mini({ action: "quiz-media-disable", id: media.media[0].id }, a);
  assert.equal((await api.approvedFrames()).length, 4);
  await pg.exec(
    "ALTER TABLE mg_tg_quiz_media RENAME TO mg_tg_quiz_media_hidden",
  );
  assert.deepEqual(await api.approvedFrames(), []);
  await pg.exec(
    "ALTER TABLE mg_tg_quiz_media_hidden RENAME TO mg_tg_quiz_media",
  );
  for (const role of ["anon", "authenticated"])
    for (const table of [
      "mg_tg_group_chats",
      "mg_tg_group_members",
      "mg_tg_quiz_media",
    ])
      for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"])
        assert.equal(
          (
            await one("select has_table_privilege($1,$2,$3) allowed", [
              role,
              table,
              privilege,
            ])
          ).allowed,
          false,
        );
  console.log(
    "PASS Telegram expansion: real shared library actions/XP once, privacy-scoped ownership, inline public/literal/escaped search and retry, group opt-in/leave/live membership/union exclusion/rate/dedupe/removal, webhook secret boundary, curated media/admin/rights/fallback, daily XP once, directed invite/ready/history/rematch and RLS. Only Telegram HTTP/auth context mocked.",
  );
} finally {
  global.fetch = fetchBefore;
  for (const k of Object.keys(process.env))
    if (!(k in env)) delete process.env[k];
  Object.assign(process.env, env);
  await pg.close();
  delete global.__expansionDb;
  delete global.__expansionUser;
  delete global.__expansionAfter;
}
