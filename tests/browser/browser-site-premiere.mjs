// Real off-day API/archive + UI interactions. Holiday snapshots are mocked ONLY in the
// browser: production has no clock override; actual date gates/rewards use test:premiere.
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
const contexts = [],
  users = [],
  movies = [];
let audit;
try {
  const owner = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  });
  contexts.push(owner);
  await owner.addInitScript(() => {
    localStorage.setItem('mg_season_mode', 'off');
    localStorage.setItem('mg_ambient_canvas', 'false');
  });
  const stamp = Date.now(),
    response = await owner.request.post(base + '/api/auth', {
      data: {
        action: 'register',
        username: `Premiere${stamp}`,
        email: `premiere-${stamp}@example.test`,
        password: 'isolated-premiere-password',
      },
    });
  assert.equal(response.status(), 200);
  const user = (await response.json()).user;
  users.push(user.id);
  const film = (
    await db.query(
      "insert into mg_movies(title,description,category,genre,year,duration,poster)values($1,'Fixture','Фильм','Драма',2025,90,'') returning id,title,poster",
      [`Premiere Film ${stamp}`],
    )
  ).rows[0];
  movies.push(film.id);
  const realResponse = await owner.request.get(base + '/api/site-premiere');
  assert.equal(realResponse.status(), 200);
  assert.match(realResponse.headers()['cache-control'], /private.*no-store/);
  const real = await realResponse.json(),
    year = real.year;
  await db.query(
    'insert into mg_premiere_capsule(user_id,year,movie_id,message)values($1,$2,$3,$4)',
    [
      user.id,
      year - 1,
      film.id,
      'Настоящая архивная записка для будущих зрителей.',
    ],
  );
  await db.query('insert into mg_premiere_awards(user_id,year)values($1,$2)', [
    user.id,
    year - 1,
  ]);
  const page = await owner.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  audit = await browserAudit(page, 'site-premiere');
  await page.goto(base + '/premiere');
  await page.bringToFront();
  await waitForAppReady(page);
  await page.locator('.premiere-hero').waitFor();
  if (!real.active) {
    assert.equal(
      (
        await owner.request.post(base + '/api/site-premiere', {
          data: { action: 'claim', date: `${year}-09-30` },
        })
      ).status(),
      409,
    );
    assert.equal(await page.locator('.premiere-recommendation').count(), 0);
  }
  await page.getByLabel('Год капсулы').selectOption(String(year - 1));
  await page
    .locator('.premiere-entry')
    .filter({ hasText: film.title })
    .waitFor();
  assert.match(
    await page.locator('.premiere-entry').innerText(),
    /Настоящая архивная записка/,
  );
  // Archive deletion works on a non-holiday too; it never revokes the gift badge.
  await page
    .getByRole('button', { name: 'Удалить свою запись', exact: true })
    .click();
  await page.getByRole('button', { name: 'Да, удалить', exact: true }).click();
  await page.locator('.premiere-empty').waitFor();
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_premiere_capsule where user_id=$1',
        [user.id],
      )
    ).rows[0].n,
    0,
  );
  // Deterministic festive UI without adding a production/test-only clock API.
  let state = {
      ...real,
      active: true,
      seen: false,
      festive: true,
      claimed: false,
      awards: [year - 1],
      years: [year, year - 1],
    },
    mine = null,
    failFeed = false;
  const posts = [];
  await page.route('**/api/site-premiere**', async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (request.method() === 'POST') {
      const body = request.postDataJSON();
      posts.push(body);
      if (body.action === 'dismiss') state = { ...state, seen: true };
      if (body.action === 'preferences')
        state = { ...state, festive: body.festive };
      if (body.action === 'claim')
        state = { ...state, claimed: true, awards: [year, year - 1] };
      if (body.action === 'recommend')
        mine = {
          id: 123456789,
          year,
          message: body.message,
          userId: user.id,
          username: user.username,
          movieId: film.id,
          title: film.title,
          poster: '',
        };
      return route.fulfill({ json: state });
    }
    if (url.searchParams.get('mode') === 'capsule') {
      if (failFeed) {
        failFeed = false;
        return route.fulfill({
          status: 503,
          json: { error: 'Тестовая ошибка капсулы' },
        });
      }
      return route.fulfill({
        json: { entries: mine ? [mine] : [], mine, nextCursor: null },
      });
    }
    return route.fulfill({ json: state });
  });
  await page.reload();
  await waitForAppReady(page);
  const dialog = page.getByRole('dialog', { name: /Сегодня день рождения/ });
  await dialog.waitFor();
  assert.match(await dialog.innerText(), /полчаса выбираем фильм/);
  assert.match(await dialog.innerText(), /moviemovie/);
  await page.setViewportSize({ width: 320, height: 720 });
  assert(
    await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
  );
  await dialog
    .getByRole('button', { name: 'Продолжить просмотр', exact: true })
    .focus();
  await page.keyboard.press('Tab');
  assert.equal(
    await page.evaluate(() =>
      document.activeElement?.getAttribute('aria-label'),
    ),
    'Закрыть приглашение',
  );
  if (process.env.PREMIERE_SCREENSHOTS === '1') {
    await mkdir('/tmp/mm-premiere-screenshots', { recursive: true });
    await page.screenshot({
      path: '/tmp/mm-premiere-screenshots/invitation-mobile.png',
      animations: 'disabled',
    });
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert(posts.some((body) => body.action === 'dismiss'));
  await page.reload();
  await waitForAppReady(page);
  await page.locator('.premiere-hero').waitFor();
  assert.equal(await dialog.count(), 0);
  await page
    .getByRole('button', { name: 'Забрать подарок', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Подарок получен', exact: true })
    .waitFor();
  assert.equal(posts.filter((body) => body.action === 'claim').length, 1);
  const form = page.getByRole('form', { name: 'Моя рекомендация в капсулу' });
  await form.waitFor();
  await form.getByLabel('Найти фильм или сериал').fill('Premiere Film');
  await form.getByRole('button', { name: film.title, exact: true }).click();
  await form
    .getByLabel('Почему стоит посмотреть')
    .fill('Эту историю хочется передать дальше. Без спойлеров!');
  await form.getByRole('checkbox').check();
  await form
    .getByRole('button', { name: 'Оставить в капсуле', exact: true })
    .click();
  await page.locator('.premiere-entry').waitFor();
  assert.match(
    await page.locator('.premiere-entry').innerText(),
    /Без спойлеров!/,
  );
  assert.equal(posts.filter((body) => body.action === 'recommend').length, 1);
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    for (const width of [320, 390, 760, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      const issues = await page.locator('.premiere-page').evaluate((root) => ({
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        bad: [...root.querySelectorAll('button,input,textarea,select')]
          .filter((node) => {
            const r = node.getBoundingClientRect();
            return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1);
          })
          .map((node) => node.textContent),
      }));
      assert(!issues.overflow, `${theme}/${width}`);
      assert.deepEqual(issues.bad, [], `${theme}/${width}`);
    }
  }
  if (process.env.PREMIERE_SCREENSHOTS === '1') {
    await page.evaluate(
      () => (document.documentElement.dataset.theme = 'dark'),
    );
    await page.screenshot({
      path: '/tmp/mm-premiere-screenshots/capsule-desktop.png',
      animations: 'disabled',
      fullPage: true,
    });
  }
  await page
    .getByRole('button', {
      name: 'Выключить праздничное оформление',
      exact: true,
    })
    .click();
  await page
    .getByRole('button', {
      name: 'Включить праздничное оформление',
      exact: true,
    })
    .waitFor();
  assert.equal(await page.locator('body').getAttribute('data-premiere'), null);
  assert.equal(await page.locator('.premiere-lights').count(), 0);
  failFeed = true;
  await page.getByLabel('Год капсулы').selectOption(String(year - 1));
  await page
    .getByRole('alert')
    .filter({ hasText: 'Тестовая ошибка капсулы' })
    .waitFor();
  await page
    .getByRole('button', { name: 'Повторить загрузку капсулы', exact: true })
    .click();
  await page.locator('.premiere-entry').waitFor();
  const guest = await browser.newContext();
  contexts.push(guest);
  const guestPage = await guest.newPage();
  await guestPage.goto(base + '/premiere');
  await guestPage.bringToFront();
  await waitForAppReady(guestPage);
  await guestPage
    .getByRole('button', { name: 'Войти за своим билетом', exact: true })
    .waitFor();
  assert.equal(await guestPage.locator('.premiere-recommendation').count(), 0);
  assert.equal(
    (
      await guest.request.post(base + '/api/site-premiere', {
        data: { action: 'claim' },
      })
    ).status(),
    401,
  );
  // If both birthdays coincide, the personal card gets the stage first.
  state = { ...state, festive: true, seen: false };
  const today = new Date();
  const birthdaySaved = await owner.request.post(base + '/api/birthdays', {
    data: {
      action: 'save',
      day: today.getUTCDate(),
      month: today.getUTCMonth() + 1,
      timezone: 'UTC',
      visibility: 'hidden',
      calendar: false,
      festive: true,
    },
  });
  assert.equal(birthdaySaved.status(), 200);
  await page.bringToFront();
  await page.reload();
  await waitForAppReady(page);
  const personalCard = page.getByRole('dialog', { name: /С днём рождения/ });
  await personalCard.waitFor();
  assert.equal(
    await dialog.count(),
    0,
    'Premiere waits for the private personal card',
  );
  await page.keyboard.press('Escape');
  await personalCard.waitFor({ state: 'detached' });
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  await audit.finish();
  console.log(
    'PASS site premiere browser: real off-day route gates, archive, own deletion and guest gate; deterministic holiday UI invitation/focus/dismissal, fixed gift control, recommendation consent, optout, retry, 5 themes ×4 widths.',
  );
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  for (const context of contexts) await context.close();
  await browser.close();
  if (users.length)
    await db.query('delete from mg_users where id=any($1::int[])', [users]);
  if (movies.length)
    await db.query('delete from mg_movies where id=any($1::int[])', [movies]);
  await db.end();
}
