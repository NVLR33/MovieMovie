// Real public entry + isolated disposable authenticated account. Demo clicks must never mutate it.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { Client } from 'pg';
import { browserAudit, waitForAppReady } from '../support/browser-audit-support.mjs';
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
let audit, userId;
const shots = '/tmp/mm-welcome-screenshots';
await mkdir(shots, { recursive: true });
try {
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
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.url().includes('/api/') && r.method() === 'POST')
      writes.push(r.url());
  });
  audit = await browserAudit(page, 'welcome');
  const open = async (path) => {
    await page.goto(base + path);
    await waitForAppReady(page);
  };
  audit.stage('guest server entry and optional interactive journey');
  const response = await page.goto(base + '/');
  assert(
    (await response.text()).includes('class="guest-welcome"'),
    'Guest receives the welcome in server HTML',
  );
  await waitForAppReady(page);
  const welcome = page.locator('.guest-welcome');
  await welcome.waitFor();
  assert.equal(new URL(page.url()).pathname, '/');
  assert.equal(await page.locator('.auth-modal,dialog[open]').count(), 0);
  await welcome.getByRole('link', { name: 'Небольшое путешествие' }).click();
  await page.getByRole('tab', { name: /Оставить след/ }).click();
  await page
    .getByRole('button', { name: 'Отложить в примере', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Отметить просмотр в примере', exact: true })
    .click();
  assert.match(
    await page.locator('.welcome-diary-feedback').innerText(),
    /Первая запись/,
  );
  await page
    .getByRole('button', { name: 'Просмотр отмечен в примере', exact: true })
    .click();
  await page.getByRole('tab', { name: /Увидеть прогресс/ }).click();
  await page.getByRole('button', { name: 'Игрок', exact: true }).click();
  assert.equal(
    await page.locator('.welcome-path-preview a').getAttribute('href'),
    '/games',
  );
  await page.getByRole('tab', { name: /Найти своих/ }).click();
  await page
    .getByRole('button', { name: 'Разные взгляды', exact: true })
    .click();
  assert.match(
    await page.locator('.welcome-connection-description').innerText(),
    /единственной правильной/,
  );
  assert.equal(
    await page.locator('.welcome-journey-count b').innerText(),
    '04',
  );
  await page.getByRole('tab', { name: /Найти своих/ }).focus();
  await page.keyboard.press('Home');
  assert.equal(
    await page
      .getByRole('tab', { name: /Найти своё/ })
      .getAttribute('aria-selected'),
    'true',
  );
  await page.keyboard.press('ArrowRight');
  assert.equal(
    await page
      .getByRole('tab', { name: /Оставить след/ })
      .getAttribute('aria-selected'),
    'true',
  );
  assert.equal(await page.getByRole('tabpanel').count(), 1);
  assert.deepEqual(
    writes,
    [],
    'Demos never POST auth/action/pet or award rewards',
  );
  await open('/welcome');
  assert.equal(
    await page.locator('.welcome-journey-count b').innerText(),
    '04',
  );
  await page.getByRole('button', { name: 'Удивиться', exact: true }).click();
  assert.equal(
    await page.locator('.welcome-demo-playground > a').getAttribute('href'),
    '/catalog?mood=mind',
  );
  await page.locator('.welcome-demo-playground > a').click();
  await page.locator('.catalog-workspace').waitFor();
  assert.equal(await welcome.count(), 0);
  assert.equal(new URL(page.url()).searchParams.get('mood'), 'mind');
  assert.equal(
    await page.locator('.site-journey-hint').count(),
    0,
    'Hints are opt-in',
  );
  audit.stage(
    'persistent opt-in contextual hints, no overlays or forced navigation',
  );
  await open('/welcome');
  await page
    .getByRole('button', { name: 'Включить подсказки', exact: true })
    .click();
  await welcome
    .getByRole('link', { name: 'Сразу в каталог', exact: true })
    .click();
  await page.locator('.site-journey-hint').waitFor();
  assert.equal(
    await page
      .locator('.site-journey-hint')
      .evaluate((el) => getComputedStyle(el).position),
    'static',
  );
  await page
    .getByRole('button', { name: 'Скрыть эту подсказку', exact: true })
    .click();
  await open('/catalog');
  assert.equal(await page.locator('.site-journey-hint').count(), 0);
  await open('/world');
  await page.locator('.site-journey-hint').waitFor();
  await page
    .getByRole('button', { name: 'Выключить подсказки', exact: true })
    .click();
  await open('/catalog');
  assert.equal(await page.locator('.site-journey-hint').count(), 0);
  await page.locator('.shell-welcome-link').click();
  await welcome.waitFor();
  await welcome
    .getByRole('link', { name: 'Пока просто осмотрюсь', exact: true })
    .click();
  await page.locator('.spotlight-stage').waitFor();
  assert.equal(new URL(page.url()).pathname, '/discover');
  await open('/welcome');
  await welcome
    .getByRole('button', { name: 'Войти и начать', exact: true })
    .click();
  await page.locator('.auth-modal[open]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.auth-modal').waitFor({ state: 'detached' });
  assert(
    await welcome
      .getByRole('button', { name: 'Войти и начать', exact: true })
      .evaluate((el) => el === document.activeElement),
  );
  assert.deepEqual(writes, []);
  audit.stage('five themes and responsive demo panels');
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      theme,
    );
    for (const width of [320, 360, 390, 600, 760, 900, 1182, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const name of [
        'Найти своё',
        'Оставить след',
        'Увидеть прогресс',
        'Найти своих',
      ]) {
        await page.getByRole('tab', { name: new RegExp(name) }).click();
        const issues = await welcome.evaluate((root) => {
          const out = [];
          if (document.documentElement.scrollWidth > innerWidth + 1)
            out.push('page overflow');
          for (const el of root.querySelectorAll(
            'button,a,.welcome-demo-playground,.welcome-feature,h1,h2',
          )) {
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.left < 0 || r.right > innerWidth + 1)
              out.push('outside ' + el.className);
            if (el.scrollWidth > el.clientWidth + 2)
              out.push('clipped ' + el.className);
          }
          return out;
        });
        assert.deepEqual(issues, [], `${theme}/${width}/${name}`);
      }
      if (['dark', 'light'].includes(theme) && [390, 1440].includes(width)) {
        await page.getByRole('tab', { name: /Найти своё/ }).click();
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({
          path: `${shots}/welcome-${theme}-${width}.png`,
          fullPage: true,
          animations: 'disabled',
          timeout: 90000,
        });
      }
    }
  }
  assert.equal(
    await welcome.evaluate((root) =>
      [...root.querySelectorAll('*')].some(
        (el) => getComputedStyle(el).animationName !== 'none',
      ),
    ),
    false,
    'Reduced motion has no welcome animations',
  );
  audit.stage(
    'authenticated first response, no welcome flash, replay and no account mutations',
  );
  const member = await browser.newContext(),
    stamp = Date.now();
  const signup = await member.request.post(base + '/api/auth', {
    data: {
      action: 'register',
      email: `welcome-${stamp}@example.test`,
      username: 'Journey' + stamp,
      password: 'isolated-welcome-password',
    },
  });
  assert.equal(signup.status(), 200);
  userId = (await signup.json()).user.id;
  const before = await (await member.request.get(base + '/api/data')).json();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await member.route('**/api/data', async (route) => {
    await gate;
    await route.continue();
  });
  const signed = await member.newPage();
  signed.on('pageerror', (e) => errors.push(e.message));
  await signed.addInitScript(() => {
    window.__welcomeFlash = false;
    new MutationObserver(() => {
      if (document.querySelector('.guest-welcome'))
        window.__welcomeFlash = true;
    }).observe(document, { childList: true, subtree: true });
  });
  const html = await signed.goto(base + '/');
  assert(!(await html.text()).includes('class="guest-welcome"'));
  await signed.locator('.welcome-session-loading').waitFor();
  assert.equal(await signed.locator('.guest-welcome').count(), 0);
  release();
  await waitForAppReady(signed);
  await signed.locator('.spotlight-stage').waitFor();
  assert.equal(await signed.evaluate(() => window.__welcomeFlash), false);
  await member.unroute('**/api/data');
  await member.route('**/api/data', (route) =>
    route.fulfill({ status: 503, json: { error: 'temporary' } }),
  );
  await signed.goto(base + '/');
  await signed
    .getByRole('button', { name: 'Повторить загрузку главной', exact: true })
    .waitFor();
  assert.equal(
    await signed.locator('.guest-welcome').count(),
    0,
    'A failed member snapshot is not a guest session',
  );
  await member.unroute('**/api/data');
  await signed
    .getByRole('button', { name: 'Повторить загрузку главной', exact: true })
    .click();
  await signed.locator('.spotlight-stage').waitFor();
  await signed.goto(base + '/welcome');
  await signed.locator('.guest-welcome').waitFor();
  await signed.getByRole('tab', { name: /Оставить след/ }).click();
  await signed
    .getByRole('button', { name: 'Отметить просмотр в примере', exact: true })
    .click();
  const after = await (await member.request.get(base + '/api/data')).json();
  for (const key of ['watches', 'ratings', 'bookmarks', 'favoriteIds'])
    assert.deepEqual(after[key], before[key], key);
  assert.equal(after.user.xp, before.user.xp);
  await member.request.post(base + '/api/auth', { data: { action: 'logout' } });
  await signed.goto(base + '/');
  await signed.locator('.guest-welcome').waitFor();
  await member.close();
  audit.stage('blocked storage fallback and deep-link access');
  const restricted = await browser.newContext();
  await restricted.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw Error('storage blocked');
    };
    Storage.prototype.setItem = () => {
      throw Error('storage blocked');
    };
  });
  const privatePage = await restricted.newPage();
  privatePage.on('pageerror', (e) => errors.push(e.message));
  await privatePage.goto(base + '/welcome');
  await privatePage.getByRole('tab', { name: /Оставить след/ }).click();
  await privatePage
    .getByRole('button', { name: 'Отметить просмотр в примере', exact: true })
    .click();
  await privatePage
    .getByRole('button', { name: 'Включить подсказки', exact: true })
    .click();
  await privatePage
    .getByRole('link', { name: 'Сразу в каталог', exact: true })
    .click();
  await privatePage.locator('.site-journey-hint').waitFor();
  await restricted.close();
  assert.deepEqual(errors, []);
  await audit.finish();
  console.log(
    'PASS welcome: guest SSR/member no-flash; four interactive demo chapters/no action or XP mutations; real mood links/skip/discover/replay/auth; opt-in in-flow hints/dismiss/disable/persistence; blocked storage; keyboard/focus/reduced motion; 5 themes ×9 widths ×4 panels. Screenshots ' +
      shots,
  );
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  await browser.close();
  if (userId) {
    await db.query(
      'delete from mg_notifications where user_id=$1 or actor_id=$1',
      [userId],
    );
    await db.query('delete from mg_users where id=$1', [userId]);
  }
  await db.end();
}
