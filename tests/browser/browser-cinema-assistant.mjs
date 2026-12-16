// Actual production UI and APIs; marker-guarded local fixture only, no external services.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { Client } from "pg";
import {
  browserAudit,
  waitForAppReady,
} from "../support/browser-audit-support.mjs";
const deps = createRequire(
    process.env.UI_TEST_DEPS
      ? resolve(process.env.UI_TEST_DEPS, "package.json")
      : import.meta.url,
  ),
  { chromium: pw } = deps("playwright-core"),
  chromium = deps("@sparticuz/chromium").default;
const base = process.env.AUDIT_BASE_URL || "http://127.0.0.1:3120";
assert(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
assert.equal(
  new URL(process.env.AUDIT_DATABASE_URL).searchParams.get("host"),
  "/tmp/mm-audit-pg",
);
const db = new Client({ connectionString: process.env.AUDIT_DATABASE_URL });
await db.connect();
assert.equal(
  (await db.query("select value from mm_audit_fixture where key='isolated'"))
    .rows[0]?.value,
  "yes",
);
const browser = await pw.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter(
    (a) => !["--single-process", "--disable-web-security"].includes(a),
  ),
  headless: true,
});
const contexts = [],
  users = [],
  movies = [];
let audit;
const q = async (s, p = []) => (await db.query(s, p)).rows;
try {
  const make = async (prefix) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: "reduce",
    });
    contexts.push(context);
    await context.addInitScript(() => {
      localStorage.setItem("mg_season_mode", "off");
      localStorage.setItem("mg_ambient_canvas", "false");
      localStorage.setItem(
        "mg_backup_reminder_until",
        String(Date.now() + 86400000),
      );
    });
    const stamp = Date.now(),
      r = await context.request.post(base + "/api/auth", {
        data: {
          action: "register",
          email: `cinema-${prefix}-${stamp}@example.test`,
          username: `Cinema${prefix}${stamp}`,
          password: "isolated-cinema-password",
        },
      });
    assert.equal(r.status(), 200);
    const user = (await r.json()).user;
    users.push(user.id);
    return { context, user };
  };
  const owner = await make("Owner"),
    other = await make("Other"),
    page = await owner.context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  audit = await browserAudit(page, "cinema-assistant");
  const title = `Помощник ${Date.now()}`;
  const film = (
    await q(
      "INSERT INTO mg_movies(title,description,category,genre,year,duration,poster)VALUES($1,'Космический корабль исследует орбиту планеты. Isolated helper fixture','Фильм','Фантастика, Драма',2024,110,'/brand/moviemovie-logo.png')RETURNING id",
      [title],
    )
  )[0];
  movies.push(film.id);
  await q("INSERT INTO mg_bookmarks(user_id,movie_id)VALUES($1,$2)", [
    owner.user.id,
    film.id,
  ]);
  const navigation = await page.goto(base + "/assistant");
  assert.equal(navigation.status(), 200);
  await waitForAppReady(page);
  const card = page.getByRole("region", { name: "Кинопомощник moviemovie" }),
    input = card.getByLabel("Твой запрос", { exact: true });
  const ask = async (text) => {
    await input.fill(text);
    const reply = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/cinema-assistant") &&
        r.request().method() === "POST",
    );
    await card.getByRole("button", { name: "Помочь", exact: true }).click();
    assert.equal((await reply).status(), 200);
    await card.locator(".ca-results article").first().waitFor();
  };
  await ask("фильмы о космосе");
  await card.getByRole("button", { name: title, exact: true }).waitFor();
  await card
    .getByText(/Тема «космосе»/)
    .first()
    .waitFor();
  await ask("Подбери три фильма из моего «Буду смотреть»");
  assert.equal(await card.locator(".ca-results article").count(), 1);
  await card.getByRole("button", { name: title, exact: true }).waitFor();
  const review = "Спецэффекты отличные, но затянули. <b>Это не HTML</b>";
  const xpBefore = (
    await q("SELECT xp FROM mg_users WHERE id=$1", [owner.user.id])
  )[0].xp;
  await ask(`Посмотрел ${title}, 9/10, ${review}`);
  assert.equal(
    (
      await q("SELECT count(*)::int n FROM mg_ratings WHERE user_id=$1", [
        owner.user.id,
      ])
    )[0].n,
    0,
  );
  assert.equal(
    (await q("SELECT xp FROM mg_users WHERE id=$1", [owner.user.id]))[0].xp,
    xpBefore,
  );
  assert.equal(
    await card.locator("blockquote b").count(),
    0,
    "Review remains escaped text",
  );
  await card.getByText(review, { exact: true }).waitFor();
  const confirm = async (name) => {
    await card.getByRole("button", { name, exact: true }).click();
    await card
      .getByText("Действие сохранено. Остальные черновики не выполнялись.", {
        exact: true,
      })
      .waitFor();
    await card
      .getByRole("button", { name: "Помочь", exact: true })
      .waitFor({ state: "visible" });
    await page.waitForFunction(
      () =>
        document
          .querySelector(".cinema-assistant")
          ?.getAttribute("aria-busy") === "false",
    );
  };
  await confirm("Сохранить 9/10");
  assert.equal(
    (
      await q("SELECT value FROM mg_ratings WHERE user_id=$1 AND movie_id=$2", [
        owner.user.id,
        film.id,
      ])
    )[0].value,
    9,
  );
  assert.equal(
    (
      await q("SELECT count(*)::int n FROM mg_comments WHERE user_id=$1", [
        owner.user.id,
      ])
    )[0].n,
    0,
    "Rating does not auto-publish",
  );
  await confirm("Опубликовать отзыв (со спойлер-защитой)");
  assert.deepEqual(
    await q("SELECT body,spoiler FROM mg_comments WHERE user_id=$1", [
      owner.user.id,
    ]),
    [{ body: review, spoiler: true }],
  );
  await confirm("Подтвердить просмотр сейчас");
  assert.equal(
    (
      await q(
        "SELECT count(*)::int n FROM mg_watches WHERE user_id=$1 AND movie_id=$2",
        [owner.user.id, film.id],
      )
    )[0].n,
    1,
  );
  const snapshot = await (
    await owner.context.request.get(base + "/api/data")
  ).json();
  assert(snapshot.watches.some((w) => w.movieId === film.id));
  assert(snapshot.ratings.some((r) => r.movieId === film.id && r.value === 9));
  await ask(`Посмотрел вчера ${title}, 8 из 10, Вчерашний отзыв`);
  assert.equal(
    await card
      .getByRole("button", { name: "Подтвердить просмотр сейчас", exact: true })
      .count(),
    0,
  );
  await card.getByText(/Прошедшую или указанную дату/).waitFor();
  const draft = await (
    await owner.context.request.post(base + "/api/cinema-assistant", {
      data: { action: "query", text: `Отложи ${title}` },
    })
  ).json();
  assert.equal(
    (
      await other.context.request.post(base + "/api/cinema-assistant", {
        data: { action: "confirm", id: draft.matches[0].actions[0].id },
      })
    ).status(),
    409,
  );
  for (const theme of ["dark", "light", "pink", "purple", "yellow"])
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      assert(
        await card.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.left >= 0 &&
            r.right <= innerWidth + 1 &&
            el.scrollWidth <= el.clientWidth + 1 &&
            document.documentElement.scrollWidth <= innerWidth + 1
          );
        }),
        `${theme}/${width} no overflow`,
      );
      assert(
        await card.locator(".ca-actions button").evaluateAll((buttons) =>
          buttons.every((b) => {
            const r = b.getBoundingClientRect(),
              parent = b.closest(".ca-results article").getBoundingClientRect();
            return (
              r.width > 40 &&
              r.height >= 30 &&
              r.left >= parent.left &&
              r.right <= parent.right &&
              r.bottom <= parent.bottom &&
              getComputedStyle(b).visibility === "visible"
            );
          }),
        ),
        `${theme}/${width} actionable controls stay inside the result`,
      );
    }
  await page.setViewportSize({ width: 390, height: 1000 });
  await card.locator(".ca-actions button").last().scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "/tmp/mm-cinema-assistant-mobile.png",
    fullPage: true,
  });
  const guest = await browser.newContext();
  contexts.push(guest);
  const gp = await guest.newPage();
  await gp.goto(base + "/assistant");
  await waitForAppReady(gp);
  const gc = gp.getByRole("region", { name: "Кинопомощник moviemovie" });
  await gc.getByLabel("Твой запрос", { exact: true }).fill(title);
  await gc.getByRole("button", { name: "Помочь", exact: true }).click();
  await gc.locator(".ca-results article").first().waitFor();
  assert.equal(await gc.locator(".ca-actions button").count(), 0);
  assert.equal(
    (
      await guest.request.post(base + "/api/cinema-assistant", {
        data: { action: "confirm", id: draft.matches[0].actions[0].id },
      })
    ).status(),
    401,
  );
  assert.deepEqual(errors, []);
  await audit.finish();
  console.log(
    "PASS cinema assistant browser: real production route/private API, own watchlist, query has no passive writes/XP, separate confirmed rating/review/watch with shared site sync, escaped spoiler-protected preview, historical-date warning, foreign-owner/guest gates, 5 themes ×4 widths. No model or provider network.",
  );
} catch (e) {
  await audit?.finish(e);
  throw e;
} finally {
  for (const c of contexts) await c.close();
  await browser.close();
  if (users.length) {
    for (const table of [
      "mg_comments",
      "mg_watches",
      "mg_ratings",
      "mg_bookmarks",
    ])
      await q(`DELETE FROM ${table} WHERE user_id=any($1::int[])`, [users]);
    await q("DELETE FROM mg_users WHERE id=any($1::int[])", [users]);
  }
  if (movies.length)
    await q("DELETE FROM mg_movies WHERE id=any($1::int[])", [movies]);
  await db.end();
}
