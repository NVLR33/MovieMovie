// Actual local production UI; API catalog snapshots are intercepted to make the
// eligible pool deterministic. No production data, votes, XP or watch mutations.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { Client } from 'pg';
import { waitForAppReady, browserAudit } from '../support/browser-audit-support.mjs';
const deps = createRequire(
  process.env.UI_TEST_DEPS
    ? resolve(process.env.UI_TEST_DEPS, 'package.json')
    : import.meta.url,
);
const { chromium: pw } = deps('playwright-core'),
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
let userId, audit;
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  });
  await context.addInitScript(() => {
    localStorage.setItem('mg_season_mode', 'off');
    localStorage.setItem('mg_ambient_canvas', 'false');
  });
  const stamp = Date.now(),
    response = await context.request.post(base + '/api/auth', {
      data: {
        action: 'register',
        email: `catalog-controls-${stamp}@example.test`,
        username: `Controls${stamp}`,
        password: 'isolated-controls-password',
      },
    });
  assert.equal(response.status(), 200);
  userId = (await response.json()).user.id;
  const snapshot = await (await context.request.get(base + '/api/data')).json();
  assert(snapshot.films.length >= 2);
  const films = Array.from({ length: 24 }, (_, index) => ({
    ...snapshot.films[index % snapshot.films.length],
    id: 100000000 + index,
    title: (index < 2 ? 'CONTROL_TARGET ' : 'CONTROL_OTHER ') + index,
    description: 'Deterministic catalog control fixture.',
    genre: 'Драма',
    rating: 8,
    ratingCount: 1,
  }));
  await context.route('**/api/data', (route) =>
    route.fulfill({
      json: { ...snapshot, user: { ...snapshot.user, xp: 12655 }, films },
    }),
  );
  const page = await context.newPage(),
    errors = [],
    writes = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/action')
      writes.push(r.postDataJSON());
  });
  audit = await browserAudit(page, 'catalog-controls');
  await page.goto(base + '/catalog');
  await page.bringToFront();
  await waitForAppReady(page);
  const ring = page.locator('.back-top-progress');
  // The painted SVG dash offset must actually vary, not just a custom property.
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForFunction(
    () =>
      Number(
        document
          .querySelector('.back-top-progress')
          ?.getAttribute('stroke-dashoffset'),
      ) > 99,
  );
  await page.evaluate(() =>
    scrollTo({
      top: (document.documentElement.scrollHeight - innerHeight) * 0.5,
      behavior: 'instant',
    }),
  );
  await page.waitForFunction(() => {
    const node = document.querySelector('.back-top-progress');
    const offset = parseFloat(getComputedStyle(node).strokeDashoffset);
    return offset > 45 && offset < 55;
  });
  const half = Number(await ring.getAttribute('stroke-dashoffset'));
  assert(half > 45 && half < 55);
  await page.evaluate(() =>
    scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: 'instant',
    }),
  );
  await page.waitForFunction(
    () =>
      parseFloat(
        getComputedStyle(document.querySelector('.back-top-progress'))
          .strokeDashoffset,
      ) < 1,
  );
  await page.getByRole('button', { name: 'Наверх', exact: true }).click();
  await page.waitForFunction(() => scrollY < 2);
  assert(Number(await ring.getAttribute('stroke-dashoffset')) > 99);
  // XP rail is inset inside the rounded header, not clipped together with popovers.
  for (const width of [320, 390, 760, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const geometry = await page.locator('.hud-xp-rail').evaluate((node) => {
      const h = node.closest('.topbar').getBoundingClientRect(),
        r = node.getBoundingClientRect();
      return {
        left: r.left - h.left,
        right: h.right - r.right,
        bottom: h.bottom - r.bottom,
        overflow: getComputedStyle(node.closest('.topbar')).overflow,
      };
    });
    assert(
      geometry.left >= 15 && geometry.right >= 15,
      JSON.stringify({ width, geometry }),
    );
    assert(geometry.bottom >= 0);
    assert(!['hidden', 'clip'].includes(geometry.overflow));
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  const query = page.getByRole('textbox', {
    name: 'Поиск в каталоге',
    exact: true,
  });
  await query.fill('CONTROL_TARGET');
  const screening = page.locator('.catalog-screening');
  await screening.waitFor();
  const toggle = screening.getByRole('button', {
    name: 'Кинорулетка · из этой выборки',
    exact: true,
  });
  await toggle.click();
  const inline = screening.getByRole('region', {
    name: 'Кинорулетка из текущей выборки',
    exact: true,
  });
  await inline.waitFor();
  assert.equal(
    await page.locator('dialog.cinema-roulette').count(),
    0,
    'Catalog roulette is inline, not the global dialog',
  );
  assert.match(await inline.innerText(), /В розыгрыше: 2/);
  for (const [label, action] of [
    ['Колесо', 'Вращать колесо'],
    ['Оракул', 'Спросить оракула'],
    ['Джекпот', 'Запустить барабаны'],
    ['Проектор', 'Включить проектор'],
  ]) {
    await inline.getByRole('button', { name: label, exact: true }).click();
    await inline.locator('.rr-spin').click();
    await inline.locator('.rr-result').waitFor();
    const winner = Number(
      await inline.locator('.rr-result').getAttribute('data-winner-id'),
    );
    assert([films[0].id, films[1].id].includes(winner), label);
    assert.match(
      await inline.locator('.rr-result h3').innerText(),
      /CONTROL_TARGET/,
    );
  }
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    for (const width of [320, 390, 760, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const label of ['Колесо', 'Оракул', 'Джекпот', 'Проектор']) {
        await inline.getByRole('button', { name: label, exact: true }).click();
        const bounds = await inline.evaluate((root) => ({
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          bad: [...root.querySelectorAll('button')]
            .filter((node) => {
              const r = node.getBoundingClientRect();
              return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1);
            })
            .map((node) => node.textContent),
        }));
        assert(!bounds.overflow, `${theme}/${width}/${label}`);
        assert.deepEqual(bounds.bad, [], `${theme}/${width}/${label}`);
      }
    }
  }
  if (process.env.CATALOG_CONTROLS_SCREENSHOTS === '1') {
    await mkdir('/tmp/mm-catalog-controls', { recursive: true });
    await page.evaluate(
      () => (document.documentElement.dataset.theme = 'dark'),
    );
    await page.setViewportSize({ width: 1440, height: 1100 });
    await screening.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: '/tmp/mm-catalog-controls/inline-desktop.png',
      animations: 'disabled',
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await inline.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: '/tmp/mm-catalog-controls/inline-mobile.png',
      animations: 'disabled',
    });
  }
  // A changed filter unmounts the old draw instead of keeping an ineligible result.
  await query.fill('CONTROL_OTHER');
  await page.locator('.catalog-roulette').waitFor({ state: 'detached' });
  await screening
    .getByRole('button', { name: 'Кинорулетка · из этой выборки', exact: true })
    .click();
  await inline.waitFor();
  assert.match(await inline.innerText(), /В розыгрыше: 22/);
  assert.equal(await inline.locator('.rr-result').count(), 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await inline.getByRole('button', { name: 'Колесо', exact: true }).click();
  await inline.locator('.rr-spin').click();
  await inline
    .getByRole('button', { name: 'Пропустить анимацию', exact: true })
    .waitFor();
  await screening
    .getByRole('button', { name: 'Скрыть рулетку', exact: true })
    .click();
  assert.equal(await inline.count(), 0);
  await page.waitForTimeout(3900);
  assert.equal(await inline.count(), 0, 'Collapsing cancels the stage timer');
  assert.deepEqual(
    writes,
    [],
    'Spinning does not mark watched, award XP or charge popcorn',
  );
  assert.deepEqual(errors, []);
  await audit.finish();
  console.log(
    'PASS catalog controls: SVG progress top/half/bottom and rewind, inset XP rail, actual inline roulette from filtered titles, four shared styles ×5 themes ×4 widths, filter invalidation and animation cleanup; no action writes.',
  );
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  await browser.close();
  if (userId) await db.query('delete from mg_users where id=$1', [userId]);
  await db.end();
}
