// Production build, real API, marker-guarded disposable SQL. No live user data or provider traffic.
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
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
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
  const stamp = Date.now();
  const signup = await context.request.post(base + "/api/auth", {
    data: {
      action: "register",
      email: `pet-evolve-${stamp}@example.test`,
      username: `Flavor${stamp}`,
      password: "isolated-pet-evolution-test",
    },
  });
  assert.equal(signup.status(), 200);
  userId = (await signup.json()).user.id;
  assert.equal(
    (
      await context.request.post(base + "/api/pet", {
        data: { action: "adopt" },
      })
    ).status(),
    200,
  );
  await db.query(
    "insert into mg_popcorn_ledger(user_id,source_key,kind,delta) values($1,'fixture:fund','collect',20000)",
    [userId],
  );
  await db.query(
    "update mg_cinema_pets set balance=balance+20000,experience=950,archive_level=3 where user_id=$1",
    [userId],
  );
  const page = await context.newPage(),
    errors = [],
    posts = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/pet" && r.method() === "POST")
      posts.push(r.postDataJSON());
  });
  const studio = page.locator(".pet-workspace-studio");
  const snapshot = async () =>
    (await (await context.request.get(base + "/api/pet")).json()).pet;
  const load = async () => {
    await page.goto(base + "/profile");
    await waitForAppReady(page);
    await page
      .getByRole("button", { name: "Кинопитомец и попкорн", exact: true })
      .click();
    await studio.locator(".pet-workspace").waitFor();
  };
  const section = async (name) =>
    studio
      .locator(".pet-tabs")
      .getByRole("button", { name, exact: true })
      .click();
  await load();
  for (const [label, price] of [
    ["Угостить", 31],
    ["Поиграть", 46],
    ["Обучить", 76],
  ])
    assert.match(
      await studio
        .locator(".pet-care-action")
        .filter({ hasText: label })
        .innerText(),
      new RegExp(`${price} 🍿`),
    );
  let before = await snapshot();
  await Promise.all([
    page.waitForResponse(
      (r) => r.url().endsWith("/api/pet") && r.request().method() === "POST",
    ),
    studio.locator(".pet-care-action").filter({ hasText: "Угостить" }).click(),
  ]);
  await studio
    .locator(".pet-care-action")
    .filter({ hasText: "Угостить" })
    .getByText("Сегодня уже сделано")
    .waitFor();
  assert.equal((await snapshot()).balance, before.balance - 31);
  assert.equal(posts.at(-1).expectedCost, 31);
  await section("Кинозал");
  assert.equal(await studio.locator(".pet-upgrade").count(), 5);
  const light = studio
    .locator(".pet-upgrade")
    .filter({ hasText: "Световая мастерская" });
  await Promise.all([
    page.waitForResponse(
      (r) => r.url().endsWith("/api/pet") && r.request().method() === "POST",
    ),
    light.getByRole("button").click(),
  ]);
  await studio
    .locator('.pet-habitat [data-room-lighting="1"]')
    .waitFor({ state: "attached" });
  assert.equal((await snapshot()).room.lighting, 1);
  const freeBefore = posts.length;
  await studio.getByRole("button", { name: "Дай пять", exact: true }).click();
  assert.equal(posts.length, freeBefore, "local interactions remain free");
  await db.query("update mg_cinema_pets set experience=3500 where user_id=$1", [
    userId,
  ]);
  await load();
  const dialog = page.getByRole("dialog", {
    name: "Какой ты попкорн?",
    exact: true,
  });
  await dialog.waitFor();
  assert.equal(await dialog.locator(".pet-flavor-choice").count(), 6);
  const choices = [
    "caramel",
    "salt",
    "cheese",
    "chocolate",
    "berry",
    "rainbow",
  ];
  const atOpen = await snapshot(),
    noWritePosts = posts.length;
  for (const flavor of choices) {
    await dialog
      .locator(".pet-flavor-choice")
      .filter({ has: page.locator(`[data-flavor="${flavor}"]`) })
      .click();
    assert.equal(
      await dialog
        .locator('.pet-flavor-choice[aria-pressed="true"] [data-flavor]')
        .getAttribute("data-flavor"),
      flavor,
    );
    assert.equal(
      await dialog
        .locator(`[data-flavor="${flavor}"] [data-flavor-details="${flavor}"]`)
        .count(),
      1,
    );
  }
  assert.equal(
    posts.length,
    noWritePosts,
    "preview never persists an evolution",
  );
  assert.equal((await snapshot()).flavor, null);
  assert(
    await dialog
      .getByRole("button", {
        name: "Подтвердить эволюцию · бесплатно",
        exact: true,
      })
      .isDisabled(),
  );
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await studio
    .getByRole("button", { name: "Выбрать финальный вкус", exact: true })
    .click();
  await dialog.waitFor();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    assert(
      await dialog.evaluate((el) => el.contains(document.activeElement)),
      "focus remains in the native modal",
    );
  }
  await dialog
    .getByRole("button", { name: "Выбрать позже", exact: true })
    .click();
  for (const theme of [
    "Тёмная",
    "Светлая",
    "Розовая",
    "Фиолетовая",
    "Жёлтая",
  ]) {
    await chooseTheme(page, theme);
    await studio
      .getByRole("button", { name: "Выбрать финальный вкус", exact: true })
      .click();
    await dialog.waitFor();
    for (const width of [320, 390, 760, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        `flavor dialog overflow: ${theme}/${width}`,
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await dialog
        .getByRole("button", {
          name: "Подтвердить эволюцию · бесплатно",
          exact: true,
        })
        .scrollIntoViewIfNeeded();
      const b = await dialog
        .getByRole("button", {
          name: "Подтвердить эволюцию · бесплатно",
          exact: true,
        })
        .boundingBox();
      assert(
        b &&
          b.x >= 0 &&
          b.x + b.width <= width + 1 &&
          b.y >= 0 &&
          b.y + b.height <= 900,
      );
    }
    await dialog
      .getByRole("button", { name: "Выбрать позже", exact: true })
      .click();
  }
  await page.setViewportSize({ width: 1100, height: 1000 });
  await studio
    .getByRole("button", { name: "Выбрать финальный вкус", exact: true })
    .click();
  await dialog
    .locator(".pet-flavor-choice")
    .filter({ has: page.locator('[data-flavor="berry"]') })
    .click();
  await dialog.getByRole("checkbox").check();
  await page.route("**/api/pet", (r) =>
    r.request().method() === "POST"
      ? r.fulfill({
          status: 503,
          json: { error: "Тестовая ошибка сохранения" },
        })
      : r.continue(),
  );
  await dialog
    .getByRole("button", {
      name: "Подтвердить эволюцию · бесплатно",
      exact: true,
    })
    .click();
  await dialog
    .getByRole("alert")
    .getByText("Тестовая ошибка сохранения", { exact: true })
    .waitFor();
  assert.equal((await snapshot()).flavor, null);
  await page.unroute("**/api/pet");
  if (process.env.PET_SCREENSHOTS === "1") {
    await mkdir("/tmp/mm-pet-evolution", { recursive: true });
    await dialog.screenshot({
      path: "/tmp/mm-pet-evolution/flavors.png",
      animations: "disabled",
    });
  }
  await dialog
    .getByRole("button", {
      name: "Подтвердить эволюцию · бесплатно",
      exact: true,
    })
    .click();
  await dialog.waitFor({ state: "detached" });
  await studio
    .locator('.pet-habitat [data-flavor="berry"]')
    .waitFor({ state: "attached" });
  const after = await snapshot();
  assert.equal(after.flavor, "berry");
  assert.equal(after.balance, atOpen.balance);
  assert.equal(after.experience, atOpen.experience);
  assert.equal(after.room.lighting, 1);
  await load();
  assert.equal(await dialog.count(), 0);
  await studio
    .locator('.pet-habitat [data-flavor="berry"]')
    .waitFor({ state: "attached" });
  assert.equal(
    (
      await context.request.post(base + "/api/pet", {
        data: { action: "evolve", flavor: "salt" },
      })
    ).status(),
    400,
  );
  const publicPet = (
    await (await context.request.get(base + `/api/pet?userId=${userId}`)).json()
  ).pet;
  assert.equal(publicPet.flavor, "berry");
  assert(!("balance" in publicPet));
  assert.deepEqual(errors, []);
  console.log(
    "PASS production pet progression: L8 prices/real debit, five upgrade tracks/earned scene, free play, existing L12 automatic chooser, six distinct flavor previews without writes, later/Escape/focus, 5 themes ×4 widths including reachable CTA, failed save recovery, final free one-time choice, reload/public persistence and privacy. Marker-guarded isolated DB only.",
  );
} finally {
  await browser.close();
  if (userId) {
    for (const table of [
      "mg_popcorn_ledger",
      "mg_cinema_pets",
      "mg_hidden_achievement_awards",
      "mg_hidden_achievement_events",
    ])
      await db.query(`delete from ${table} where user_id=$1`, [userId]);
    await db.query(
      "delete from mg_notifications where user_id=$1 or actor_id=$1",
      [userId],
    );
    await db.query("delete from mg_users where id=$1", [userId]);
  }
  await db.end();
}
