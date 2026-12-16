// Real migrated SQL, shared site mutations and API/webhook boundaries. No model or provider traffic.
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
  const q = async (s, p = []) => (await pg.query(s, p)).rows;
  await pg.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
  await pg.exec(
    fs.readFileSync(
      "tests/integration/fixtures/pre-economy-schema.sql",
      "utf8",
    ),
  );
  const upgrade = fs.readFileSync("scripts/supabase/01-upgrade.sql", "utf8");
  await pg.exec(upgrade);
  await pg.exec(upgrade);
  assert.deepEqual(
    (
      await q(fs.readFileSync("scripts/supabase/03-schema-audit.sql", "utf8"))
    ).filter((r) => r.result !== "OK"),
    [],
  );
  Object.assign(process.env, {
    SESSION_SECRET: "isolated-cinema-assistant-test-secret-00001",
    TELEGRAM_BOT_TOKEN: "isolated-no-network",
    NEXT_PUBLIC_TELEGRAM_BOT_NAME: "isolated_bot",
    TELEGRAM_WEBHOOK_SECRET: "w".repeat(40),
    TELEGRAM_DISPATCH_SECRET: "d".repeat(40),
    SITE_URL: "https://moviemovie.test",
  });
  global.fetch = async () => {
    throw Error("No external requests in cinema assistant integration");
  };
  global.__cinemaDb = drizzle(pg);
  global.__cinemaUser = null;
  const compiled = await build({
    stdin: {
      contents:
        "export * from './src/lib/cinema-assistant-server';export {POST as api} from './src/app/api/cinema-assistant/route';export {POST as webhook} from './src/app/api/telegram/webhook/route';export {handleAssistantUpdate} from './src/lib/telegram-assistant-server';",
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
                ? "export const db=globalThis.__cinemaDb;"
                : a.path === "auth"
                  ? "export const getUser=async()=>globalThis.__cinemaUser;export const publicUser=u=>u;"
                  : "export {NextResponse} from 'next/server.js';export const after=()=>{};",
          }));
        },
      },
    ],
  });
  const file = resolve("tests/integration/cinema-assistant-fixture.cjs"),
    mod = new Module(file);
  mod.paths = Module._nodeModulePaths(dirname(file));
  mod._compile(compiled.outputFiles[0].text, file);
  const api = mod.exports,
    db = global.__cinemaDb;
  await q(
    "INSERT INTO mg_users(id,email,username,telegram_id)VALUES(101,'one@cinema.test','One','800101'),(102,'two@cinema.test','Two','800102')",
  );
  await q(
    "INSERT INTO mg_telegram_connections(user_id,telegram_id)VALUES(101,'800101'),(102,'800102')",
  );
  for (const [id, title, genre, duration] of [
    [1, "Дюна", "Фантастика", 155],
    [2, "Дюна: Часть вторая", "Фантастика", 166],
    [3, "Прибытие", "Фантастика, Драма", 116],
    [4, "Комедия", "Комедия", 90],
  ])
    await q(
      "INSERT INTO mg_movies(id,title,description,category,genre,year,duration,poster)VALUES($1,$2,'Fixture','Фильм',$3,2024,$4,'/brand/moviemovie-logo.png')",
      [id, title, genre, duration],
    );
  const ask = (user, text) =>
    db.transaction((tx) => api.askCinemaAssistant(tx, user, text));
  const call = (body, headers = {}) =>
    api.api(
      new Request("https://moviemovie.test/api/cinema-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
    );
  // Regression for the user's screenshot: unrelated title, theme only in SQL description.
  await q(
    "UPDATE mg_movies SET description='Космический корабль отправляется на орбиту далёкой планеты.' WHERE id=3",
  );
  const thematic = await ask(null, "фильмы о космосе");
  assert.deepEqual(
    thematic.matches.map((m) => m.film.id),
    [3],
  );
  assert.match(thematic.matches[0].reasons.join(" "), /названии или описании/);
  assert.equal(thematic.actionsAvailable, false);
  assert.equal(thematic.matches[0].actions.length, 0);
  const noTheme = await ask(null, "Фильмы про драконов");
  assert.deepEqual(noTheme.matches, []);
  let response = await call({ action: "query", text: "Найди Прибытие" });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  const guest = await response.json();
  assert.equal(guest.actionsAvailable, false);
  assert.equal(guest.matches[0].film.id, 3);
  assert.equal(guest.matches[0].actions.length, 0);
  assert.equal(
    (await call({ action: "confirm", id: "a".repeat(32) })).status,
    401,
  );
  assert.equal(
    (
      await call(
        { action: "query", text: "Прибытие" },
        { origin: "https://evil.test" },
      )
    ).status,
    403,
  );
  global.__cinemaUser = { id: 101, isSuspended: false };
  const before = await q("SELECT xp FROM mg_users WHERE id=101");
  const draft = await ask(
    101,
    "Посмотрел Дюну вторую, 9/10, спецэффекты топ, но затянули",
  );
  assert.equal(draft.matches[0].film.id, 2);
  const actions = draft.matches[0].actions;
  assert.deepEqual(
    actions.map((a) => a.action),
    ["rate", "watch", "comment"],
  );
  assert.equal((await q("SELECT count(*)::int n FROM mg_ratings"))[0].n, 0);
  assert.equal((await q("SELECT count(*)::int n FROM mg_comments"))[0].n, 0);
  assert.equal((await q("SELECT count(*)::int n FROM mg_watches"))[0].n, 0);
  assert.deepEqual(
    await q("SELECT xp FROM mg_users WHERE id=101"),
    before,
    "Parsing has no XP side effects",
  );
  const rate = actions.find((a) => a.action === "rate"),
    watch = actions.find((a) => a.action === "watch"),
    comment = actions.find((a) => a.action === "comment");
  await assert.rejects(() => api.confirmCinemaAssistant(102, rate.id));
  response = await call({
    action: "confirm",
    id: rate.id,
    movieId: 4,
    userId: 102,
    value: 1,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(
    await q("SELECT user_id,movie_id,value FROM mg_ratings"),
    [{ user_id: 101, movie_id: 2, value: 9 }],
    "Client fields cannot replace the server-owned proposal",
  );
  assert.equal((await call({ action: "confirm", id: rate.id })).status, 409);
  const confirmations = await Promise.allSettled([
    api.confirmCinemaAssistant(101, comment.id),
    api.confirmCinemaAssistant(101, comment.id),
  ]);
  assert.equal(confirmations.filter((r) => r.status === "fulfilled").length, 1);
  assert.deepEqual(
    await q("SELECT user_id,movie_id,body,spoiler FROM mg_comments"),
    [
      {
        user_id: 101,
        movie_id: 2,
        body: "спецэффекты топ, но затянули",
        spoiler: true,
      },
    ],
  );
  const stored = (
    await q(
      "SELECT status,payload FROM mg_cinema_assistant_drafts WHERE id=$1",
      [comment.id],
    )
  )[0];
  assert.equal(stored.status, "done");
  assert.equal(stored.payload, null, "Consumed private text removed");
  await api.confirmCinemaAssistant(101, watch.id);
  assert.equal(
    (
      await q(
        "SELECT count(*)::int n FROM mg_watches WHERE user_id=101 AND movie_id=2",
      )
    )[0].n,
    1,
  );
  const xpAfter = (await q("SELECT xp FROM mg_users WHERE id=101"))[0].xp;
  await assert.rejects(() => api.confirmCinemaAssistant(101, watch.id));
  assert.equal(
    (await q("SELECT xp FROM mg_users WHERE id=101"))[0].xp,
    xpAfter,
  );
  const yesterday = await ask(
    101,
    "Посмотрел вчера Прибытие, 8.5 из 10, Хорошо!",
  );
  assert(!yesterday.matches[0].actions.some((a) => a.action === "watch"));
  assert(yesterday.warnings.some((w) => w.includes("дату")));
  await q("INSERT INTO mg_bookmarks(user_id,movie_id)VALUES(101,3),(102,4)");
  assert.deepEqual(
    (await ask(101, "Подбери из моего списка")).matches.map((m) => m.film.id),
    [3],
  );
  assert.deepEqual(
    (await ask(102, "Подбери из моего списка")).matches.map((m) => m.film.id),
    [4],
  );
  assert.deepEqual((await ask(null, "Подбери из моего списка")).matches, []);
  const saved = await ask(101, "Отложи Прибытие");
  await api.confirmCinemaAssistant(101, saved.matches[0].actions[0].id);
  assert.equal(
    (
      await q(
        "SELECT count(*)::int n FROM mg_bookmarks WHERE user_id=101 AND movie_id=3",
      )
    )[0].n,
    1,
    "Set semantics, not toggle",
  );
  const expiry = await ask(101, "Отложи Прибытие"),
    expiredId = expiry.matches[0].actions[0].id;
  await q(
    "UPDATE mg_cinema_assistant_drafts SET expires_at=timezone('UTC',now())-interval '1 minute' WHERE id=$1",
    [expiredId],
  );
  await assert.rejects(() => api.confirmCinemaAssistant(101, expiredId));
  const suspended = await ask(101, "Отложи Комедия"),
    suspendedId = suspended.matches[0].actions[0].id;
  await q("UPDATE mg_users SET is_suspended=true WHERE id=101");
  await assert.rejects(() => api.confirmCinemaAssistant(101, suspendedId));
  await q("UPDATE mg_users SET is_suspended=false WHERE id=101");
  const deleted = await ask(101, "Отложи Комедия");
  await q("DELETE FROM mg_bookmarks WHERE movie_id=4");
  await q("DELETE FROM mg_movies WHERE id=4");
  await assert.rejects(() =>
    api.confirmCinemaAssistant(101, deleted.matches[0].actions[0].id),
  );
  // Telegram uses the same parser/proposals; confirmation runs through the genuine webhook.
  await api.handleAssistantUpdate({
    id: 901,
    telegramId: "800101",
    text: "/assist Посмотрел Прибытие, 7 из 10, <script>не выполнять</script>",
  });
  const queued = (
    await q(
      "SELECT payload FROM mg_telegram_outbox WHERE chat_id='800101' AND category='command' ORDER BY id DESC LIMIT 1",
    )
  )[0].payload;
  const callback = queued.reply_markup.inline_keyboard
    .flat()
    .find((b) => b.callback_data?.startsWith("cin:confirm:"));
  assert(callback);
  assert(callback.callback_data.length <= 64);
  const raw = {
    update_id: 902,
    callback_query: {
      id: "confirm-902",
      data: callback.callback_data,
      from: { id: 800101 },
      message: {
        date: Math.floor(Date.now() / 1000),
        chat: { id: 800101, type: "private" },
      },
    },
  };
  const webhook = () =>
    api.webhook(
      new Request("https://moviemovie.test/api/telegram/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-telegram-bot-api-secret-token":
            process.env.TELEGRAM_WEBHOOK_SECRET,
        },
        body: JSON.stringify(raw),
      }),
    );
  assert.equal((await webhook()).status, 200);
  assert.equal((await webhook()).status, 200);
  assert.equal(
    (
      await q("SELECT value FROM mg_ratings WHERE user_id=101 AND movie_id=3")
    )[0].value,
    7,
  );
  assert.equal(
    (
      await q(
        "SELECT count(*)::int n FROM mg_telegram_outbox WHERE dedupe_key='cinema-confirm:902'",
      )
    )[0].n,
    1,
  );
  // A stolen button from a different private identity cannot mutate the owner.
  const own = await ask(101, "Отложи Прибытие");
  const denial = await api.confirmCinemaAssistantTelegram(
    "800102",
    own.matches[0].actions[0].id,
  );
  assert(denial.text.includes("истёк"));
  // A lost response / process interruption cannot replay a claimed public write.
  await q(
    "UPDATE mg_cinema_assistant_drafts SET status='processing',payload=null WHERE id=$1",
    [own.matches[0].actions[0].id],
  );
  await assert.rejects(() =>
    api.confirmCinemaAssistant(101, own.matches[0].actions[0].id),
  );
  // Budget reservations are serialized with concurrent asks, not a check-then-insert race.
  await q("DELETE FROM mg_cinema_assistant_drafts WHERE user_id=102");
  await q(
    "INSERT INTO mg_cinema_assistant_drafts(id,user_id,movie_id,action,payload,expires_at) SELECT lpad(i::text,32,'c'),102,1,'bookmark','{}'::jsonb,timezone('UTC',now())+interval '10 minutes' FROM generate_series(1,149)i",
  );
  const budget = await Promise.allSettled([
    ask(102, "Отложи Прибытие"),
    ask(102, "Отложи Прибытие"),
  ]);
  assert.equal(budget.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    (
      await q(
        "SELECT count(*)::int n FROM mg_cinema_assistant_drafts WHERE user_id=102",
      )
    )[0].n,
    150,
  );
  for (let i = 0; i < 20; i++) api.assistantRateLimit("integration-rate");
  assert.throws(
    () => api.assistantRateLimit("integration-rate"),
    (e) => e.status === 429,
  );
  await q("ALTER TABLE mg_cinema_assistant_drafts RENAME TO assistant_missing");
  const fallback = await ask(101, "Найди Прибытие");
  assert.equal(fallback.actionsAvailable, false);
  const fallbackTopic = await ask(null, "фильмы о космосе");
  assert.deepEqual(
    fallbackTopic.matches.map((m) => m.film.id),
    [3],
  );
  assert.equal(fallbackTopic.actionsAvailable, false);

  assert.equal(fallback.matches[0].film.id, 3);
  await q("ALTER TABLE assistant_missing RENAME TO mg_cinema_assistant_drafts");
  await pg.exec(upgrade);
  await pg.exec("SET ROLE anon");
  await assert.rejects(() => q("SELECT * FROM mg_cinema_assistant_drafts"));
  await pg.exec("RESET ROLE");
  console.log(
    "PASS cinema assistant: repeatable schema/RLS, guest/CSRF/private boundaries, real catalogue and own-library matching, no writes on query, exact confirmed rate/watch/review through shared site actions, XP once/concurrent claim/replay, server-bound fields, expiry/suspension/deletion, spoiler-safe verbatim review, historical-date refusal, genuine bot query/webhook confirmation/dedupe/owner isolation, missing-schema search fallback. No provider requests or production writes.",
  );
} finally {
  global.fetch = oldFetch;
  process.env = env;
  delete global.__cinemaDb;
  delete global.__cinemaUser;
  await pg.close();
}
