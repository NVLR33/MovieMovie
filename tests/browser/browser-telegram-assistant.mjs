// Production build + marker-guarded local DB. No Telegram network requests.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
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
const contexts = [],
  users = [];
let audit;
try {
  const make = async (prefix) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1100 },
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
          email: `tg-${prefix}-${stamp}@example.test`,
          password: "isolated-telegram-password",
          username: `${prefix}${stamp}`,
        },
      });
    assert.equal(r.status(), 200);
    const user = (await r.json()).user;
    users.push(user.id);
    return { context, user };
  };
  const owner = await make("Bot"),
    other = await make("OtherBot"),
    page = await owner.context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  audit = await browserAudit(page, "telegram-assistant");
  // This suite expects the isolated dummy configuration, never live credentials.
  let response = await owner.context.request.get(base + "/api/telegram");
  assert.equal(response.status(), 200);
  assert.match(response.headers()["cache-control"], /private.*no-store/);
  let snapshot = await response.json();
  assert(
    snapshot.available,
    "start the test app with dummy Telegram configuration",
  );
  assert.equal(snapshot.linked, false);
  const film = (await db.query("SELECT id FROM mg_movies ORDER BY id LIMIT 1"))
    .rows[0];
  const review = (
    await db.query(
      "INSERT INTO mg_comments(user_id,movie_id,body) VALUES($1,$2,$3) RETURNING id",
      [owner.user.id, film.id, "Retention deep link fixture comment"],
    )
  ).rows[0];
  const detailResponse = await page.goto(`${base}/movie/${film.id}?discussion=1&comment=${review.id}`);
  assert.equal(detailResponse.status(), 200, 'Deep-linked review is SSR-safe');
  await page
    .getByRole("dialog", { name: "Комментарии", exact: true })
    .waitFor();
  await page.locator(`#comment-${review.id}`).waitFor();
  await page.waitForFunction(
    (id) => document.activeElement?.id === `comment-${id}`,
    review.id,
  );
  await page
    .getByRole("button", { name: "Закрыть комментарии", exact: true })
    .click();
  await page.goto(base + "/profile?section=security");
  await waitForAppReady(page);
  const card = page.getByRole("region", { name: "Твой Telegram-ассистент" });
  await card.waitFor();
  await card
    .getByText("Сначала подключи способ входа Telegram выше.", { exact: true })
    .waitFor();
  assert.equal(
    await card.getByRole("link", { name: "Открыть бота" }).count(),
    0,
  );
  const tg = String(800000000 + owner.user.id);
  await db.query("update mg_users set telegram_id=$2 where id=$1", [
    owner.user.id,
    tg,
  ]);
  await card.getByRole("button", { name: "Обновить статус бота" }).click();
  await card
    .getByText("Telegram привязан. Осталось нажать «Старт» в чате бота.", {
      exact: true,
    })
    .waitFor();
  assert.match(
    await card.getByRole("link", { name: "Открыть бота" }).getAttribute("href"),
    /^https:\/\/t.me\/isolated_dummy_bot\?start=assistant$/,
  );
  await db.query(
    "insert into mg_telegram_connections(user_id,telegram_id) values($1,$2)",
    [owner.user.id, tg],
  );
  await card.getByRole("button", { name: "Обновить статус бота" }).click();
  await card
    .getByText("Уведомления на паузе. Поиск и список доступны в боте.", {
      exact: true,
    })
    .waitFor();
  const enabled = card.getByRole("checkbox", {
      name: "Получать уведомления в Telegram",
    }),
    site = card.getByRole("checkbox", {
      name: "Дублировать колокольчик сайта",
    }),
    friends = card.getByRole("checkbox", {
      name: "Присылать новые оценки друзей",
    }),
    share = card.getByRole("checkbox", {
      name: "Делиться моими новыми оценками с друзьями",
    });
  assert.equal(await share.isChecked(), false);
  const change = async (control) => {
    const done = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/telegram") && r.request().method() === "POST",
    );
    await control.click();
    assert.equal((await done).status(), 200);
    await card
      .getByRole("status")
      .getByText("Настройки бота сохранены", { exact: true })
      .waitFor();
    await card.locator("fieldset:not([disabled])").waitFor();
  };
  await change(enabled);
  assert.equal(await enabled.isChecked(), true);
  for (const name of [
    "Напоминать о стрике просмотров",
    "Годовщины моих 10/10",
    "Комментарии друзей с близкими оценками",
    "Разрешить друзьям пуши о моих новых комментариях",
  ]) {
    const control = card.getByRole("checkbox", { name, exact: false });
    assert.equal(await control.isChecked(), false);
    await change(control);
    assert.equal(await control.isChecked(), true);
  }
  const retentionState = await (
    await owner.context.request.get(base + "/api/telegram")
  ).json();
  for (const key of [
    "streakReminder",
    "ratingAnniversary",
    "socialDiscovery",
    "shareReviews",
  ])
    assert.equal(retentionState[key], true);
  const otherRetention = await (
    await other.context.request.get(base + "/api/telegram")
  ).json();
  assert.equal(
    otherRetention.socialDiscovery,
    false,
    "Retention preferences are owner scoped",
  );
  await change(site);
  assert.equal(await site.isChecked(), false);
  await change(friends);
  assert.equal(await friends.isChecked(), false);
  await change(share);
  assert.equal(await share.isChecked(), true);
  let row = (
    await db.query(
      "select enabled,site_notifications,friend_ratings,share_ratings from mg_telegram_connections where user_id=$1",
      [owner.user.id],
    )
  ).rows[0];
  assert.deepEqual(row, {
    enabled: true,
    site_notifications: false,
    friend_ratings: false,
    share_ratings: true,
  });
  await page.reload();
  await waitForAppReady(page);
  await card.locator("fieldset").waitFor();
  assert.equal(await share.isChecked(), true);
  assert.equal(
    (await (await other.context.request.get(base + "/api/telegram")).json())
      .connected,
    false,
    "other account has no inherited bot preference",
  );
  // A late update cannot optimistically claim success; on error the saved state stays visible.
  await owner.context.route("**/api/telegram", async (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({ error: "Проверка: повтори позже" }),
        })
      : route.continue(),
  );
  await enabled.click();
  await card
    .getByRole("alert")
    .getByText("Проверка: повтори позже", { exact: true })
    .waitFor();
  assert.equal(await enabled.isChecked(), true);
  await owner.context.unroute("**/api/telegram");
  await card.getByRole("button", { name: "Обновить статус бота" }).click();
  await card.locator("fieldset:not([disabled])").waitFor();
  await mkdir("/tmp/mm-telegram-screenshots", { recursive: true });
  for (const theme of ["dark", "light", "pink", "purple", "yellow"])
    for (const width of [320, 390, 760, 1440]) {
      audit.stage(`${theme}-${width}`);
      await page.setViewportSize({ width, height: width < 500 ? 844 : 1100 });
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      await card.scrollIntoViewIfNeeded();
      const clipped = await card.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left < -0.5 ||
          r.right > innerWidth + 0.5 ||
          el.scrollWidth > el.clientWidth + 1
        );
      });
      assert.equal(clipped, false, `${theme} ${width} settings clipping`);
      const controls = await card
        .locator("input,button,a")
        .evaluateAll((nodes) =>
          nodes
            .filter((n) => n.getClientRects().length)
            .map((n) => {
              const r = n.getBoundingClientRect();
              return {
                text:
                  n.textContent || n.getAttribute("aria-label") || n.tagName,
                left: r.left,
                right: r.right,
              };
            }),
        );
      assert(
        controls.every((c) => c.left >= -0.5 && c.right <= width + 0.5),
        `${theme} ${width} controls fit`,
      );
      if (["dark", "light"].includes(theme) && [390, 1440].includes(width))
        await card.screenshot({
          path: `/tmp/mm-telegram-screenshots/${theme}-${width}.png`,
          animations: "disabled",
        });
    }
  // Keyboard uses native checkboxes and focus remains visible in the theme.
  await page.setViewportSize({ width: 1440, height: 1100 });
  await enabled.focus();
  const keyboardSave = page.waitForResponse(
    (r) => r.url().endsWith("/api/telegram") && r.request().method() === "POST",
  );
  await page.keyboard.press("Space");
  await keyboardSave;
  await card.locator("fieldset:not([disabled])").waitFor();
  assert.equal(await enabled.isChecked(), false);
  await card
    .getByRole("button", { name: "Отключить уведомления и публикацию оценок" })
    .click();
  await card.getByRole("status").waitFor();
  await card.locator("fieldset:not([disabled])").waitFor();
  assert.equal(await share.isChecked(), false);
  assert.equal(
    (
      await db.query("select telegram_id from mg_users where id=$1", [
        owner.user.id,
      ])
    ).rows[0].telegram_id,
    tg,
  );
  const unavailable = {
    ...(await (await owner.context.request.get(base + "/api/telegram")).json()),
    available: false,
  };
  await owner.context.route("**/api/telegram", (route) =>
    route.fulfill({ json: unavailable }),
  );
  await card.getByRole("button", { name: "Обновить статус бота" }).click();
  await card
    .getByText(
      "Бот ещё не настроен администратором. Настройки появятся после подключения доставки.",
      { exact: true },
    )
    .waitFor();
  assert.equal(
    await card.getByRole("link", { name: "Открыть бота" }).count(),
    0,
  );
  assert.equal(await enabled.isDisabled(), true);
  await owner.context.unroute("**/api/telegram");
  const guest = await browser.newContext();
  contexts.push(guest);
  assert.equal((await guest.request.get(base + "/api/telegram")).status(), 401);
  assert.equal(
    (
      await guest.request.post(base + "/api/telegram", {
        data: { action: "disconnect" },
      })
    ).status(),
    401,
  );
  assert.deepEqual(errors, []);
  await audit.finish();
  console.log(
    "PASS Telegram settings browser: real private GET/POST, unlinked/linked/started/paused state, account-scoped consent and reload, failure without optimistic drift, keyboard/disconnect preserving login, unavailable setup, guest gates, 5 themes ×4 widths. No Telegram messages sent.",
  );
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  for (const c of contexts) await c.close();
  await browser.close();
  if (users.length) {
    await db.query("delete from mg_comments where user_id=any($1::integer[])", [users]);
    await db.query("delete from mg_users where id=any($1::integer[])", [users]);
  }
  await db.end();
}
