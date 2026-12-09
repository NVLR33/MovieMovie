// Focused regression: five covers, no-CORS upstreams, a failed cover/retry and real PNG pixels.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { mkdir, readFile } from "node:fs/promises";
import { Client } from "pg";
import sharp from "sharp";
import {
  browserAudit,
  waitForAppReady,
} from "../support/browser-audit-support.mjs";
const deps = createRequire(
  process.env.UI_TEST_DEPS
    ? resolve(process.env.UI_TEST_DEPS, "package.json")
    : import.meta.url,
);
const { chromium: pw } = deps("playwright-core"),
  chromium = deps("@sparticuz/chromium").default;
const base = process.env.AUDIT_BASE_URL || "http://127.0.0.1:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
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
let user, audit;
const ids = [],
  colors = ["#e53935", "#43a047", "#1e88e5", "#d81b60", "#fb8c00"];
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    acceptDownloads: true,
  });
  const guest = await browser.newContext();
  await context.addInitScript(() => {
    localStorage.setItem("mg_season_mode", "off");
    localStorage.setItem("mg_ambient_canvas", "false");
  });
  const stamp = Date.now(),
    year = new Date().getUTCFullYear();
  const registration = await context.request.post(base + "/api/auth", {
    data: {
      action: "register",
      email: `poster-${stamp}@example.test`,
      username: `Poster${stamp}`,
      password: "isolated-poster-regression-password",
    },
  });
  assert.equal(registration.status(), 200);
  user = (await registration.json()).user;
  for (let i = 0; i < 5; i++) {
    const id = (
      await db.query(
        "insert into mg_movies(title,description,category,genre,year,duration,poster) values($1,'Poster regression','Фильм','Фантастические приключения и путешествия',$2,120,$3) returning id",
        [
          `Проверка постера ${i + 1}`,
          year,
          `https://covers.example.test/${i}.png`,
        ],
      )
    ).rows[0].id;
    ids.push(id);
    await db.query(
      "insert into mg_watches(user_id,movie_id,watched_at) values($1,$2,$3)",
      [user.id, id, `${year}-06-01T12:00:00Z`],
    );
  }
  assert.equal(
    (
      await guest.request.get(base + `/api/wrapped/poster?id=${ids[0]}`)
    ).status(),
    401,
  );
  assert.equal(
    (
      await context.request.get(base + "/api/wrapped/poster?id=invalid")
    ).status(),
    400,
  );
  assert.equal(
    (
      await context.request.get(base + "/api/wrapped/poster?id=2147483647")
    ).status(),
    404,
  );
  await db.query(
    "update mg_movies set poster='https://127.0.0.1/private' where id=$1",
    [ids[0]],
  );
  assert.equal(
    (
      await context.request.get(base + `/api/wrapped/poster?id=${ids[0]}`)
    ).status(),
    502,
  );
  await db.query("update mg_movies set poster=$1 where id=$2", [
    "https://covers.example.test/0.png",
    ids[0],
  ]);
  const images = await Promise.all(
    colors.map((background) =>
      sharp({ create: { width: 200, height: 300, channels: 3, background } })
        .png()
        .toBuffer(),
    ),
  );
  const page = await context.newPage();
  audit = await browserAudit(page, "wrapped-poster-regression");
  const errors = [],
    posts = [];
  let direct = 0,
    failLast = true;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  await page.route("https://covers.example.test/**", (route) => {
    direct++;
    return route.abort();
  });
  // Upstream image servers deliberately offer no CORS. The browser reads the same-origin raster endpoint.
  await page.route("**/api/wrapped/poster?id=*", async (route) => {
    const index = ids.indexOf(
      Number(new URL(route.request().url()).searchParams.get("id")),
    );
    assert(index >= 0);
    await route.fulfill(
      failLast && index === 4
        ? { status: 502, body: "" }
        : { status: 200, contentType: "image/png", body: images[index] },
    );
  });
  await page.goto(base + "/wrapped");
  await page.bringToFront();
  await waitForAppReady(page);
  const hub = page.locator(".cinema-year"),
    story = page.locator("dialog.ww-cinema-story"),
    share = page.locator("dialog.cinema-year-share");
  await hub
    .locator(".year-filmstrip .cinema-poster-image")
    .first()
    .scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".year-filmstrip img")].length === 4 &&
      [...document.querySelectorAll(".year-filmstrip img")].every(
        (e) => e.complete && e.naturalWidth > 0,
      ) &&
      document.querySelectorAll(".year-filmstrip .cinema-poster-fallback")
        .length === 1,
  );
  assert.match(
    await hub
      .locator(".year-filmstrip .material-cover:has(.cinema-poster-fallback)")
      .innerText(),
    /Проверка постера 5/,
  );
  await hub.locator(".year-chapter").nth(8).click();
  await story.locator(".wr2-card-image").waitFor();
  await story.getByText(/Не загрузились постеры:/).waitFor();
  for (const [width, height] of [
    [320, 650],
    [390, 866],
    [760, 740],
    [806, 866],
    [1000, 740],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const geometry = await story.evaluate((root) => {
      const card = root.querySelector(".wr2-card").getBoundingClientRect();
      const actions = root
        .querySelector(".wr2-direct-actions")
        .getBoundingClientRect();
      const img = root.querySelector(".wr2-card-image");
      return {
        contained:
          card.top >= 75 &&
          card.bottom <= innerHeight &&
          card.left >= 0 &&
          card.right <= innerWidth,
        separate: actions.top >= card.bottom,
        noOverflow: root.scrollWidth <= root.clientWidth + 1,
        portrait: img.naturalWidth === 1080 && img.naturalHeight === 1920,
      };
    });
    assert(geometry.contained, `${width}: whole portrait fits viewport`);
    assert(geometry.separate, `${width}: actions below portrait`);
    assert(geometry.noOverflow, `${width}: no horizontal overflow`);
    assert(geometry.portrait);
    if (
      process.env.YEAR_SCREENSHOTS === "1" &&
      [390, 806, 1440].includes(width)
    ) {
      await mkdir("/tmp/mm-year-screenshots", { recursive: true });
      await page.screenshot({
        path: `/tmp/mm-year-screenshots/five-posters-final-${width}.png`,
        animations: "disabled",
      });
    }
  }
  // A failed reattempt remains explicit, and does not poison later successful studio retries.
  const beforeRetry = await story
    .locator(".wr2-card-image")
    .getAttribute("src");
  await story.getByRole("button", { name: "Повторить", exact: true }).click();
  await page.waitForFunction(
    (previous) =>
      document.querySelector(".wr2-card-image")?.getAttribute("src") !==
        previous && !!document.querySelector(".wr2-card-image"),
    beforeRetry,
  );
  await story.getByText(/Не загрузились постеры:/).waitFor();
  await page.keyboard.press("Escape");
  await story.waitFor({ state: "detached" });
  failLast = true;
  await hub
    .getByRole("button", { name: "Создать карточку", exact: true })
    .click();
  await share.getByText(/Не удалось загрузить постеры:/).waitFor();
  assert.match(
    await share.locator(".wshare-message").innerText(),
    /Проверка постера 5/,
  );
  failLast = false;
  await share
    .getByRole("button", { name: "Повторить загрузку постеров", exact: true })
    .click();
  await share.locator(".wshare-preview img").waitFor();
  assert.equal(
    await share.getByText(/Не удалось загрузить постеры:/).count(),
    0,
  );
  for (const [label, format, height] of [
    ["История", "story", 1920],
    ["Пост", "post", 1350],
    ["Квадрат", "square", 1080],
  ]) {
    const choice = share.getByRole("button", { name: label, exact: true });
    const previous = await share
      .locator(".wshare-preview img")
      .getAttribute("src");
    if ((await choice.getAttribute("aria-pressed")) !== "true") {
      await choice.click();
      await page.waitForFunction((previous) => {
        const img = document.querySelector(".wshare-preview img");
        return (
          img?.getAttribute("src") !== previous &&
          img?.complete &&
          img?.naturalWidth > 0 &&
          !document.querySelector(".wshare-primary").disabled
        );
      }, previous);
    }
    const download = page.waitForEvent("download");
    await share
      .getByRole("button", { name: "Скачать PNG", exact: true })
      .click();
    const file = await download;
    const png = await readFile(await file.path());
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), height);
    const raw = await sharp(png).removeAlpha().raw().toBuffer();
    const scale = height / 1920,
      left = (1080 - 1080 * scale) / 2;
    for (let i = 0; i < 5; i++)
      for (const sourceY of [495, 745]) {
        const x = Math.floor(left + (90 + i * 183 + 80) * scale),
          y = Math.floor(sourceY * scale),
          offset = (y * 1080 + x) * 3;
        const wanted = colors[i]
          .slice(1)
          .match(/../g)
          .map((n) => parseInt(n, 16));
        assert.deepEqual(
          [...raw.subarray(offset, offset + 3)],
          wanted,
          `${format}: actual cover ${i + 1} survives unoccluded at top and bottom`,
        );
      }
    if (process.env.YEAR_SCREENSHOTS === "1")
      await sharp(png).toFile(
        `/tmp/mm-year-screenshots/five-posters-${format}.png`,
      );
  }
  assert.equal(direct, 0, "No CORS-dependent cross-origin image reads");
  assert.deepEqual(posts, []);
  assert.deepEqual(errors, []);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from mg_watches where user_id=$1",
        [user.id],
      )
    ).rows[0].n,
    5,
  );
  await audit.finish();
  audit = undefined;
  await context.close();
  await guest.close();
  console.log(
    "PASS five-poster yearbook: portrait/action containment at six sizes, same-origin images, visible failure and retry, all five actual cover pixels in story/post/square PNGs, private endpoint and SSRF rejection, no activity mutations.",
  );
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  await browser.close();
  if (user) {
    for (const table of [
      "mg_watches",
      "mg_ratings",
      "mg_hidden_achievement_awards",
      "mg_hidden_achievement_events",
    ])
      await db.query(`delete from ${table} where user_id=$1`, [user.id]);
    await db.query(
      "delete from mg_notifications where user_id=$1 or actor_id=$1",
      [user.id],
    );
    await db.query("delete from mg_movies where id=any($1::int[])", [ids]);
    await db.query("delete from mg_users where id=$1", [user.id]);
  }
  await db.end();
}
