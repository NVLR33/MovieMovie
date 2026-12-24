// Real production UI/API and marker-guarded disposable SQL; never loads a video provider.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { Client } from "pg";
import { waitForAppReady } from "../support/browser-audit-support.mjs";
import { chooseTheme } from "../integration/settings-controls.mjs";
const deps = createRequire(
  process.env.UI_TEST_DEPS
    ? resolve(process.env.UI_TEST_DEPS, "package.json")
    : import.meta.url,
);
const { chromium: pw } = deps("playwright-core"),
  chromium = deps("@sparticuz/chromium").default;
const base = process.env.AUDIT_BASE_URL || "http://127.0.0.1:3130";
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
let userId;
const movieIds = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    reducedMotion: "reduce",
  });
  await context.addInitScript(() => {
    localStorage.setItem("mg_season_mode", "off");
    localStorage.setItem("mg_ambient_canvas", "false");
    localStorage.setItem(
      "mg_backup_reminder_until",
      String(Date.now() + 86400000),
    );
  });
  const stamp = Date.now(),
    registration = await context.request.post(base + "/api/auth", {
      data: {
        action: "register",
        email: `collection-${stamp}@example.test`,
        username: `Collector${stamp}`,
        password: "isolated-collection-test",
      },
    });
  assert.equal(registration.status(), 200);
  userId = (await registration.json()).user.id;
  const page = await context.newPage(),
    errors = [],
    writes = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().endsWith("/api/collectibles") && r.method() === "POST")
      writes.push(r.postDataJSON());
  });
  const gallery = page.getByRole("region", {
    name: "Коллекция киноартефактов",
    exact: true,
  });
  const load = async () => {
    await page.goto(base + "/profile");
    await waitForAppReady(page);
    await page.getByRole("button", { name: "Коллекция", exact: true }).click();
    await gallery.locator(".cc-grid").waitFor();
  };
  await load();
  assert.equal(await gallery.locator(".cc-item").count(), 10);
  assert.equal(writes.length, 0, "browsing never grants rewards");
  assert.equal(await gallery.locator(".cc-locked").count(), 10);
  assert.equal(await gallery.locator(".cc-3d-badge").count(), 10);
  for (const spec of [
    { name: "Место в первом ряду", key: "front-row" },
    { name: "Хранитель историй", key: "projector" },
    { name: "Неоновый след", key: "neon-coupe" },
    { name: "За горизонтом", key: "orbital-relic" },
  ]) {
    await gallery
      .locator(".cc-item")
      .filter({
        has: page.getByRole("heading", { name: spec.name, exact: true }),
      })
      .getByRole("button", { name: "Смотреть в 3D", exact: true })
      .click();
    const lockedFigure = page.getByRole("dialog", {
      name: spec.name,
      exact: true,
    });
    await lockedFigure.locator(`canvas[data-figure="${spec.key}"]`).waitFor();
    await page.waitForFunction(
      () => Number(document.querySelector("canvas")?.dataset.triangles) > 1000,
    );
    await page.keyboard.press("Escape");
    await lockedFigure.waitFor({ state: "detached" });
    assert.equal(writes.length, 0, "locked 3D preview never claims or equips");
    assert.equal(await page.locator("canvas").count(), 0);
  }

  await gallery
    .getByRole("button", { name: "Забрать доступные", exact: true })
    .click();
  await gallery
    .getByRole("status")
    .getByText("Все доступные награды уже в коллекции.", { exact: true })
    .waitFor();
  assert.equal(
    (await (await context.request.get(base + "/api/collectibles")).json())
      .awards.length,
    0,
  );
  for (let i = 0; i < 20; i++) {
    const category = [
      "Фильм",
      "Сериал",
      "Мультфильм",
      "Аниме-сериал",
      "Аниме-фильм",
    ][i % 5];
    const movie = (
      await db.query(
        "insert into mg_movies(title,description,category,genre,year,duration,poster) values($1,'Collection test',$2,'Фантастика, Триллер',2026,100,'/brand/moviemovie-logo.png') returning id",
        [`Collectible fixture ${stamp}-${i}`, category],
      )
    ).rows[0].id;
    movieIds.push(movie);
    await db.query("insert into mg_watches(user_id,movie_id) values($1,$2)", [
      userId,
      movie,
    ]);
  }
  await load();
  await gallery
    .getByRole("button", { name: "Забрать доступные", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  for (let i = 0; i < 5; i++) {
    await dialog
      .getByRole("button", { name: "История предмета", exact: true })
      .click();
    await dialog.locator(".cc-card-back").waitFor();
    await dialog
      .getByRole("button", { name: "Лицевая сторона", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Закрыть предмет", exact: true })
      .click();
  }
  await dialog.waitFor({ state: "detached" });
  assert.equal(await gallery.locator(".cc-locked").count(), 5);
  assert.equal(
    await gallery.locator('.cc-face[data-art-style="low-poly"]').count(),
    10,
  );
  await gallery.locator(".cc-grid").scrollIntoViewIfNeeded();
  for (const image of await gallery.locator(".cc-face > img").all())
    await image.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".cc-grid .cc-face > img")].length === 10 &&
      [...document.querySelectorAll(".cc-grid .cc-face > img")].every(
        (img) =>
          img.complete &&
          img.naturalWidth === 800 &&
          img.naturalHeight === 1200 &&
          img.getAttribute("src")?.endsWith("-card-low-poly.webp"),
      ),
  );

  const names = [
    "Место в первом ряду",
    "Неоновый след",
    "За горизонтом",
    "Хранитель историй",
  ];
  const item = (name) =>
    gallery
      .locator(".cc-item")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });
  for (const name of names.slice(0, 3)) {
    await item(name)
      .getByRole("button", { name: "Выставить в шапке", exact: true })
      .click();
    await item(name)
      .getByRole("button", { name: /В шапке/ })
      .waitFor();
  }
  const seatPreview = page.locator(
    '.cc-header-items img[src="/images/collectibles/first-ticket-figurine.webp"]',
  );
  await seatPreview.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () =>
      document.querySelector(
        '.cc-header-items img[src="/images/collectibles/first-ticket-figurine.webp"]',
      )?.naturalWidth === 400,
  );
  assert.equal(
    await page.locator("canvas").count(),
    0,
    "chair header is a static render",
  );
  assert(
    await item(names[3])
      .getByRole("button", { name: "Витрина заполнена", exact: true })
      .isDisabled(),
  );
  await gallery
    .getByRole("button", { name: "Сдвинуть влево: За горизонтом", exact: true })
    .click();
  await item("За горизонтом")
    .getByRole("button", { name: "В шапке · 2", exact: true })
    .waitFor();
  await gallery
    .getByRole("button", {
      name: "Убрать из шапки: Место в первом ряду",
      exact: true,
    })
    .click();
  await item(names[0])
    .getByRole("button", { name: "Выставить в шапке", exact: true })
    .waitFor();
  await item(names[3])
    .getByRole("button", { name: "Выставить в шапке", exact: true })
    .click();
  await item(names[3])
    .getByRole("button", { name: /В шапке/ })
    .waitFor();
  await load();
  assert.equal(await page.locator(".cc-header-items > button").count(), 3);
  const coupePreview = page.locator(
    '.cc-header-items img[src="/images/collectibles/neon-pursuit-figurine.webp"]',
  );
  await coupePreview.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () =>
      document.querySelector(
        '.cc-header-items img[src="/images/collectibles/neon-pursuit-figurine.webp"]',
      )?.naturalWidth === 400,
  );
  assert.equal(await page.locator(".cc-header-figure").count(), 3);
  const orbitalPreview = page.locator(
    '.cc-header-items img[src="/images/collectibles/orbital-relic-figurine.webp"]',
  );
  await orbitalPreview.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () =>
      document.querySelector(
        '.cc-header-items img[src="/images/collectibles/orbital-relic-figurine.webp"]',
      )?.naturalWidth === 400,
  );
  assert.equal(
    await page.locator("canvas").count(),
    0,
    "header stays engine-free",
  );

  const guest = await browser.newContext(),
    publicResponse = await guest.request.get(
      base + `/api/collectibles?userId=${userId}`,
    ),
    publicData = await publicResponse.json();
  assert.equal(publicData.items.length, 3);
  assert(!("awards" in publicData));
  for (const value of publicData.items)
    assert.deepEqual(Object.keys(value).sort(), ["id", "slot"]);
  const guestPage = await guest.newPage();
  await guestPage.goto(base + `/user/${userId}`);
  await waitForAppReady(guestPage);
  await guestPage
    .locator(".public-profile .cc-header-items > button")
    .first()
    .waitFor();
  assert.equal(
    await guestPage
      .locator(".public-profile .cc-header-items > button")
      .count(),
    3,
  );
  for (const width of [320, 390, 760, 1440]) {
    await guestPage.setViewportSize({ width, height: 1000 });
    assert(
      await guestPage.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `public page overflow ${width}`,
    );
    assert(
      await guestPage
        .locator(".public-profile .profile-cover")
        .evaluate((el) => {
          const r = el.getBoundingClientRect();
          return [...el.querySelectorAll(".cc-header-items button")].every(
            (b) => {
              const box = b.getBoundingClientRect();
              return (
                box.top >= r.top - 1 &&
                box.bottom <= r.bottom + 1 &&
                box.left >= r.left - 1 &&
                box.right <= r.right + 1
              );
            },
          );
        }),
      `public header cards clipped ${width}`,
    );
  }
  await guestPage
    .getByRole("button", {
      name: "Открыть предмет: За горизонтом",
      exact: true,
    })
    .click();
  await guestPage
    .getByRole("dialog")
    .getByText("Выставлен в витрине", { exact: true })
    .waitFor();
  await guestPage.keyboard.press("Escape");
  // Save errors retain current equipped state, and retry succeeds.
  await page.route("**/api/collectibles", (r) =>
    r.request().method() === "POST"
      ? r.fulfill({
          status: 503,
          json: { error: "Проверка ошибки сохранения" },
        })
      : r.continue(),
  );
  await gallery
    .getByRole("button", {
      name: "Убрать из шапки: Неоновый след",
      exact: true,
    })
    .click();
  await gallery
    .getByRole("alert")
    .getByText("Проверка ошибки сохранения", { exact: true })
    .waitFor();
  assert.equal(
    (
      await (
        await context.request.get(base + `/api/collectibles?userId=${userId}`)
      ).json()
    ).items.length,
    3,
  );
  await page.unroute("**/api/collectibles");
  await gallery
    .getByRole("button", {
      name: "Убрать из шапки: Неоновый след",
      exact: true,
    })
    .click();
  await item("Неоновый след")
    .getByRole("button", { name: "Выставить в шапке", exact: true })
    .waitFor();
  assert.equal(
    await page.locator(".cc-figure-canvas").count(),
    0,
    "album/header never mount a GPU scene",
  );
  await item("Хранитель историй")
    .getByRole("button", {
      name: "Рассмотреть: Хранитель историй",
      exact: true,
    })
    .click();
  await dialog
    .getByRole("button", { name: "3D-статуэтка", exact: true })
    .click();
  await page.waitForFunction(
    () =>
      Number(document.querySelector(".cc-figure-canvas")?.dataset.triangles) >
      1000,
  );
  await dialog
    .getByRole("button", { name: "Повернуть статуэтку вправо", exact: true })
    .click();
  await dialog.getByRole("button", { name: "Карточка", exact: true }).click();
  assert.equal(
    await page.locator(".cc-figure-canvas").count(),
    0,
    "return to card disposes real scene",
  );
  await page.keyboard.press("Escape");
  for (const theme of [
    "Тёмная",
    "Светлая",
    "Розовая",
    "Фиолетовая",
    "Жёлтая",
  ]) {
    await chooseTheme(page, theme);
    for (const width of [320, 390, 760, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert(
        await gallery.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        `gallery overflow ${theme}/${width}`,
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `page overflow ${theme}/${width}`,
      );
      await item("За горизонтом")
        .getByRole("button", {
          name: "Рассмотреть: За горизонтом",
          exact: true,
        })
        .click();
      await dialog.waitFor();
      assert(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        `dialog overflow ${theme}/${width}`,
      );
      for (let i = 0; i < 5; i++) {
        await page.keyboard.press("Tab");
        assert(
          await dialog.evaluate((el) => el.contains(document.activeElement)),
        );
      }
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
    }
  }
  await page.setViewportSize({ width: 1440, height: 1100 });
  await chooseTheme(page, "Тёмная");
  await gallery
    .getByRole("group", { name: "Редкость предметов", exact: true })
    .getByRole("button", { name: "Эпическая", exact: true })
    .click();
  assert.equal(await gallery.locator(".cc-item").count(), 2);
  await gallery
    .getByRole("group", { name: "Редкость предметов", exact: true })
    .getByRole("button", { name: "Все", exact: true })
    .click();
  if (process.env.COLLECTION_SCREENSHOTS === "1") {
    await mkdir("/tmp/mm-collection", { recursive: true });
    await gallery.screenshot({
      path: "/tmp/mm-collection/album-desktop.png",
      animations: "disabled",
    });
    await item("За горизонтом")
      .getByRole("button", { name: "Рассмотреть: За горизонтом", exact: true })
      .click();
    await dialog.screenshot({
      path: "/tmp/mm-collection/artifact-desktop.png",
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 1000 });
    await gallery.screenshot({
      path: "/tmp/mm-collection/album-mobile.png",
      animations: "disabled",
    });
  }
  assert.deepEqual(errors, []);
  await guest.close();
  console.log(
    "PASS collection production browser: empty/locked/no browsing writes, authoritative claim and five reward reveals; ten designs, card backs, 1–3 slots/cap/reorder/remove/reload/header, public minimal snapshot, save failure/retry, 5 themes ×4 widths, modal keyboard/Escape/focus, rarity filtering, no page errors. Isolated fixture only.",
  );
} finally {
  await browser.close();
  if (userId) {
    for (const table of [
      "mg_cinema_collectibles",
      "mg_watches",
      "mg_notifications",
    ])
      await db.query(`delete from ${table} where user_id=$1`, [userId]);
    await db.query("delete from mg_users where id=$1", [userId]);
  }
  if (movieIds.length)
    await db.query("delete from mg_movies where id=any($1)", [movieIds]);
  await db.end();
}
