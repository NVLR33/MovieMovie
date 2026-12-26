// Read-only production browser coverage; cursor preferences never call a write API.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import {
  openSettings,
  closeSettings,
} from '../integration/settings-controls.mjs';
import {
  browserAudit,
  waitForAppReady,
} from '../support/browser-audit-support.mjs';
const deps = createRequire(
  process.env.UI_TEST_DEPS
    ? resolve(process.env.UI_TEST_DEPS, 'package.json')
    : import.meta.url,
);
const { chromium: pw } = deps('playwright-core'),
  chromium = deps('@sparticuz/chromium').default;
const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const browser = await pw.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter(
    (arg) => !['--single-process', '--disable-web-security'].includes(arg),
  ),
  headless: true,
});
const choices = [
  ['premiere', 'Премьера'],
  ['splice', 'Монтаж'],
  ['focus', 'Фокус'],
  ['frame', 'Кадр'],
  ['orbit', 'Орбита'],
];
const shots = '/tmp/mm-cursor-screenshots';
let audit;
try {
  await mkdir(shots, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  });
  await context.addInitScript(() => {
    localStorage.setItem('mg_season_mode', 'off');
    localStorage.setItem('mg_ambient_canvas', 'false');
  });
  const page = await context.newPage(),
    errors = [],
    writes = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (request.method() !== 'GET' && request.method() !== 'HEAD')
      writes.push(request.url());
  });
  audit = await browserAudit(page, 'cursor-collection');
  audit.stage('five native cursors, semantic fallbacks and actual SVG assets');
  await page.goto(`${base}/catalog`);
  await waitForAppReady(page);
  await page.waitForFunction(
    () => document.documentElement.dataset.cinemaCursor === 'premiere',
  );
  assert(
    await page.evaluate(
      () => matchMedia('(hover: hover) and (pointer: fine)').matches,
    ),
  );
  const bodyCursor = () =>
    page.locator('body').evaluate((node) => getComputedStyle(node).cursor);
  let dialog = await openSettings(page);
  const gallery = dialog.getByRole('group', {
    name: 'Курсор сайта',
    exact: true,
  });
  assert.equal(await gallery.getByRole('radio').count(), 6);
  await gallery
    .getByRole('radio', { name: 'Системный курсор', exact: true })
    .check();
  for (const [id, name] of choices) {
    await gallery.getByRole('radio', { name, exact: true }).check();
    await page.waitForFunction(
      (id) => document.documentElement.dataset.cinemaCursor === id,
      id,
    );
    assert.equal(
      await page.evaluate(() => localStorage.getItem('mg_cursor')),
      id,
    );
    assert((await bodyCursor()).includes(`/cursors/${id}.svg`));
    const buttonCursor = await dialog
      .getByRole('button', { name: 'Готово', exact: true })
      .evaluate((node) => getComputedStyle(node).cursor);
    assert(buttonCursor.includes(`/cursors/${id}-pointer.svg`));
    assert(buttonCursor.endsWith('pointer'));
    const image = gallery.locator(`[data-choice="${id}"] img`);
    assert(
      await image.evaluate((node) => node.complete && node.naturalWidth === 32),
    );
    for (const suffix of ['', '-pointer']) {
      const response = await context.request.get(
        `${base}/cursors/${id}${suffix}.svg`,
      );
      assert.equal(response.status(), 200);
      assert.match(response.headers()['content-type'], /image\/svg\+xml/);
    }
  }
  // Isolated transient DOM checks, not app/server fixtures.
  const semantics = await page.evaluate(() => {
    const host = document.createElement('div');
    host.innerHTML =
      '<input type="text"><input type="range"><textarea></textarea><button disabled>Disabled</button><div draggable="true">Drag</div><video></video><iframe title="Cursor boundary"></iframe>';
    document.body.append(host);
    const states = [...host.children].map(
      (node) => getComputedStyle(node).cursor,
    );
    host.remove();
    return states;
  });
  assert.deepEqual(semantics, [
    'text',
    'ew-resize',
    'text',
    'not-allowed',
    'grab',
    'auto',
    'auto',
  ]);
  assert.equal(
    await page
      .locator('[data-cursor-overlay],.cursor-trail,.custom-cursor')
      .count(),
    0,
  );

  audit.stage('system toggle, reload, keyboard arrows and cross-tab updates');
  await gallery
    .getByRole('radio', { name: 'Системный курсор', exact: true })
    .check();
  assert.equal(
    await page.locator('html').getAttribute('data-cinema-cursor'),
    null,
  );
  assert(!(await bodyCursor()).includes('/cursors/'));
  await closeSettings(page);
  await page.reload();
  await waitForAppReady(page);
  assert.equal(
    await page.locator('html').getAttribute('data-cinema-cursor'),
    null,
  );
  dialog = await openSettings(page);
  await gallery
    .getByRole('radio', { name: 'Системный курсор', exact: true })
    .focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(
    await gallery
      .getByRole('radio', { name: 'Премьера', exact: true })
      .isChecked(),
    true,
  );
  assert.equal(
    await page.locator('html').getAttribute('data-cinema-cursor'),
    'premiere',
  );
  assert(
    await gallery
      .getByRole('radio', { name: 'Премьера', exact: true })
      .evaluate((node) => node === document.activeElement),
  );
  const peer = await context.newPage();
  await peer.goto(`${base}/catalog`);
  await waitForAppReady(peer);
  await gallery.getByRole('radio', { name: 'Орбита', exact: true }).check();
  await peer.waitForFunction(
    () => document.documentElement.dataset.cinemaCursor === 'orbit',
  );
  await peer.evaluate(() => localStorage.setItem('mg_cursor', 'system'));
  await page.waitForFunction(
    () => !document.documentElement.hasAttribute('data-cinema-cursor'),
  );
  assert.equal(
    await gallery
      .getByRole('radio', { name: 'Системный курсор', exact: true })
      .isChecked(),
    true,
  );
  await peer.close();

  audit.stage(
    'five themes, eight widths and preview readability in the top-layer settings dialog',
  );
  await gallery.getByRole('radio', { name: 'Фокус', exact: true }).check();
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      theme,
    );
    for (const width of [320, 360, 390, 600, 760, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      assert(
        await dialog.evaluate(
          (node) => node.scrollWidth <= node.clientWidth + 1,
        ),
        `${theme}/${width} dialog overflow`,
      );
      assert(
        await gallery.evaluate(
          (node) => node.scrollWidth <= node.clientWidth + 1,
        ),
        `${theme}/${width} cursor grid overflow`,
      );
      assert(
        await gallery
          .locator('.settings-cursor-card')
          .evaluateAll((nodes) =>
            nodes.every((node) => node.getBoundingClientRect().height >= 44),
          ),
      );
      if (['dark', 'light'].includes(theme) && [390, 1440].includes(width)) {
        await gallery.evaluate((node) =>
          node.scrollIntoView({ block: 'center', behavior: 'instant' }),
        );
        await page.screenshot({
          path: `${shots}/gallery-${theme}-${width}.png`,
        });
      }
    }
  }
  await page.setViewportSize({ width: 320, height: 480 });
  await gallery.getByRole('radio', { name: 'Фокус', exact: true }).focus();
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    assert(
      await dialog.evaluate((node) => node.contains(document.activeElement)),
    );
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert(
    await page
      .getByRole('button', { name: 'Настройки сайта', exact: true })
      .evaluate((node) => node === document.activeElement),
  );
  await page.reload();
  await waitForAppReady(page);
  await page.waitForFunction(
    () => document.documentElement.dataset.cinemaCursor === 'focus',
  );

  audit.stage(
    'forced colors and touch retain OS pointers without losing preference',
  );
  await page.emulateMedia({ forcedColors: 'active' });
  assert(!(await bodyCursor()).includes('/cursors/'));
  assert.equal(
    await page.locator('html').getAttribute('data-cinema-cursor'),
    'focus',
  );
  await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' });
  assert((await bodyCursor()).includes('/cursors/focus.svg'));
  const touch = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const touchPage = await touch.newPage();
  await touchPage.goto(`${base}/catalog`);
  await waitForAppReady(touchPage);
  assert(
    await touchPage.evaluate(() => matchMedia('(pointer: coarse)').matches),
  );
  assert(
    !(
      await touchPage
        .locator('body')
        .evaluate((node) => getComputedStyle(node).cursor)
    ).includes('/cursors/'),
  );
  const touchDialog = await openSettings(touchPage);
  await touchDialog.getByRole('radio', { name: 'Кадр', exact: true }).check();
  assert.equal(
    await touchPage.evaluate(() => localStorage.getItem('mg_cursor')),
    'frame',
  );
  assert(
    !(
      await touchPage
        .locator('body')
        .evaluate((node) => getComputedStyle(node).cursor)
    ).includes('/cursors/'),
  );
  await touch.close();

  audit.stage(
    'restricted storage, invalid stored choice, blocked assets and reset',
  );
  await page.evaluate(() =>
    localStorage.setItem('mg_cursor', 'invalid/path.svg'),
  );
  await page.reload();
  await waitForAppReady(page);
  assert.equal(
    await page.locator('html').getAttribute('data-cinema-cursor'),
    null,
  );
  dialog = await openSettings(page);
  assert.equal(
    await gallery
      .getByRole('radio', { name: 'Системный курсор', exact: true })
      .isChecked(),
    true,
  );
  await context.route('**/cursors/*.svg', (route) => route.abort('failed'));
  await gallery.getByRole('radio', { name: 'Монтаж', exact: true }).check();
  assert(
    (await bodyCursor()).endsWith('auto'),
    'A native fallback remains declared even when an asset is unavailable',
  );
  await gallery
    .getByRole('radio', { name: 'Системный курсор', exact: true })
    .check();
  assert(!(await bodyCursor()).includes('/cursors/'));
  await context.unroute('**/cursors/*.svg');
  await dialog.locator('.settings-reset summary').click();
  await dialog
    .getByRole('button', { name: 'Восстановить эти настройки', exact: true })
    .click();
  await page.waitForFunction(
    () => document.documentElement.dataset.cinemaCursor === 'premiere',
  );
  assert.equal(
    await gallery
      .getByRole('radio', { name: 'Премьера', exact: true })
      .isChecked(),
    true,
  );
  await closeSettings(page);
  const privateContext = await browser.newContext();
  await privateContext.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw new DOMException('Blocked', 'SecurityError');
    };
    Storage.prototype.setItem = () => {
      throw new DOMException('Blocked', 'SecurityError');
    };
  });
  const privatePage = await privateContext.newPage();
  privatePage.on('pageerror', (error) => errors.push(error.message));
  await privatePage.goto(`${base}/catalog`);
  await waitForAppReady(privatePage);
  const privateDialog = await openSettings(privatePage);
  await privateDialog
    .getByRole('radio', { name: 'Орбита', exact: true })
    .check();
  assert.equal(
    await privatePage.locator('html').getAttribute('data-cinema-cursor'),
    'orbit',
  );
  await privateDialog
    .getByRole('radio', { name: 'Системный курсор', exact: true })
    .check();
  assert.equal(
    await privatePage.locator('html').getAttribute('data-cinema-cursor'),
    null,
  );
  await privateContext.close();
  assert.deepEqual(
    writes,
    [],
    'Cursor selection never writes to the API or database',
  );
  assert.deepEqual(errors, []);
  await audit.finish();
  await context.close();
  console.log(
    'PASS cursor collection: 5 distinct native SVGs + system, default/selection/pointer assets, native text/resize/disabled/drag/media, reload/cross-tab/keyboard, 5 themes × 8 widths, short dialog focus, coarse touch, forced colors, reduced motion, invalid/restricted storage, declared asset fallback and reset; zero write API calls.',
  );
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  await browser.close();
}
