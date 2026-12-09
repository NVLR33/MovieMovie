// Account-backed living tile configuration on the isolated database.
import { waitForAppReady } from "../support/browser-audit-support.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { Client } from "pg";
const deps = createRequire(
    process.env.UI_TEST_DEPS
      ? resolve(process.env.UI_TEST_DEPS, "package.json")
      : import.meta.url,
  ),
  { chromium: pw } = deps("playwright-core"),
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
const errors = [];
let userId;
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  await context.addInitScript(() => {
    localStorage.setItem("mg_season_mode", "off");
    localStorage.setItem("mg_ambient_canvas", "false");
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  const stamp = Date.now();
  const response = await context.request.post(base + "/api/auth", {
    data: {
      action: "register",
      username: `Studio${stamp}`,
      email: `studio-${stamp}@example.test`,
      password: "studio-isolated-browser-password",
    },
  });
  assert.equal(response.status(), 200);
  userId = (await response.json()).user.id;
  const snapshot = async () =>
    (
      await db.query(
        "select username,bio,header_style,header_frame,avatar_frame,profile_effect,name_effect,name_color,xp from mg_users where id=$1",
        [userId],
      )
    ).rows[0];
  const initial = await snapshot();
  const lockedResponse = await context.request.post(base + "/api/action", {
    data: { action: "profile", profileEffect: "aurora" },
  });
  assert.equal(lockedResponse.status(), 400);
  assert.equal((await snapshot()).profile_effect, "none");
  const badResponse = await context.request.post(base + "/api/action", {
    data: { action: "profile", avatarFrame: "not-a-frame" },
  });
  assert.equal(badResponse.status(), 400);
  await page.goto(base + "/profile");
  await waitForAppReady(page);
  const trigger = page.getByRole("button", {
    name: "Настроить профиль",
    exact: true,
  });
  await trigger.click();
  const studio = page.getByRole("dialog", {
    name: "Твой профиль. Твой почерк.",
    exact: true,
  });
  await studio.waitFor();
  assert.equal(
    await page.evaluate(() => document.body.style.overflow),
    "hidden",
  );
  const preview = studio.getByRole("region", {
    name: "Предпросмотр оформления",
    exact: true,
  });
  const save = studio.getByRole("button", {
    name: "Сохранить оформление",
    exact: true,
  });
  await studio.locator('[data-preset="polar"]').click();
  assert(await save.isDisabled());
  assert.equal(
    await studio.locator('[data-preset="polar"]').getAttribute("aria-pressed"),
    "true",
  );
  assert(await preview.locator(".effect-aurora").count());
  assert.equal(
    (await snapshot()).profile_effect,
    "none",
    "Trying a locked preset does not write",
  );
  await studio
    .getByRole("button", { name: "Сравнить с сохранённым", exact: true })
    .click();
  assert.equal(await preview.locator(".effect-none").count(), 1);
  await studio
    .getByRole("button", { name: "Вернуться к черновику", exact: true })
    .click();
  await studio
    .getByRole("button", { name: "Сбросить черновик", exact: true })
    .click();
  await studio.getByRole("button", { name: "Атмосфера", exact: true }).click();
  await studio
    .getByRole("combobox", { name: "Доступность оформления" })
    .selectOption("locked");
  await studio.getByRole("button", { name: /Северное сияние/ }).click();
  assert(await save.isDisabled());
  await page.keyboard.press("Escape");
  await studio.getByText("Закрыть без сохранения?", { exact: true }).waitFor();
  await studio
    .getByRole("button", { name: "Продолжить настройку", exact: true })
    .click();
  assert.equal(await preview.locator(".effect-aurora").count(), 1);
  await studio
    .getByRole("button", { name: "Сбросить черновик", exact: true })
    .click();
  await studio.getByRole("button", { name: "Обложка", exact: true }).click();
  await studio.getByRole("button", { name: /Тёплый кадр/ }).click();
  await studio
    .getByRole("button", { name: "Имя и описание", exact: true })
    .click();
  await studio
    .getByRole("textbox", { name: "Описание профиля", exact: true })
    .fill("Мой живой кинодневник");
  assert.equal(
    await preview.locator("p").first().innerText(),
    "Мой живой кинодневник",
  );
  assert.equal((await snapshot()).bio, initial.bio);
  await page.route("**/api/action", (route) =>
    route.fulfill({
      status: 500,
      json: { error: "Intentional studio failure" },
    }),
  );
  await save.click();
  await studio
    .getByRole("status")
    .filter({ hasText: "Не удалось сохранить. Черновик на месте" })
    .waitFor();
  assert.equal((await snapshot()).header_style, 1);
  assert.equal(
    await studio
      .getByRole("textbox", { name: "Описание профиля" })
      .inputValue(),
    "Мой живой кинодневник",
  );
  await page.unroute("**/api/action");
  await save.click();
  await studio
    .getByRole("status")
    .filter({ hasText: "Образ сохранён." })
    .waitFor();
  assert.equal((await snapshot()).header_style, 2);
  assert.equal((await snapshot()).bio, "Мой живой кинодневник");
  assert.equal((await snapshot()).xp, initial.xp);
  await studio.getByRole("button", { name: "Готово", exact: true }).click();
  await studio.waitFor({ state: "detached" });
  assert(await trigger.evaluate((el) => el === document.activeElement));
  await page.reload();
  await waitForAppReady(page);
  assert.equal(
    await page
      .locator(".personal-profile-stage .profile-cover")
      .getAttribute("data-style"),
    "2",
  );
  // High XP is an isolated fixture, never a client-granted reward.
  await db.query("update mg_users set xp=4000 where id=$1", [userId]);
  await page.reload();
  await waitForAppReady(page);
  await trigger.click();
  await studio.waitFor();
  await studio.locator('[data-preset="polar"]').click();
  assert(!(await save.isDisabled()));
  await studio
    .getByRole("button", { name: "Рамка обложки", exact: true })
    .click();
  assert.equal(
    await studio.locator(".appearance-option").count(),
    16,
    "Previously omitted header frames are available",
  );
  await studio.getByRole("button", { name: /Алмаз/ }).click();
  assert.equal(
    await preview
      .locator(".appearance-preview-cover")
      .evaluate((el) => getComputedStyle(el).borderTopStyle),
    "double",
  );
  await studio.getByRole("button", { name: /Галактика/ }).click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert.notEqual(
    await preview
      .locator(".cover-effect-layer")
      .evaluate((el) => getComputedStyle(el, "::before").animationName),
    "none",
  );

  await studio
    .getByRole("button", { name: "Приостановить анимацию превью", exact: true })
    .click();
  assert.equal(await preview.getAttribute("data-paused"), "true");
  assert.equal(
    await preview
      .locator(".cover-effect-layer")
      .evaluate((el) => getComputedStyle(el, "::before").animationPlayState),
    "paused",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await preview
      .locator(".cover-effect-layer")
      .evaluate((el) => getComputedStyle(el, "::before").animationName),
    "none",
  );

  fs.mkdirSync("/tmp/mm-studio-screenshots", { recursive: true });
  for (const theme of ["dark", "light"]) {
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      theme,
    );
    for (const [width, height] of [
      [320, 480],
      [390, 844],
      [760, 900],
      [1024, 800],
      [1440, 1000],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      assert(
        await studio.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        `${theme}/${width} studio overflow`,
      );
      const b = await preview
          .locator(".appearance-preview-cover")
          .boundingBox(),
        foot = await save.boundingBox();
      assert(
        b && b.y >= 0 && b.y + b.height <= height,
        `${width} preview stays visible`,
      );
      assert(
        foot && foot.y >= 0 && foot.y + foot.height <= height,
        `${width} save stays visible`,
      );
      assert(
        await studio
          .locator(".appearance-option-panel")
          .evaluate((el) => el.clientHeight >= 30),
        `${width} controls retain scroll space`,
      );
      const placement = await studio.evaluate((root) => {
        const cover = root
          .querySelector(".appearance-preview-cover")
          .getBoundingClientRect();
        const panel = root
          .querySelector(".appearance-option-panel")
          .getBoundingClientRect();
        const controls = root
          .querySelector(".appearance-studio-controls")
          .getBoundingClientRect();
        const toolbar = [
          ...root.querySelectorAll(".appearance-preview-actions button"),
        ].map((button) => button.getBoundingClientRect());
        return {
          above: cover.bottom <= controls.top,
          wide: cover.width >= controls.width * 0.85,
          toolbarFits: toolbar.every(
            (r) =>
              r.width > 0 &&
              r.left >= 0 &&
              r.right <= innerWidth &&
              r.top >= 0 &&
              r.bottom <= innerHeight,
          ),
          separate: panel.top >= cover.bottom,
        };
      });
      assert(
        placement.above && placement.wide && placement.separate,
        `${width}: wide preview stays above all settings`,
      );
      assert(
        placement.toolbarFits,
        `${width}: preview tools remain accessible, including on short screens`,
      );
      await studio
        .locator(".appearance-option-panel")
        .evaluate((el) => (el.scrollTop = el.scrollHeight));
      const pinned = await preview
        .locator(".appearance-preview-cover")
        .boundingBox();
      assert.equal(
        pinned.y,
        b.y,
        `${width}: catalogue scroll never moves the result`,
      );
      await studio
        .locator(".appearance-option-panel")
        .evaluate((el) => (el.scrollTop = 0));
      const beforeInspect = await snapshot();
      await studio
        .getByRole("button", { name: "Развернуть предпросмотр", exact: true })
        .click();
      await page.waitForFunction((normal) => {
        const root = document.querySelector(".profile-appearance-studio");
        return (
          root?.getAttribute("data-preview-expanded") === "true" &&
          root
            .querySelector(".appearance-preview-cover")
            .getBoundingClientRect().height >
            normal + 20
        );
      }, b.height);
      const expanded = await preview
        .locator(".appearance-preview-cover")
        .boundingBox();
      assert(
        expanded.height > b.height + 20,
        `${width}: inspection mode genuinely enlarges the cover`,
      );
      assert(await studio.locator(".appearance-studio-controls").isHidden());
      assert.equal(
        await studio
          .getByRole("button", { name: "Свернуть предпросмотр", exact: true })
          .getAttribute("aria-expanded"),
        "true",
      );
      assert(
        expanded.y >= 0 && expanded.y + expanded.height <= height,
        `${width}: expanded preview fits`,
      );
      if (theme === "dark" && [390, 1440].includes(width))
        await studio.screenshot({
          path: `/tmp/mm-studio-screenshots/studio-expanded-${width}.png`,
          animations: "disabled",
        });
      await page.keyboard.press("Escape");
      await studio
        .locator(".appearance-studio-controls")
        .waitFor({ state: "visible" });
      assert(
        await studio.isVisible(),
        `${theme}/${width}: Escape exits inspection before closing the draft`,
      );
      assert(await studio.locator(".appearance-studio-controls").isVisible());
      assert.equal(await studio.locator(".appearance-discard").count(), 0);
      assert.deepEqual(
        await snapshot(),
        beforeInspect,
        "Inspection does not mutate the account",
      );
      if ([390, 1440].includes(width))
        await studio.screenshot({
          path: `/tmp/mm-studio-screenshots/studio-${theme}-${width}.png`,
          animations: "disabled",
        });
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  // Focus stays within the native dialog even when tabbing around the preview.
  for (let i = 0; i < 15; i++) await page.keyboard.press("Tab");
  assert(await studio.evaluate((el) => el.contains(document.activeElement)));
  await save.click();
  await studio
    .getByRole("status")
    .filter({ hasText: "Образ сохранён." })
    .waitFor();
  assert.equal((await snapshot()).profile_effect, "aurora");
  assert.equal((await snapshot()).header_frame, "galaxy");
  assert.equal((await snapshot()).xp, 4000);
  await studio.getByRole("button", { name: "Обложка", exact: true }).click();
  await studio.getByRole("button", { name: /Авторский кадр/ }).click();
  await page.route("**/api/upload", (route) =>
    route.fulfill({ json: { url: "/brand/moviemovie-logo.png" } }),
  );
  await studio.locator("input[type=file]").setInputFiles({
    name: "preview.png",
    mimeType: "image/png",
    buffer: fs.readFileSync("public/brand/moviemovie-logo.png"),
  });
  await studio
    .getByRole("status")
    .filter({ hasText: "Фон загружен в черновик." })
    .waitFor();
  assert.equal(
    (await snapshot()).header_style,
    3,
    "Uploading alone must not apply an appearance",
  );
  await page.unroute("**/api/upload");
  await page.keyboard.press("Escape");
  await studio.getByRole("button", { name: "Выйти без сохранения" }).click();
  await studio.waitFor({ state: "detached" });
  assert.equal((await snapshot()).header_style, 3);
  // Globe drag changes both axes, without accidentally choosing a country.
  await page.locator(".profile-atlas-disclosure > summary").click();
  const globe = page.locator(".passport-globe");
  await globe.scrollIntoViewIfNeeded();
  assert.match(
    await globe.evaluate((el) => getComputedStyle(el).touchAction),
    /pinch-zoom/,
  );
  const rotation = await globe.getAttribute("data-rotation");
  const g = await globe.boundingBox();
  await page.mouse.move(g.x + g.width * 0.45, g.y + g.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width * 0.7, g.y + g.height * 0.55, {
    steps: 10,
  });
  await page.mouse.up();
  assert.notEqual(await globe.getAttribute("data-rotation"), rotation);
  assert.equal(
    await page
      .getByRole("combobox", { name: "Страна в кинопаспорте" })
      .inputValue(),
    "",
  );
  await page
    .getByRole("combobox", { name: "Страна в кинопаспорте" })
    .selectOption("JP");
  assert.equal(
    await page
      .locator(".passport-country.is-picked")
      .getAttribute("data-country"),
    "JP",
  );
  await page.goto(base + "/world");
  await waitForAppReady(page);
  const map = page.locator(
    ".content > .world-cinema #atlas-workspace .world-map-svg:visible",
  );
  await map.scrollIntoViewIfNeeded();
  assert.match(
    await map.evaluate((el) => getComputedStyle(el).touchAction),
    /pinch-zoom/,
  );
  const box = await map.boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
  const y = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, -250);
  await page.waitForFunction(
    () =>
      Number(
        document
          .querySelector(".world-map-svg")
          .getAttribute("viewBox")
          .split(" ")[2],
      ) < 960,
  );
  assert.equal(
    await page.evaluate(() => scrollY),
    y,
    "Wheel zoom must not scroll the page over the map",
  );
  const beforePan = await map.getAttribute("viewBox");
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.6, {
    steps: 10,
  });
  await page.mouse.up();
  assert.notEqual(await map.getAttribute("viewBox"), beforePan);
  const zoomedWidth = Number((await map.getAttribute("viewBox")).split(" ")[2]);
  await page.mouse.wheel(0, 100);
  await page.waitForFunction(
    (width) =>
      Number(
        document
          .querySelector(".world-map-svg")
          .getAttribute("viewBox")
          .split(" ")[2],
      ) > width,
    zoomedWidth,
  );

  await map.focus();
  await page.keyboard.press("0");
  assert.equal(await map.getAttribute("viewBox"), "0 0 960 480");
  await page.keyboard.press("+");
  assert.notEqual(await map.getAttribute("viewBox"), "0 0 960 480");
  const beforeCtrl = await map.getAttribute("viewBox");
  assert.equal(
    await map.evaluate((el) => {
      const e = new WheelEvent("wheel", {
        deltaY: -100,
        ctrlKey: true,
        cancelable: true,
        bubbles: true,
      });
      el.dispatchEvent(e);
      return e.defaultPrevented;
    }),
    false,
  );
  assert.equal(await map.getAttribute("viewBox"), beforeCtrl);
  await page
    .getByRole("button", { name: "Уменьшить кинокарту", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Увеличить кинокарту", exact: true })
    .click();
  await page.evaluate(() => scrollTo(0, 0));
  await page.mouse.move(6, 250);
  await page.mouse.wheel(0, 400);
  await page.waitForFunction(() => scrollY > 0);
  assert.equal((await snapshot()).xp, 4000);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from mg_watches where user_id=$1",
        [userId],
      )
    ).rows[0].n,
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS appearance studio + gestures: draft/live comparison/locked previews/server gating/retry/persistence/discard; 16 header frames; upload staging; native focus/scroll/Escape; top-pinned wide preview, independent catalogue scrolling, enlarged inspection/Escape without mutations, preset selection; 2 themes x 5 viewport sizes; both-axis globe drag/no accidental selection; real wheel zoom/anchor-bounds/pan/keyboard/controls/native Ctrl+zoom/outside scroll; no XP or watch mutations.",
  );
} finally {
  await browser.close();
  await db.end();
}
