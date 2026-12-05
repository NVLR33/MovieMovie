// Real API + UI birthday regression. Disposable, marker-guarded local database only.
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
const users = [],
  contexts = [];
let audit;
try {
  const makeUser = async (prefix) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    });
    contexts.push(context);
    await context.addInitScript(() => {
      localStorage.setItem('mg_season_mode', 'off');
      localStorage.setItem('mg_ambient_canvas', 'false');
    });
    const stamp = Date.now() + users.length;
    const response = await context.request.post(base + '/api/auth', {
      data: {
        action: 'register',
        username: `${prefix}${stamp}`,
        email: `${prefix}-${stamp}@example.test`,
        password: 'isolated-birthday-password',
      },
    });
    assert.equal(response.status(), 200);
    const user = (await response.json()).user;
    users.push(user.id);
    return { context, user };
  };
  const owner = await makeUser('Birthday'),
    friend = await makeUser('BdayFriend'),
    pending = await makeUser('BdayPending'),
    stranger = await makeUser('BdayOther');
  const guest = await browser.newContext();
  contexts.push(guest);
  const get = async (context, path = '') => {
    const response = await context.request.get(base + '/api/birthdays' + path);
    assert.equal(response.status(), 200);
    assert.match(response.headers()['cache-control'], /private.*no-store/);
    return response.json();
  };
  const post = async (context, body) =>
    context.request.post(base + '/api/birthdays', { data: body });
  assert.equal(
    (await guest.request.get(base + '/api/birthdays')).status(),
    401,
  );
  assert.equal((await post(guest, { action: 'claim' })).status(), 401);
  assert.equal((await get(owner.context)).settings.day, null);
  await db.query(
    "insert into mg_friendships(from_id,to_id,status) values($1,$2,'accepted'),($3,$1,'pending')",
    [owner.user.id, friend.user.id, pending.user.id],
  );
  const now = new Date(),
    day = now.getUTCDate(),
    month = now.getUTCMonth() + 1,
    year = now.getUTCFullYear();
  const settings = {
    action: 'save',
    day,
    month,
    visibility: 'hidden',
    calendar: false,
    timezone: 'UTC',
    festive: true,
  };
  assert.equal(
    (await post(owner.context, { ...settings, day: 31, month: 2 })).status(),
    400,
  );
  assert.equal(
    (
      await post(owner.context, { ...settings, timezone: 'not/a/zone' })
    ).status(),
    400,
  );
  assert.equal((await post(owner.context, settings)).status(), 200);
  assert.equal((await get(guest, `?userId=${owner.user.id}`)).birthday, null);
  assert.equal(
    (await get(friend.context, `?userId=${owner.user.id}`)).birthday,
    null,
  );
  assert(
    !(await get(stranger.context, `?mode=calendar&month=${month}`)).people.some(
      (p) => p.id === owner.user.id,
    ),
  );
  // Month-only consent is independent of exact-date visibility; the actual response omits the day entirely.
  assert.equal(
    (await post(owner.context, { ...settings, calendar: true })).status(),
    200,
  );
  const calendar = await get(stranger.context, `?mode=calendar&month=${month}`),
    listed = calendar.people.find((p) => p.id === owner.user.id);
  assert(listed);
  assert.deepEqual(Object.keys(listed).sort(), ['avatar', 'id', 'username']);
  assert(
    !(await get(friend.context, '?mode=upcoming')).people.some(
      (p) => p.id === owner.user.id,
    ),
  );
  assert.equal(
    (
      await post(owner.context, {
        ...settings,
        calendar: true,
        visibility: 'friends',
      })
    ).status(),
    200,
  );
  assert.deepEqual(
    (await get(friend.context, `?userId=${owner.user.id}`)).birthday,
    { day, month },
  );
  for (const ctx of [pending.context, stranger.context, guest])
    assert.equal((await get(ctx, `?userId=${owner.user.id}`)).birthday, null);
  const upcoming = (await get(friend.context, '?mode=upcoming')).people.find(
    (p) => p.id === owner.user.id,
  );
  assert(upcoming);
  assert.equal(upcoming.days, 0);
  assert(
    !(await get(pending.context, '?mode=upcoming')).people.some(
      (p) => p.id === owner.user.id,
    ),
  );
  assert.equal(
    (
      await post(owner.context, {
        ...settings,
        calendar: true,
        visibility: 'all',
      })
    ).status(),
    200,
  );
  assert.deepEqual((await get(guest, `?userId=${owner.user.id}`)).birthday, {
    day,
    month,
  });
  // No birthday is ever merged into generic public profile/community/user serialization.
  const profile = await (
    await stranger.context.request.get(
      base + `/api/profile?id=${owner.user.id}`,
    )
  ).json();
  assert(!Object.keys(profile.user || {}).some((key) => /birth/i.test(key)));
  const changed = await post(owner.context, {
    ...settings,
    day: day === 1 ? 2 : 1,
  });
  assert.equal(changed.status(), 409);
  // Fixture favorite for the private greeting card; no invented watches or XP.
  const film = (
    await db.query('select id,title from mg_movies order by id limit 1')
  ).rows[0];
  assert(film);
  await db.query('insert into mg_favorites(user_id,movie_id)values($1,$2)', [
    owner.user.id,
    film.id,
  ]);
  const page = await owner.context.newPage();
  audit = await browserAudit(page, 'birthday-experience');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/profile?section=birthday');
  await page.bringToFront();
  await waitForAppReady(page);
  const card = page.getByRole('dialog', { name: /С днём рождения/ });
  await card.waitFor();
  assert.match(await card.innerText(), new RegExp(owner.user.username));
  assert.equal(
    await card.locator('.birthday-filmstrip .material-cover').count(),
    1,
  );
  assert.equal(
    await page.locator('body').getAttribute('data-birthday'),
    'true',
  );
  // All concurrent claims use the authenticated owner and server-owned amount/year.
  // Replay HTTP requests here; real concurrent transactions are covered in test:birthdays.
  for (let i = 0; i < 6; i++) {
    const response = await post(owner.context, {
      action: 'claim',
      userId: stranger.user.id,
      year: 1900,
      popcorn: 999999,
      amount: 999999,
    });
    assert.equal(response.status(), 200);
  }
  await card
    .getByRole('button', { name: 'Забрать подарок', exact: true })
    .click();
  await card
    .getByRole('button', { name: 'Подарок получен', exact: true })
    .waitFor();
  const wallet = (
    await db.query(
      'select balance,experience,adopted_at from mg_cinema_pets where user_id=$1',
      [owner.user.id],
    )
  ).rows[0];
  assert.equal(wallet.balance, 100);
  assert.equal(wallet.experience, 0);
  assert.equal(wallet.adopted_at, null);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from mg_popcorn_ledger where user_id=$1 and kind='birthday'",
        [owner.user.id],
      )
    ).rows[0].n,
    1,
  );
  assert.deepEqual((await get(owner.context)).awards, [year]);
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'detached' });
  assert((await get(owner.context)).seen);
  await page.reload();
  await waitForAppReady(page);
  await page.locator('.birthday-settings').waitFor();
  assert.equal(
    await card.count(),
    0,
    'Dismissed card does not reopen on reload',
  );
  assert.match(
    await page.locator('.birthday-awards').innerText(),
    /Звезда своего сезона/,
  );
  await page
    .getByRole('button', { name: 'Открыть поздравление', exact: true })
    .click();
  await card.waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  if (process.env.BIRTHDAY_SCREENSHOTS === '1') {
    await mkdir('/tmp/mm-birthday-screenshots', { recursive: true });
    await page.screenshot({
      path: '/tmp/mm-birthday-screenshots/card-mobile.png',
      animations: 'disabled',
    });
  }
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'detached' });
  // Settings and the month-only futuristic calendar stay usable across site themes and widths.
  for (const width of [320, 390, 760, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert(
      await page
        .locator('.birthday-settings')
        .evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      `settings ${width}`,
    );
  }
  await page.goto(base + '/birthdays');
  await page.bringToFront();
  await waitForAppReady(page);
  await page.getByRole('group', { name: 'Месяц именинников' }).waitFor();
  const targetMonthButton = page
    .locator('.birthday-months button')
    .nth(month - 1);
  await targetMonthButton.click();
  await page.locator('.birthday-month-stage[aria-busy=false]').waitFor();
  assert.match(
    await page.locator('.birthday-month-stage').innerText(),
    new RegExp(owner.user.username),
  );
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    for (const width of [320, 390, 760, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      const issues = await page
        .locator('.birthday-calendar')
        .evaluate((root) => ({
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          bad: [...root.querySelectorAll('button,a')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1);
            })
            .map((e) => e.textContent),
        }));
      assert(!issues.overflow, `${theme}/${width}`);
      assert.deepEqual(issues.bad, []);
    }
  }
  if (process.env.BIRTHDAY_SCREENSHOTS === '1') {
    await page.evaluate(
      () => (document.documentElement.dataset.theme = 'dark'),
    );
    await page.screenshot({
      path: '/tmp/mm-birthday-screenshots/calendar-desktop.png',
      animations: 'disabled',
    });
  }
  // Empty/failure/retry paths and stale month responses.
  let fail = true;
  await page.route('**/api/birthdays?mode=calendar&**', async (route) => {
    if (fail) {
      fail = false;
      await route.fulfill({
        status: 503,
        json: { error: 'Тестовая ошибка календаря' },
      });
    } else await route.continue();
  });
  await page
    .locator('.birthday-months button')
    .nth(month === 12 ? 0 : month)
    .click();
  await page
    .getByRole('alert')
    .filter({ hasText: 'Тестовая ошибка календаря' })
    .waitFor();
  await page
    .getByRole('button', { name: 'Повторить загрузку', exact: true })
    .click();
  await page.locator('.birthday-month-stage[aria-busy=false]').waitFor();
  await page.unroute('**/api/birthdays?mode=calendar&**');
  await page.goto(base + '/profile?section=birthday');
  await page.bringToFront();
  await waitForAppReady(page);
  const form = page.getByRole('region', { name: 'Настройки дня рождения' });
  await form
    .getByLabel('Праздничное оформление и открытка при входе', { exact: false })
    .uncheck();
  const saved = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === '/api/birthdays' &&
      r.request().method() === 'POST',
  );
  await form
    .getByRole('button', { name: 'Сохранить день рождения', exact: true })
    .click();
  assert.equal((await saved).status(), 200);
  await form
    .getByRole('status')
    .filter({ hasText: 'Настройки сохранены.' })
    .waitFor();
  assert.equal((await get(owner.context)).settings.festive, false);
  assert.equal(await page.locator('body').getAttribute('data-birthday'), null);
  assert.equal(await page.locator('.birthday-orbit-trim').count(), 0);
  const guestPage = await guest.newPage();
  await guestPage.goto(base + '/birthdays');
  await guestPage
    .getByRole('button', { name: 'Войти или зарегистрироваться', exact: true })
    .waitFor();
  assert.equal(await guestPage.locator('.birthday-calendar').count(), 0);
  await guestPage.close();
  await page.bringToFront();
  // Clearing removes discovery immediately and cannot bypass the edit cooldown or gift deduplication.
  assert.equal(
    (
      await post(owner.context, {
        ...settings,
        day: null,
        month: null,
        calendar: false,
      })
    ).status(),
    200,
  );
  assert(
    !(await get(stranger.context, `?mode=calendar&month=${month}`)).people.some(
      (p) => p.id === owner.user.id,
    ),
  );
  assert.equal(
    (await get(friend.context, `?userId=${owner.user.id}`)).birthday,
    null,
  );
  assert.equal((await post(owner.context, settings)).status(), 409);
  assert.equal((await post(owner.context, { action: 'claim' })).status(), 409);
  assert.equal(
    (
      await db.query('select balance from mg_cinema_pets where user_id=$1', [
        owner.user.id,
      ])
    ).rows[0].balance,
    100,
  );
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_watches where user_id=any($1::int[])',
        [users],
      )
    ).rows[0].n,
    0,
  );
  assert.deepEqual(errors, []);
  await audit.finish();
  audit = undefined;
  console.log(
    'PASS birthdays: hidden/friends/all and separate month consent, accepted friendship only, no public-user leakage, annual gift replays and badge with no adoption/XP, private favorite card, dismissal/reopen, 5 themes ×4 widths, calendar retry, removal/cooldown and guest guards.',
  );
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  await browser.close();
  for (const table of [
    'mg_favorites',
    'mg_friendships',
    'mg_notifications',
    'mg_hidden_achievement_awards',
    'mg_hidden_achievement_events',
  ]) {
    if (table === 'mg_friendships')
      await db.query(
        'delete from mg_friendships where from_id=any($1::int[]) or to_id=any($1::int[])',
        [users],
      );
    else if (table === 'mg_notifications')
      await db.query(
        'delete from mg_notifications where user_id=any($1::int[]) or actor_id=any($1::int[])',
        [users],
      );
    else
      await db.query(`delete from ${table} where user_id=any($1::int[])`, [
        users,
      ]);
  }
  await db.query('delete from mg_users where id=any($1::int[])', [users]);
  await db.end();
}
