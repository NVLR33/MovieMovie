// Account-backed living tile configuration on the isolated database.
import { waitForAppReady } from '../support/browser-audit-support.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Client } from 'pg';
const deps = createRequire(
    process.env.UI_TEST_DEPS
      ? resolve(process.env.UI_TEST_DEPS, 'package.json')
      : import.meta.url,
  ),
  { chromium: pw } = deps('playwright-core'),
  chromium = deps('@sparticuz/chromium').default;
const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
assert.equal(
  new URL(process.env.AUDIT_DATABASE_URL).searchParams.get('host'),
  '/tmp/mm-audit-pg',
);
const db = new Client({ connectionString: process.env.AUDIT_DATABASE_URL });
await db.connect();
assert.equal(
  (await db.query("select value from mm_audit_fixture where key='isolated'"))
    .rows[0]?.value,
  'yes',
);
const browser = await pw.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter(
    (a) => !['--single-process', '--disable-web-security'].includes(a),
  ),
  headless: true,
});
const errors = [];
const users = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  async function register(ctx, suffix) {
    const stamp = `${Date.now()}${suffix}`;
    const response = await ctx.request.post(base + '/api/auth', {
      data: {
        action: 'register',
        email: `tiles-${stamp}@example.test`,
        username: `Tiles${stamp}`,
        password: 'tiles-isolated-browser-password',
      },
    });
    assert.equal(response.status(), 200);
    const id = (await response.json()).user.id;
    users.push(id);
    return id;
  }
  const id = await register(context, 'a');
  const layout = async () =>
    page
      .locator('.profile-live-grid > [data-hud-tile]')
      .evaluateAll((els) => els.map((el) => el.dataset.hudTile));
  const stored = async () =>
    (await db.query('select tile_order from mg_users where id=$1', [id]))
      .rows[0].tile_order;
  const ready = async () => {
    await waitForAppReady(page);
    await page.locator('.profile-workspace').waitFor();
  };
  const settle = async () => {
    await page.waitForFunction(
      () =>
        document
          .querySelector('.profile-live-grid')
          ?.getAttribute('aria-busy') === 'false',
    );
  };
  await page.goto(base + '/profile');
  await ready();
  const original = await layout();
  assert.equal(original.length, 9);
  assert.equal(
    await page.locator('.cinema-passport').count(),
    0,
    'Atlas loads only on demand',
  );
  await page
    .getByRole('button', { name: 'Настроить плитки', exact: true })
    .click();
  const first = original[0],
    second = original[1];
  await page
    .getByRole('button', { name: 'Ниже: Статистика', exact: true })
    .click();
  await settle();
  assert.deepEqual((await layout()).slice(0, 2), [second, first]);
  assert.equal(
    await page.locator('[data-hud-tile="stats"]').getAttribute('data-shape'),
    'small',
  );
  assert.equal(
    await page
      .locator(`[data-hud-tile="${second}"]`)
      .getAttribute('data-shape'),
    'wide',
  );
  await page
    .getByRole('button', { name: 'Переместить: Статистика', exact: true })
    .focus();
  await page.keyboard.press('ArrowUp');
  await settle();
  assert.deepEqual(await layout(), original);
  // Native desktop drag uses only the handle; content remains clickable/selectable.
  await page
    .getByRole('button', { name: 'Переместить: Статистика', exact: true })
    .dragTo(page.locator('[data-hud-tile="genres"] .profile-tile-controls'));
  await settle();
  const dragged = await layout();
  assert(dragged.indexOf('stats') > dragged.indexOf('genres'));
  assert.equal(await stored(), `v2:${dragged.join(',')}`);
  await page.reload();
  await ready();
  assert.deepEqual(await layout(), dragged);
  await page
    .getByRole('button', { name: 'Настроить плитки', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Скрыть: Воспоминания', exact: true })
    .click();
  await settle();
  assert(!(await layout()).includes('history'));
  const picker = page.getByRole('group', {
    name: 'Видимые блоки',
    exact: true,
  });
  await picker.getByRole('button', { name: /Воспоминания/ }).click();
  await settle();
  assert.equal((await layout()).at(-1), 'history');
  // Failure restores the prior layout, does not claim success, and allows retry.
  const beforeFailure = await layout();
  await page.route('**/api/action', (route) =>
    route.fulfill({
      status: 500,
      json: { error: 'Intentional layout failure' },
    }),
  );
  await page
    .getByRole('button', { name: 'Скрыть: Статистика', exact: true })
    .click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Не удалось сохранить. Вернули прежнее расположение.' })
    .waitFor();
  assert.deepEqual(await layout(), beforeFailure);
  assert.equal(await stored(), `v2:${beforeFailure.join(',')}`);
  await page.unroute('**/api/action');
  // While a save is in flight, prevent another mutation from racing its snapshot.
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/action', async (route) => {
    await gate;
    await route.continue();
  });
  await page
    .getByRole('button', { name: 'Скрыть: Статистика', exact: true })
    .click();
  assert.equal(await picker.getByRole('button').first().isDisabled(), true);
  assert.equal(
    await page
      .getByRole('button', { name: 'Скрыть: Категории', exact: true })
      .isDisabled(),
    true,
  );
  release();
  await settle();
  await page.unroute('**/api/action');
  // Explicitly empty is persisted, not silently replaced by the defaults on reload.
  while ((await layout()).length) {
    await picker.locator('button[aria-pressed="true"]').first().click();
    await settle();
  }
  assert.equal(await stored(), 'v2:');
  await page.reload();
  await ready();
  assert.deepEqual(await layout(), []);
  await page
    .getByText('Чистый лист — тоже твой стиль', { exact: true })
    .waitFor();
  // A different account gets its own layout, not this browser's local preference.
  const originalCookies = await context.cookies();
  await register(context, 'b');
  await page.reload();
  await ready();
  assert.equal((await layout()).length, 9);
  await context.clearCookies();
  await context.addCookies(originalCookies);
  await page.reload();
  await ready();
  assert.deepEqual(await layout(), []);
  await page
    .getByRole('button', { name: 'Добавить плитки', exact: true })
    .click();
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await settle();
  assert.equal((await layout()).length, 9);
  assert.equal(
    await page
      .locator('.profile-live-grid [data-hud-tile]')
      .first()
      .getAttribute('data-shape'),
    'wide',
  );
  fs.mkdirSync('/tmp/mm-profile-tiles-screenshots', { recursive: true });
  for (const theme of ['dark', 'light']) {
    await page.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    for (const width of [320, 390, 760, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `${theme}/${width} overflow`,
      );
      const bounds = await page
        .locator('.profile-live-grid > [data-hud-tile]')
        .evaluateAll((els) =>
          els.map((el) => ({
            w: el.getBoundingClientRect().width,
            shape: el.dataset.shape,
          })),
        );
      if (width <= 760)
        assert(bounds.every((b) => Math.abs(b.w - bounds[0].w) < 1));
      if (width === 1920) assert(bounds[0].w > bounds[1].w);
      if ([390, 1440].includes(width)) {
        await page.locator('.profile-board-manager').scrollIntoViewIfNeeded();
        await page.screenshot({
          path: `/tmp/mm-profile-tiles-screenshots/editor-${theme}-${width}.png`,
        });
      }
    }
  }
  // The same accessible controls work at phone width, with a durable save.
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole('button', { name: 'Ниже: Статистика', exact: true })
    .click();
  await settle();
  assert.equal((await layout())[1], 'stats');
  await page.getByRole('button', { name: 'Готово', exact: true }).click();
  await page.reload();
  await ready();
  assert.equal((await layout())[1], 'stats');
  await page.locator('.profile-live-grid').scrollIntoViewIfNeeded();
  await page.screenshot({
    path: '/tmp/mm-profile-tiles-screenshots/profile-mobile.png',
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    'Passed live profile tiles: native drag, keyboard/mobile movement, position-based shapes, toggles, reload, empty layout, per-account isolation, rollback, pending lock, reset, lazy atlas, 2 themes x 6 widths.',
  );
} finally {
  await browser.close();
  await db.end();
}
