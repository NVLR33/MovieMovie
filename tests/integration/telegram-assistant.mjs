// Isolated PGlite: real migrations/triggers/assistant services and API routes.
// Only the auth context, Next after() and Telegram HTTP are replaced.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import Module from "node:module";
import { resolve, dirname } from "node:path";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
const pg = new PGlite(),
  env = { ...process.env },
  originalFetch = global.fetch,
  root = process.cwd();
let checks = 0;
try {
  await pg.exec("CREATE ROLE anon;CREATE ROLE authenticated;");
  await pg.exec(
    fs.readFileSync(
      "tests/integration/fixtures/pre-economy-schema.sql",
      "utf8",
    ),
  );
  await pg.exec(fs.readFileSync("scripts/supabase/01-upgrade.sql", "utf8"));
  // Bundle is intentionally rerunnable and does not backfill notifications.
  await pg.exec(fs.readFileSync("scripts/supabase/01-upgrade.sql", "utf8"));
  const audit = await pg.query(
    fs.readFileSync("scripts/supabase/03-schema-audit.sql", "utf8"),
  );
  assert.deepEqual(
    audit.rows.filter((r) => r.result !== "OK"),
    [],
  );
  for (const role of ["anon", "authenticated"])
    for (const table of [
      "mg_telegram_connections",
      "mg_telegram_updates",
      "mg_telegram_outbox",
      "mg_tg_daily_quizzes",
      "mg_tg_daily_attempts",
      "mg_tg_duels",
      "mg_tg_duel_answers",
    ])
      for (const grant of ["SELECT", "INSERT", "UPDATE", "DELETE"])
        assert.equal(
          (
            await pg.query("select has_table_privilege($1,$2,$3) allowed", [
              role,
              table,
              grant,
            ])
          ).rows[0].allowed,
          false,
        );
  checks++;
  Object.assign(process.env, {
    NODE_ENV: "production",
    SESSION_SECRET: "isolated-mini-app-integration-session-secret",
    SITE_URL: "https://moviemovie.test",
    TELEGRAM_BOT_TOKEN: "isolated-bot-token",
    NEXT_PUBLIC_TELEGRAM_BOT_NAME: "isolated_bot",
    TELEGRAM_WEBHOOK_SECRET: "w".repeat(40),
    TELEGRAM_DISPATCH_SECRET: "d".repeat(40),
  });
  global.__telegramDb = drizzle(pg);
  global.__telegramUser = null;
  global.__telegramAfter = [];
  const built = await build({
    stdin: {
      contents:
        "export * from './src/lib/notification-inbox-server';export * from './src/lib/telegram-assistant-server';export {GET,POST} from './src/app/api/telegram/route';export {POST as webhook} from './src/app/api/telegram/webhook/route';export {POST as dispatch} from './src/app/api/telegram/dispatch/route';export {POST as mini} from './src/app/api/telegram/mini/route';export * from './src/lib/telegram-quiz-server';",
      resolveDir: root,
      loader: "ts",
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    packages: "external",
    plugins: [
      {
        name: "isolated-telegram",
        setup(b) {
          b.onResolve({ filter: /^@\/db$/ }, () => ({
            path: "db",
            namespace: "fixture",
          }));
          b.onResolve({ filter: /^@\/lib\/auth$/ }, () => ({
            path: "auth",
            namespace: "fixture",
          }));
          b.onResolve({ filter: /^next\/server$/ }, () => ({
            path: "next",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({
            resolveDir: root,
            loader: "js",
            contents:
              args.path === "db"
                ? "export const db=globalThis.__telegramDb;"
                : args.path === "auth"
                  ? "export const getUser=async()=>globalThis.__telegramUser;"
                  : "export {NextResponse} from 'next/server.js';export const after=fn=>globalThis.__telegramAfter.push(fn);",
          }));
        },
      },
    ],
  });
  const filename = resolve(root, "tests/integration/telegram-fixture.cjs"),
    loaded = new Module(filename);
  loaded.paths = Module._nodeModulePaths(dirname(filename));
  loaded._compile(built.outputFiles[0].text, filename);
  const api = loaded.exports;
  const q = async (text, params = []) => (await pg.query(text, params)).rows;
  const one = async (text, params = []) => (await q(text, params))[0];
  const make = async (name, tg) =>
    (
      await one(
        "insert into mg_users(email,username,telegram_id) values($1,$2,$3) returning id",
        [`${name}@test.local`, name, tg],
      )
    ).id;
  const a = await make("Sender", "101"),
    b = await make("Friend", "202"),
    outsider = await make("Other", "303");
  const film = (
    await one(
      "insert into mg_movies(title,original_title,description,category,genre,year,duration,poster) values('Дюна','Dune','fixture','Фильм','Фантастика',2021,155,'') returning id",
    )
  ).id;
  const film2 = (
    await one(
      "insert into mg_movies(title,description,category,genre,year,duration,poster) values('Дюна 2','fixture','Фильм','Фантастика',2024,166,'') returning id",
    )
  ).id;
  await q(
    "insert into mg_friendships(from_id,to_id,status) values($1,$2,'accepted'),($1,$2,'accepted'),($1,$3,'pending')",
    [a, b, outsider],
  );
  let seq = 1;
  const u = (id, text, callback = false) => ({
    id: seq++,
    telegramId: String(id),
    text,
    ...(callback ? { callbackId: `cb${seq}` } : {}),
  });
  const handle = (id, text, callback = false) =>
    api.handleAssistantUpdate(u(id, text, callback));
  const latest = async (id) =>
    (
      await one(
        "select payload from mg_telegram_outbox where chat_id=$1 and category='command' order by id desc limit 1",
        [String(id)],
      )
    )?.payload;
  let sent = [],
    nextError = null;
  global.fetch = async (url, options) => {
    assert.match(
      String(url),
      /^https:\/\/api\.telegram\.org\/botisolated-bot-token\/(sendMessage|answerCallbackQuery)$/,
    );
    assert.equal(options.redirect, "error");
    const body = JSON.parse(options.body);
    sent.push(body);
    if (nextError) {
      const e = nextError;
      nextError = null;
      return Response.json(
        { ok: false, error_code: e.code, parameters: { retry_after: e.retry } },
        { status: e.code },
      );
    }
    assert.equal(body.parse_mode, undefined);
    return Response.json({ ok: true, result: { message_id: 77 } });
  };
  const req = (path, body, headers = {}) =>
    new Request("https://moviemovie.test" + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  assert.equal((await api.GET()).status, 401);
  assert.equal(
    (await api.POST(req("/api/telegram", { action: "disconnect" }))).status,
    401,
  );
  assert.equal(
    (await api.webhook(req("/api/telegram/webhook", {}))).status,
    403,
  );
  assert.equal(
    (await api.dispatch(req("/api/telegram/dispatch", {}))).status,
    403,
  );
  checks++;
  await handle(999, "/start");
  assert.match((await latest(999)).text, /привяжи Telegram/);
  await handle(101, "/start");
  await handle(202, "/start");
  assert.equal((await api.assistantSnapshot(a)).connected, true);
  assert.equal((await api.assistantSnapshot(a)).enabled, false);
  assert.equal((await api.assistantSnapshot(a)).shareRatings, false);
  assert(
    !JSON.stringify(await api.assistantSnapshot(a)).includes("telegram_id"),
  );
  const before = (await one("select count(*)::int n from mg_users")).n;
  await handle(777, "Дюна");
  assert.equal((await one("select count(*)::int n from mg_users")).n, before);
  await handle(101, "Dune");
  const found = await latest(101);
  assert.match(found.text, /Дюна/);
  assert.equal(
    found.reply_markup.inline_keyboard[0][0].callback_data,
    `save:${film}`,
  );
  assert.equal(
    (await one("select count(*)::int n from mg_bookmarks")).n,
    0,
    "search never saves automatically",
  );
  await handle(101, "100%_");
  assert.match((await latest(101)).text, /Не нашёл/);
  const save = u(101, `save:${film}`, true);
  await api.handleAssistantUpdate(save);
  await api.handleAssistantUpdate(save);
  await handle(101, `save:${film}`, true);
  assert.equal(
    (
      await one("select count(*)::int n from mg_bookmarks where user_id=$1", [
        a,
      ])
    ).n,
    1,
  );
  assert.match((await latest(101)).text, /уже в/);
  assert.equal(
    (
      await one("select count(*)::int n from mg_bookmarks where user_id=$1", [
        b,
      ])
    ).n,
    0,
  );
  await q("insert into mg_watches(user_id,movie_id) values($1,$2)", [a, film2]);
  await handle(101, `save:${film2}`, true);
  assert.match((await latest(101)).text, /уже просмотрено/);
  await handle(101, `save:2147483647`, true);
  assert.match((await latest(101)).text, /не доступен/);
  await handle(101, "/watchlist");
  assert.match((await latest(101)).text, /Дюна/);
  await handle(101, "/random");
  assert.match((await latest(101)).text, /из твоего списка/);
  assert.equal(
    (await one("select xp from mg_users where id=$1", [a])).xp,
    0,
    "bot saves cannot grant XP",
  );
  checks++;
  // All notification producers are covered by the trigger, without history backfill.
  await q(
    "insert into mg_notifications(user_id,message,link) values($1,'before consent','/friends')",
    [b],
  );
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_telegram_outbox where category<>'command'",
      )
    ).n,
    0,
  );
  await handle(202, "pref:enabled:1", true);
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_telegram_outbox where category<>'command'",
      )
    ).n,
    0,
  );
  await q(
    "insert into mg_notifications(user_id,actor_id,message,link) values($1,$2,'Friend request','/friends')",
    [b, a],
  );
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_telegram_outbox where category='site'",
      )
    ).n,
    1,
  );
  await q("insert into mg_ratings(user_id,movie_id,value) values($1,$2,10)", [
    a,
    film,
  ]);
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_notifications where event_type='friend_rating'",
      )
    ).n,
    0,
    "sharing is opt-in",
  );
  await handle(101, "pref:share:1", true);
  await q("insert into mg_ratings(user_id,movie_id,value) values($1,$2,9.5)", [
    a,
    film2,
  ]);
  const notice = await one(
    "select * from mg_notifications where event_type='friend_rating'",
  );
  assert.equal(notice.user_id, b);
  assert.match(notice.message, /9.5\/10/);
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_notifications where event_type='friend_rating'",
      )
    ).n,
    1,
    "duplicate friendship rows and pending requests do not duplicate or leak",
  );
  await q("update mg_ratings set value=10 where user_id=$1 and movie_id=$2", [
    a,
    film2,
  ]);
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_notifications where event_type='friend_rating'",
      )
    ).n,
    1,
  );
  checks++;
  // Remove command replies from delivery tests, preserving realistic notice rows.
  await q(
    "update mg_telegram_outbox set status='dead',finished_at=now() where category='command'",
  );
  await api.dispatchAssistant(10);
  assert(
    sent.some((s) => s.chat_id === "202" && s.text.includes("Friend request")),
  );
  await q("update mg_telegram_connections set last_sent_at=null");
  await q(
    "update mg_telegram_outbox set available_at=now() where status='pending'",
  );
  await api.dispatchAssistant(10);
  assert(sent.some((s) => s.text?.includes("Оценка друга")));
  await q(
    "insert into mg_notifications(user_id,message,link,read) values($1,'already read','/friends',true),($1,'unsafe link','https://evil.test',false)",
    [b],
  );
  await q("update mg_telegram_connections set last_sent_at=null");
  sent = [];
  await api.dispatchAssistant(10);
  assert(!sent.some((s) => s.text?.includes("already read")));
  const unsafe = sent.find((s) => s.text?.includes("unsafe link"));
  assert(unsafe);
  assert.equal(unsafe.reply_markup, undefined);
  await q(
    "insert into mg_notifications(user_id,message) values($1,'cleared before delivery')",
    [b],
  );
  await api.clearNotifications(b, true);
  sent = [];
  await q("update mg_telegram_connections set last_sent_at=null");
  await api.dispatchAssistant(10);
  assert(!sent.some((s) => s.text?.includes("cleared before delivery")));
  checks++;
  // Revoked sharing/friendship and pause suppress queued deliveries at send time.
  await q(
    "insert into mg_notifications(user_id,actor_id,message,link,event_type) values($1,$2,'private rating','/movie/1','friend_rating')",
    [b, a],
  );
  await api.changeAssistantSettings(a, {
    action: "preference",
    key: "shareRatings",
    value: false,
  });
  await q("update mg_telegram_connections set last_sent_at=null");
  sent = [];
  await api.dispatchAssistant(10);
  assert(!sent.some((s) => s.text?.includes("private rating")));
  await q(
    "insert into mg_notifications(user_id,message,link) values($1,'paused notice','/friends')",
    [b],
  );
  await api.changeAssistantSettings(b, {
    action: "preference",
    key: "enabled",
    value: false,
  });
  await api.dispatchAssistant(10);
  assert(!sent.some((s) => s.text?.includes("paused notice")));
  await api.changeAssistantSettings(b, {
    action: "preference",
    key: "enabled",
    value: true,
  });
  await q(
    "insert into mg_notifications(user_id,message,link) values($1,'retry notice','/friends')",
    [b],
  );
  await q("update mg_telegram_connections set last_sent_at=null");
  sent = [];
  nextError = { code: 429, retry: 100 };
  const retry = await api.dispatchAssistant(1);
  assert.equal(retry.retried, 1);
  assert.equal(
    (
      await one(
        "select status from mg_telegram_outbox where status='pending' and category='site' order by id desc limit 1",
      )
    ).status,
    "pending",
  );
  await q(
    "update mg_telegram_outbox set available_at=now() where status='pending'",
  );
  await q("update mg_telegram_connections set last_sent_at=null");
  await api.dispatchAssistant(1);
  assert.equal(sent.filter((s) => s.text?.includes("retry notice")).length, 2);
  await q(
    "insert into mg_notifications(user_id,message,link) values($1,'block notice','/friends')",
    [b],
  );
  await q("update mg_telegram_connections set last_sent_at=null");
  nextError = { code: 403 };
  await api.dispatchAssistant(1);
  assert.equal((await api.assistantSnapshot(b)).enabled, false);
  checks++;
  // APIs: body cannot select a different user, strict CSRF/action schema and redacted snapshots.
  global.__telegramUser = { id: a };
  assert.equal(
    (
      await api.POST(
        req(
          "/api/telegram",
          { action: "preference", key: "enabled", value: true },
          { origin: "https://evil.test" },
        ),
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await api.POST(
        req("/api/telegram", {
          action: "preference",
          key: "telegram_id",
          value: true,
        }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await api.POST(
        req("/api/telegram", {
          action: "preference",
          key: "enabled",
          value: "false",
        }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await api.POST(
        req("/api/telegram", {
          action: "preference",
          key: "enabled",
          value: true,
          userId: b,
        }),
      )
    ).status,
    200,
  );
  assert.equal((await api.assistantSnapshot(a)).enabled, true);
  assert.equal((await api.assistantSnapshot(b)).enabled, false);
  await api.changeAssistantSettings(a, { action: "disconnect" });
  assert.equal((await api.assistantSnapshot(a)).shareRatings, false);
  assert.equal(
    (await one("select telegram_id from mg_users where id=$1", [a]))
      .telegram_id,
    "101",
  );
  // Account identity is checked again at delivery, not trusted from a saved connection.
  await api.changeAssistantSettings(a, {
    action: "preference",
    key: "enabled",
    value: true,
  });
  await q(
    "insert into mg_notifications(user_id,message,link) values($1,'identity changed','/friends')",
    [a],
  );
  await q("update mg_users set telegram_id='404' where id=$1", [a]);
  sent = [];
  await api.dispatchAssistant(20);
  assert(!sent.some((s) => s.text?.includes("identity changed")));
  assert.equal((await api.assistantSnapshot(a)).connected, false);
  await q("update mg_users set telegram_id='101' where id=$1", [a]);
  await q("update mg_users set is_suspended=true where id=$1", [a]);
  await handle(101, "/watchlist");
  assert.match((await latest(101)).text, /привяжи Telegram/);
  await q("update mg_users set is_suspended=false where id=$1", [a]);
  checks++;
  // Real webhook parses and deduplicates its receipt, invokes background delivery.
  const webhookBody = {
    update_id: 10000,
    message: {
      from: { id: 202 },
      chat: { id: 202, type: "private" },
      date: Math.floor(Date.now() / 1000),
      text: "/help",
    },
  };
  const auth = {
    "x-telegram-bot-api-secret-token": process.env.TELEGRAM_WEBHOOK_SECRET,
  };
  assert.equal(
    (await api.webhook(req("/api/telegram/webhook", webhookBody, auth))).status,
    200,
  );
  assert.equal(
    (await api.webhook(req("/api/telegram/webhook", webhookBody, auth))).status,
    200,
  );
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_telegram_updates where update_id=10000",
      )
    ).n,
    1,
  );
  for (const run of global.__telegramAfter.splice(0)) await run();
  assert.equal(
    (
      await api.dispatch(
        req(
          "/api/telegram/dispatch",
          {},
          { authorization: `Bearer ${process.env.TELEGRAM_DISPATCH_SECRET}` },
        ),
      )
    ).status,
    200,
  );
  const pendingBefore = (
    await one("select count(*)::int n from mg_telegram_outbox")
  ).n;
  for (let i = 0; i < 30; i++) await handle(888, "/help");
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_telegram_outbox where chat_id='888'",
      )
    ).n,
    20,
    "sender flood is bounded",
  );
  assert(
    (await one("select count(*)::int n from mg_telegram_outbox")).n >=
      pendingBefore,
  );
  checks++;
  // Failed response enqueue rolls back both mutation and receipt; retry is safe.
  await q(
    "update mg_telegram_updates set created_at=now()-interval '2 minutes' where telegram_id='101'",
  );
  await q(
    "alter table mg_telegram_outbox add constraint isolated_enqueue_failure check (chat_id<>'101') not valid",
  );
  const removal = u(101, `remove:${film}`, true);
  await assert.rejects(() => api.handleAssistantUpdate(removal));
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_telegram_updates where update_id=$1",
        [removal.id],
      )
    ).n,
    0,
  );
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_bookmarks where user_id=$1 and movie_id=$2",
        [a, film],
      )
    ).n,
    1,
  );
  await q(
    "alter table mg_telegram_outbox drop constraint isolated_enqueue_failure",
  );
  await api.handleAssistantUpdate(removal);
  await api.handleAssistantUpdate(removal);
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_bookmarks where user_id=$1 and movie_id=$2",
        [a, film],
      )
    ).n,
    0,
  );
  await handle(101, `remove:${film}`, true);
  assert.match((await latest(101)).text, /уже нет/);
  await handle(101, `save:${film}`, true);
  // Isolate jobs and exercise overlapping claims, lease recovery and bounded poison jobs.
  await q(
    "update mg_telegram_outbox set status='dead',finished_at=now() where status in ('pending','sending')",
  );
  await api.changeAssistantSettings(b, {
    action: "preference",
    key: "enabled",
    value: true,
  });
  await q(
    "insert into mg_notifications(user_id,message,link) values($1,'concurrent delivery','/friends')",
    [b],
  );
  await q("update mg_telegram_connections set last_sent_at=null");
  sent = [];
  await Promise.all([api.dispatchAssistant(1), api.dispatchAssistant(1)]);
  assert.equal(
    sent.filter((s) => s.text?.includes("concurrent delivery")).length,
    1,
  );
  await q(
    "insert into mg_notifications(user_id,message,link) values($1,'lease recovery','/friends')",
    [b],
  );
  await q(
    "update mg_telegram_outbox set status='sending',locked_until=now()-interval '1 minute',lease='stale' where status='pending'",
  );
  await q("update mg_telegram_connections set last_sent_at=null");
  await api.dispatchAssistant(1);
  assert(sent.some((s) => s.text?.includes("lease recovery")));
  await q(
    "insert into mg_notifications(user_id,message,link) values($1,'poison job','/friends')",
    [b],
  );
  await q("update mg_telegram_outbox set attempts=8 where status='pending'");
  await api.dispatchAssistant(1);
  assert(!sent.some((s) => s.text?.includes("poison job")));
  await q(
    "insert into mg_notifications(user_id,message,link) values($1,'expired job','/friends')",
    [b],
  );
  await q(
    "update mg_telegram_outbox set created_at=now()-interval '25 hours' where status='pending'",
  );
  await api.dispatchAssistant(1);
  assert(!sent.some((s) => s.text?.includes("expired job")));
  await q(
    "insert into mg_notifications(user_id,message,link) values($1,'site stays queued','/friends')",
    [b],
  );
  await api.changeAssistantSettings(b, {
    action: "preference",
    key: "friendRatings",
    value: false,
  });
  assert.equal(
    (
      await one(
        "select status from mg_telegram_outbox o join mg_notifications n on n.id=o.notification_id where n.message='site stays queued'",
      )
    ).status,
    "pending",
  );
  await api.changeAssistantSettings(a, {
    action: "preference",
    key: "shareRatings",
    value: true,
  });
  await q(
    "insert into mg_notifications(user_id,actor_id,message,link,event_type) values($1,$2,'unfriended rating','/movie/1','friend_rating')",
    [b, a],
  );
  await api.changeAssistantSettings(b, {
    action: "preference",
    key: "friendRatings",
    value: true,
  });
  await q(
    "insert into mg_notifications(user_id,actor_id,message,link,event_type) values($1,$2,'unfriended rating 2','/movie/1','friend_rating')",
    [b, a],
  );
  await q("update mg_friendships set status='pending' where from_id=$1", [a]);
  await q("update mg_telegram_connections set last_sent_at=null");
  sent = [];
  await api.dispatchAssistant(10);
  assert(!sent.some((s) => s.text?.includes("unfriended rating")));
  await q(
    "insert into mg_account_identities(user_id,provider,subject) values($1,'telegram','101')",
    [outsider],
  );
  await handle(101, "/watchlist");
  assert.match(
    (await latest(101)).text,
    /привяжи Telegram/,
    "ambiguous identity fails closed",
  );
  await q(
    "delete from mg_account_identities where user_id=$1 and provider='telegram'",
    [outsider],
  );
  checks++;
  global.__telegramUser = { id: a };
  await q(
    "alter table mg_telegram_connections rename to isolated_missing_telegram_connections",
  );
  try {
    const missing = await api.GET();
    assert.equal(missing.status, 503);
    assert.equal((await missing.json()).code, "FEATURE_SCHEMA_NOT_READY");
  } finally {
    await q(
      "alter table isolated_missing_telegram_connections rename to mg_telegram_connections",
    );
  }
  const savedWebhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  process.env.TELEGRAM_WEBHOOK_SECRET = "too-short";
  assert.equal((await api.assistantSnapshot(a)).available, false);
  process.env.TELEGRAM_WEBHOOK_SECRET = savedWebhookSecret;

  // Mini App: signed initData, isolated audience, live identity/session-version and no cookie replacement.
  process.env.TELEGRAM_MINI_APP_ENABLED = "true";
  global.__telegramUser = null;
  const sign = (id, patch = {}) => {
    const p = new URLSearchParams({
      auth_date: String(Math.floor(Date.now() / 1000)),
      user: JSON.stringify({ id, first_name: "Test" }),
      signature: "telegram-third-party-signature",
      ...patch,
    });
    const key = createHmac("sha256", "WebAppData")
      .update(process.env.TELEGRAM_BOT_TOKEN)
      .digest();
    p.set(
      "hash",
      createHmac("sha256", key)
        .update(
          [...p]
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            .map(([k, v]) => `${k}=${v}`)
            .join("\n"),
        )
        .digest("hex"),
    );
    return p.toString();
  };
  const mini = async (body, token, status = 200) => {
    const response = await api.mini(
      req(
        "/api/telegram/mini",
        body,
        token ? { authorization: `Bearer ${token}` } : {},
      ),
    );
    assert.equal(response.status, status, await response.clone().text());
    assert.match(response.headers.get("cache-control"), /private.*no-store/);
    return response.json();
  };
  await mini({ action: "bootstrap" }, null, 401);
  await mini(
    {
      action: "authenticate",
      initData: sign(101).replace("first_name", "tampered"),
    },
    null,
    401,
  );
  await mini({ action: "authenticate", initData: sign(999999) }, null, 409);
  global.__telegramUser = { id: b };
  await mini({ action: "authenticate", initData: sign(101) }, null, 409);
  global.__telegramUser = null;
  let ta = (await mini({ action: "authenticate", initData: sign(101) })).token;
  let tb = (await mini({ action: "authenticate", initData: sign(202) })).token;
  const tc = (await mini({ action: "authenticate", initData: sign(303) }))
    .token;
  const authResponse = await api.mini(
    req("/api/telegram/mini", { action: "authenticate", initData: sign(101) }),
  );
  assert.equal(authResponse.headers.get("set-cookie"), null);
  const boot = await mini({ action: "bootstrap", userId: b }, ta);
  assert.equal(boot.user.id, a);
  assert(!("telegramId" in boot.user));
  const own = (
    await one(
      "insert into mg_notifications(user_id,message,link)values($1,'mini inbox','/friends')returning id",
      [a],
    )
  ).id;
  const foreign = (
    await one(
      "insert into mg_notifications(user_id,message,link)values($1,'foreign inbox','/friends')returning id",
      [b],
    )
  ).id;
  await mini({ action: "notice-read", id: foreign, userId: b }, ta, 404);
  await mini({ action: "notice-read", id: own }, ta);
  assert.equal(
    (await one("select read from mg_notifications where id=$1", [own])).read,
    true,
  );
  await mini({ action: "notices-clear" }, ta, 400);
  await mini({ action: "notices-clear", confirmed: "true" }, ta, 400);
  await q(
    "insert into mg_notifications(user_id,message) select $1,'Archive '||g from generate_series(1,55) g",
    [a],
  );
  assert.equal((await mini({ action: "bootstrap" }, ta)).notices.length, 50);
  const beforeClearXP = (await one("select xp from mg_users where id=$1", [a]))
    .xp;
  await mini({ action: "notices-clear", confirmed: true, userId: b }, ta);
  assert.equal((await mini({ action: "bootstrap" }, ta)).notices.length, 0);
  assert(
    (await mini({ action: "bootstrap" }, tb)).notices.some(
      (n) => n.id === foreign,
    ),
  );
  assert.equal(
    (await one("select read from mg_notifications where id=$1", [foreign]))
      .read,
    false,
  );
  assert(
    (await one("select cleared_at from mg_notifications where id=$1", [own]))
      .cleared_at,
  );
  await mini({ action: "notice-read", id: own }, ta, 404);
  assert.equal(
    (await mini({ action: "notices-clear", confirmed: true }, ta)).cleared,
    0,
  );
  assert.equal(
    (await one("select xp from mg_users where id=$1", [a])).xp,
    beforeClearXP,
  );
  await q("update mg_users set session_version=session_version+1 where id=$1", [
    a,
  ]);
  await mini({ action: "bootstrap" }, ta, 401);
  ta = (await mini({ action: "authenticate", initData: sign(101) })).token;
  await q("update mg_users set is_suspended=true where id=$1", [b]);
  await mini({ action: "bootstrap" }, tb, 401);
  await q("update mg_users set is_suspended=false where id=$1", [b]);
  // Rich, real metadata creates a five-question pool without inventing distractors.
  for (let i = 0; i < 8; i++)
    await q(
      "insert into mg_movies(title,description,category,genre,year,duration,poster,director,country)values($1,'Fixture','Фильм','Драма',$2,90,'',$3,$4)",
      [`Mini film ${i}`, 1980 + i, `Director ${i}`, `Country ${i}`],
    );
  const day = await mini({ action: "daily" }, ta);
  assert.equal(day.attempt, null);
  assert.equal(day.question.options.length, 4);
  assert(!JSON.stringify(day).includes("correctIndex"));
  assert(!JSON.stringify(day).includes("explanation"));
  const correct = (
    await one("select question from mg_tg_daily_quizzes where day=$1", [
      day.day,
    ])
  ).question.correct;
  const beforeXP = (await one("select xp from mg_users where id=$1", [a])).xp;
  await Promise.all([
    mini(
      { action: "daily-answer", day: day.day, choice: correct, xp: 99999 },
      ta,
    ),
    mini({ action: "daily-answer", day: day.day, choice: correct }, ta),
  ]);
  await mini(
    { action: "daily-answer", day: day.day, choice: (correct + 1) % 4 },
    ta,
  );
  assert.equal(
    (await one("select xp from mg_users where id=$1", [a])).xp,
    beforeXP + 15,
  );
  assert.equal(
    (
      await one(
        "select count(*)::int n from mg_tg_daily_attempts where user_id=$1",
        [a],
      )
    ).n,
    1,
  );
  assert.equal((await mini({ action: "daily" }, ta)).attempt.correct, true);
  await mini(
    { action: "daily-answer", day: "2020-01-01", choice: correct },
    tb,
    409,
  );
  await mini(
    { action: "daily-answer", day: day.day, choice: (correct + 1) % 4 },
    tb,
  );
  await q(
    "update mg_telegram_updates set created_at=now()-interval '2 minutes' where telegram_id='202'",
  );
  await handle(202, `quiz:${day.day}:${correct}`, true);
  assert.equal(
    (await mini({ action: "daily" }, tb)).attempt.correct,
    false,
    "bot and Mini App share one immutable attempt",
  );
  await mini({ action: "practice", game: "year", score: 5, xp: 1000 }, ta);
  assert.equal(
    (await one("select xp from mg_users where id=$1", [a])).xp,
    beforeXP + 15,
  );
  await mini({ action: "practice", game: "unknown", score: 5 }, ta, 400);
  // Consent + per-user time zone/hour + unique user/UTC-day delivery.
  await handle(303, "/start");
  await api.changeAssistantSettings(outsider, {
    action: "preference",
    key: "enabled",
    value: true,
  });
  await api.changeAssistantSettings(outsider, {
    action: "preference",
    key: "dailyQuiz",
    value: true,
  });
  await api.changeAssistantSettings(outsider, {
    action: "quiz-schedule",
    timezone: "UTC",
    hour: new Date().getUTCHours(),
  });
  await assert.rejects(() =>
    api.changeAssistantSettings(outsider, {
      action: "quiz-schedule",
      timezone: "Invalid/Zone",
      hour: 9,
    }),
  );
  assert.equal(await api.queueDailyQuizzes(), 1);
  assert.equal(await api.queueDailyQuizzes(), 0);
  const dailyJob = await one(
    "select * from mg_telegram_outbox where category='daily'",
  );
  assert.equal(dailyJob.user_id, outsider);
  assert(!JSON.stringify(dailyJob.payload).includes("correctIndex"));
  await api.changeAssistantSettings(outsider, {
    action: "preference",
    key: "dailyQuiz",
    value: false,
  });
  assert.equal(
    (
      await one("select status from mg_telegram_outbox where id=$1", [
        dailyJob.id,
      ])
    ).status,
    "dead",
  );
  checks++;
  // Two-player authoritative duel: no future answers, clocks ignored, one answer per round.
  await q(
    "update mg_friendships set status='accepted' where from_id=$1 and to_id=$2",
    [a, b],
  );
  let duel = await mini({ action: "duel-create" }, ta);
  const did = duel.id;
  assert.equal(duel.question, null);
  assert.match(duel.shareUrl, /startapp=duel_/);
  assert(!JSON.stringify(duel).includes("correctIndex"));
  await mini({ action: "duel-read", duelId: did }, tc, 403);
  await mini({ action: "duel-join", duelId: did }, tc, 403);
  duel = await mini({ action: "duel-join", duelId: did }, tb);
  assert.equal(duel.players.length, 2);
  await mini({ action: "duel-ready", duelId: did }, ta);
  duel = await mini({ action: "duel-ready", duelId: did }, tb);
  assert.equal(duel.phase, "playing");
  assert.equal(duel.round, -1);
  assert.equal(duel.question, null);
  await mini(
    { action: "duel-answer", duelId: did, round: 0, choice: 0 },
    ta,
    409,
  );
  const privateDuel = await one(
    "select questions from mg_tg_duels where id=$1",
    [did],
  );
  assert.equal(privateDuel.questions.length, 5);
  assert.equal(new Set(privateDuel.questions.map((q) => q.movieId)).size, 5);
  for (let round = 0; round < 5; round++) {
    await q(
      "update mg_tg_duels set starts_at=now()-($2::int*20+1)*interval '1 second' where id=$1",
      [did, round],
    );
    duel = await mini({ action: "duel-read", duelId: did }, ta);
    assert.equal(duel.round, round);
    assert(duel.question);
    assert(!JSON.stringify(duel.question).includes("correct"));
    const answer = privateDuel.questions[round].correct;
    duel = await mini(
      {
        action: "duel-answer",
        duelId: did,
        round,
        choice: answer,
        elapsedMs: -999,
        userId: b,
      },
      ta,
    );
    assert.equal(duel.question, null);
    assert.equal(duel.answer.correct, true);
    await mini(
      { action: "duel-answer", duelId: did, round, choice: (answer + 1) % 4 },
      ta,
    );
    await mini(
      { action: "duel-answer", duelId: did, round, choice: (answer + 1) % 4 },
      tb,
    );
    assert.equal(
      (
        await one(
          "select count(*)::int n from mg_tg_duel_answers where duel_id=$1 and user_id=$2 and round=$3",
          [did, a, round],
        )
      ).n,
      1,
    );
  }
  await q(
    "update mg_tg_duels set starts_at=now()-interval '101 seconds' where id=$1",
    [did],
  );
  duel = await mini({ action: "duel-read", duelId: did }, ta);
  assert.equal(duel.phase, "finished");
  assert.equal(duel.winner, a);
  assert.equal(duel.review.length, 5);
  assert.equal(duel.players.find((p) => p.id === a).score, 5);
  assert.equal(duel.players.find((p) => p.id === b).score, 0);
  assert.equal(
    (await one("select xp from mg_users where id=$1", [a])).xp,
    beforeXP + 15,
    "duels do not mint replayable XP",
  );
  await mini(
    { action: "duel-answer", duelId: did, round: 4, choice: 0 },
    ta,
    409,
  );
  const invite = await mini({ action: "duel-create" }, ta);
  await mini({ action: "duel-cancel", duelId: invite.id }, tb, 403);
  await mini({ action: "duel-cancel", duelId: invite.id }, ta);
  await mini({ action: "duel-join", duelId: invite.id }, tb, 409);
  const expiredInvite = await mini({ action: "duel-create" }, ta);
  await q(
    "update mg_tg_duels set expires_at=now()-interval '1 second' where id=$1",
    [expiredInvite.id],
  );
  await mini({ action: "duel-join", duelId: expiredInvite.id }, tb, 410);
  await mini({ action: "duel-create" }, ta, 429);
  await mini({ action: "duel-read", duelId: "../bad" }, ta, 400);
  process.env.TELEGRAM_MINI_APP_ENABLED = "false";
  await mini({ action: "bootstrap" }, ta, 503);
  process.env.TELEGRAM_MINI_APP_ENABLED = "true";
  checks++;
  // Retired text assistant cannot execute old proposals; ordinary title search remains.
  const retired = await make("Retired", "404");
  await handle(404, "/start");
  await q("insert into mg_cinema_assistant_drafts(id,user_id,movie_id,action,payload,expires_at) values($1,$2,$3,'watch','{}',now()+interval '10 minutes')", ['f'.repeat(32), retired, film]);
  const retiredBefore = await one("select xp,(select count(*) from mg_watches where user_id=$1) watches,(select count(*) from mg_ratings where user_id=$1) ratings,(select count(*) from mg_bookmarks where user_id=$1) bookmarks,(select count(*) from mg_comments where user_id=$1) comments from mg_users where id=$1", [retired]);
  for (const text of ['/assist Дюна', '/assistant Дюна', 'cin:confirm:' + 'f'.repeat(32)]) {
    await handle(404, text, text.startsWith('cin:'));
    assert.match((await latest(404)).text, /отключён/);
  }
  const retiredWebhook = await api.webhook(req('/api/telegram/webhook', {
    update_id: seq++,
    callback_query: { id: 'retired-confirm', from: { id: 404, is_bot: false }, data: 'cin:confirm:' + 'f'.repeat(32), message: { message_id: 1, date: Math.floor(Date.now()/1000), chat: { id: 404, type: 'private' } } },
  }, { 'x-telegram-bot-api-secret-token': process.env.TELEGRAM_WEBHOOK_SECRET }));
  assert.equal(retiredWebhook.status, 200);
  assert.match((await latest(404)).text, /отключён/);
  await handle(404, 'Дюна');
  assert.match((await latest(404)).text, /Дюна/);
  await handle(404, 'Посмотрел Дюну, 9 из 10');
  assert.equal((await latest(404)).reply_markup?.inline_keyboard?.some(row => row.some(button => button.callback_data?.startsWith('cin:')) ) ?? false, false);
  assert.deepEqual(await one("select xp,(select count(*) from mg_watches where user_id=$1) watches,(select count(*) from mg_ratings where user_id=$1) ratings,(select count(*) from mg_bookmarks where user_id=$1) bookmarks,(select count(*) from mg_comments where user_id=$1) comments from mg_users where id=$1", [retired]), retiredBefore);
  assert.equal((await one('select status from mg_cinema_assistant_drafts where id=$1', ['f'.repeat(32)])).status, 'pending');
  checks++;
  console.log(
    `PASS Telegram assistant (${checks} groups): repeatable migration/schema audit/RLS, identity/consent, search/save/list/random, literal search and no XP, transactional notice/rating queues, privacy revocation, read suppression, safe links, 429 retry/403 pause, CSRF/schema, disconnect/identity changes/suspension, real webhook dedupe/flood limit, rollback-safe removal, concurrent claims/lease recovery/poison/expiry, category-specific cancellation/ambiguous identity; Mini App HMAC/scoped auth/revocation/CSRF, shared daily reward exactly once, timed daily consent, five-round friend duel with authoritative clock/membership/replay/rate/expiry. Telegram HTTP mocked; no external messages or production writes.`,
  );
} finally {
  global.fetch = originalFetch;
  for (const key of Object.keys(process.env))
    if (!(key in env)) delete process.env[key];
  Object.assign(process.env, env);
  await pg.close();
}
