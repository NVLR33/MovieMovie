// Real production app/API + disposable local DB for reminder, settings, profile routing,
// and login refresh. Browser-only mail snapshots exercise form UX without sending mail.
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
  users = [];
let audit;
try {
  const make = async (prefix) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    });
    contexts.push(context);
    await context.addInitScript(() => {
      localStorage.setItem('mg_season_mode', 'off');
      localStorage.setItem('mg_ambient_canvas', 'false');
    });
    const stamp = Date.now(),
      email = `backup-${prefix}-${stamp}@example.test`,
      password = 'isolated-backup-password';
    const response = await context.request.post(base + '/api/auth', {
      data: {
        action: 'register',
        email,
        password,
        username: `${prefix}${stamp}`,
      },
    });
    assert.equal(response.status(), 200);
    const user = (await response.json()).user;
    users.push(user.id);
    return { context, user, email, password };
  };
  const owner = await make('Backup'),
    telegram = await make('Telegram');
  const page = await owner.context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  audit = await browserAudit(page, 'account-methods');
  const initial = await owner.context.request.get(
    base + '/api/account-methods',
  );
  assert.equal(initial.status(), 200);
  assert.match(initial.headers()['cache-control'], /private.*no-store/);
  const actual = await initial.json();
  assert(actual.email);
  assert.equal(actual.telegram, false);
  assert(actual.needsBackup);
  // Navigating to security from an already mounted profile must select the right tab.
  await page.goto(base + '/profile');
  await page.bringToFront();
  await waitForAppReady(page);
  const reminder = page.getByRole('complementary', {
    name: 'Запасной способ входа',
  });
  await reminder.waitFor();
  await reminder
    .getByRole('button', { name: 'Настроить вход', exact: true })
    .click();
  await page
    .getByRole('heading', { name: 'Способы входа', exact: true })
    .waitFor();
  assert.match(page.url(), /section=security/);
  assert.match(
    await page.locator('.account-methods').innerText(),
    /Это не двухфакторная защита/,
  );
  assert.match(
    await page.locator('.account-methods').innerText(),
    new RegExp(owner.email.toLowerCase().replaceAll('.', '\\.')),
  );
  await reminder
    .getByRole('button', { name: 'Напомнить через 7 дней', exact: true })
    .click();
  await reminder.waitFor({ state: 'detached' });
  await page.reload();
  await waitForAppReady(page);
  await page.locator('.account-methods').waitFor();
  assert.equal(await reminder.count(), 0, 'Snooze survives reload');
  let stale = true;
  await page.route('**/api/account-methods', async (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: { ...actual, recent: !stale } });
    return route.continue();
  });
  await page.reload();
  await waitForAppReady(page);
  await page
    .getByRole('button', { name: 'Повторить вход', exact: true })
    .click();
  const auth = page.locator('.auth-modal');
  await auth.waitFor();
  await auth.getByLabel('Электронная почта', { exact: true }).fill(owner.email);
  await auth.getByLabel('Пароль', { exact: true }).fill(owner.password);
  stale = false;
  await auth.locator('.auth-submit').click();
  await auth.waitFor({ state: 'detached' });
  await page.locator('.account-methods-reauth').waitFor({ state: 'detached' });
  // A legacy Telegram-only profile never advertises its synthetic .local email as a backup.
  const tgId = String(Date.now());
  await db.query(
    "update mg_users set provider='telegram',provider_id=$2,telegram_id=$2,password_hash=null,email=$3 where id=$1",
    [telegram.user.id, tgId, `${tgId}@telegram.local`],
  );
  await db.query(
    "insert into mg_account_identities(user_id,provider,subject)values($1,'telegram',$2)",
    [telegram.user.id, tgId],
  );
  const tgSnapshot = await (
    await telegram.context.request.get(base + '/api/account-methods')
  ).json();
  assert.equal(tgSnapshot.email, null);
  assert.equal(tgSnapshot.telegram, true);
  assert(tgSnapshot.needsBackup);
  const tgPage = await telegram.context.newPage();
  tgPage.on('pageerror', (e) => errors.push(e.message));
  await tgPage.goto(base + '/profile?section=security');
  await tgPage.bringToFront();
  await waitForAppReady(tgPage);
  await tgPage.locator('.account-methods').waitFor();
  assert.match(
    await tgPage.locator('.account-backup-reminder').innerText(),
    /почту с паролем или Яндекс/,
  );
  assert(
    !/telegram\.local/.test(
      await tgPage.locator('.account-methods').innerText(),
    ),
  );
  await tgPage.route('**/api/account-methods', (route) =>
    route.fulfill({
      json: {
        ...tgSnapshot,
        telegram: false,
        yandex: true,
        recent: true,
        available: { telegram: false, yandex: false, email: false },
      },
    }),
  );
  await tgPage.reload();
  await waitForAppReady(tgPage);
  for (const name of ['Подключить Telegram', 'Подключить почту']) {
    const button = tgPage.getByRole('button', { name, exact: true });
    await button.waitFor();
    assert(
      await button.isDisabled(),
      `${name} stays visible but cannot falsely connect an unconfigured service`,
    );
    assert(await button.getAttribute('aria-describedby'));
  }
  assert.equal(
    await tgPage
      .getByRole('button', { name: 'Подключить Яндекс', exact: true })
      .count(),
    0,
    'Already connected Yandex needs no connect action',
  );
  assert.equal(await tgPage.locator('.account-method-unavailable').count(), 2);
  await tgPage.unroute('**/api/account-methods');
  await tgPage.route('**/api/account-methods', (route) =>
    route.fulfill({
      json: {
        ...tgSnapshot,
        recent: true,
        available: { telegram: false, yandex: false, email: false },
      },
    }),
  );
  await tgPage.reload();
  await waitForAppReady(tgPage);
  const unavailableYandex = tgPage.getByRole('button', {
    name: 'Подключить Яндекс',
    exact: true,
  });
  await unavailableYandex.waitFor();
  assert(await unavailableYandex.isDisabled());

  await tgPage.unroute('**/api/account-methods');
  // SMTP/provider proofs are mocked here only; actual one-use codes and password
  // login into the same ID are covered by the in-process account-methods suite.
  let state = {
      ...tgSnapshot,
      recent: true,
      available: { ...tgSnapshot.available, email: true, yandex: true },
    },
    sent = false,
    fail = true;
  const bodies = [];
  await tgPage.route('**/api/account-methods', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: state });
    const body = request.postDataJSON();
    bodies.push(body);
    if (body.action === 'email-request') {
      if (fail) {
        fail = false;
        return route.fulfill({
          status: 503,
          json: { error: 'Тестовая ошибка отправки письма' },
        });
      }
      sent = true;
    }
    if (body.action === 'email-confirm') {
      assert(sent);
      if (body.code !== '123456')
        return route.fulfill({
          status: 400,
          json: { error: 'Неверный код. Проверь письмо.' },
        });
      state = { ...state, email: 'confirmed@example.test', needsBackup: false };
    }
    return route.fulfill({ json: state });
  });
  await tgPage.reload();
  await waitForAppReady(tgPage);
  const form = tgPage.getByRole('form', {
    name: 'Привязать почту',
    exact: true,
  });
  await tgPage
    .getByRole('button', { name: 'Подключить почту', exact: true })
    .click();
  await form.waitFor();
  for (const width of [320, 390, 760, 1440]) {
    await tgPage.setViewportSize({ width, height: 1000 });
    assert(
      await form.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `email form ${width}`,
    );
  }
  await form
    .getByLabel('Почта', { exact: true })
    .fill('confirmed@example.test');
  await form
    .getByLabel('Новый пароль для moviemovie', { exact: true })
    .fill('new-backup-password');
  await form
    .getByRole('button', { name: 'Получить код на почту', exact: true })
    .click();
  await tgPage
    .getByRole('alert')
    .filter({ hasText: 'Тестовая ошибка отправки письма' })
    .waitFor();
  assert.equal(
    await form
      .getByLabel('Новый пароль для moviemovie', { exact: true })
      .inputValue(),
    '',
  );
  await form
    .getByLabel('Новый пароль для moviemovie', { exact: true })
    .fill('new-backup-password');
  await form
    .getByRole('button', { name: 'Получить код на почту', exact: true })
    .click();
  const confirmation = tgPage.getByRole('form', {
    name: 'Подтвердить почту',
    exact: true,
  });
  await confirmation.waitFor();
  await tgPage.reload();
  await waitForAppReady(tgPage);
  await tgPage
    .getByRole('button', { name: 'Подключить почту', exact: true })
    .click();
  await tgPage
    .getByRole('button', { name: 'У меня уже есть код', exact: true })
    .click();
  await confirmation.waitFor();
  assert.equal(
    await tgPage
      .getByLabel('Новый пароль для moviemovie', { exact: true })
      .inputValue(),
    '',
  );
  await confirmation
    .getByLabel('Код из письма', { exact: true })
    .fill('999999');
  await confirmation
    .getByRole('button', { name: 'Подтвердить почту', exact: true })
    .click();
  await tgPage.getByRole('alert').filter({ hasText: 'Неверный код' }).waitFor();
  await confirmation
    .getByLabel('Код из письма', { exact: true })
    .fill('123456');
  await confirmation
    .getByRole('button', { name: 'Подтвердить почту', exact: true })
    .click();
  await tgPage.getByText('Запасной вход готов', { exact: true }).waitFor();
  assert.equal(await tgPage.locator('.account-backup-reminder').count(), 0);
  assert.equal(await confirmation.count(), 0);
  assert.equal(
    bodies.filter((body) => body.action === 'email-confirm').length,
    2,
  );
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await tgPage.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    for (const width of [320, 390, 760, 1440]) {
      await tgPage.setViewportSize({ width, height: 1000 });
      const issues = await tgPage
        .locator('.account-methods')
        .evaluate((root) => ({
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          bad: [...root.querySelectorAll('button,input')]
            .filter((node) => {
              const r = node.getBoundingClientRect();
              return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1);
            })
            .map((node) => node.textContent),
        }));
      assert(!issues.overflow, `${theme}/${width}`);
      assert.deepEqual(issues.bad, []);
    }
  }
  if (process.env.ACCOUNT_METHODS_SCREENSHOTS === '1') {
    await mkdir('/tmp/mm-account-screenshots', { recursive: true });
    await tgPage.evaluate(
      () => (document.documentElement.dataset.theme = 'dark'),
    );
    await tgPage.screenshot({
      path: '/tmp/mm-account-screenshots/linked-desktop.png',
      animations: 'disabled',
    });
    await tgPage.setViewportSize({ width: 390, height: 844 });
    await tgPage.screenshot({
      path: '/tmp/mm-account-screenshots/linked-mobile.png',
      animations: 'disabled',
      fullPage: true,
    });
  }
  const guest = await browser.newContext();
  contexts.push(guest);
  assert.equal(
    (await guest.request.get(base + '/api/account-methods')).status(),
    401,
  );
  assert.equal(
    (
      await guest.request.post(base + '/api/account-methods', {
        data: { action: 'yandex' },
      })
    ).status(),
    401,
  );
  assert.deepEqual(errors, []);
  await audit.finish();
  console.log(
    'PASS backup methods browser: real private settings/guest gates, reminder and 7-day snooze, existing-profile deep-link and reauth refresh, Telegram-only synthetic-email handling; mocked mail form failure/code/connected UX, 5 themes ×4 widths.',
  );
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  for (const context of contexts) await context.close();
  await browser.close();
  if (users.length)
    await db.query('delete from mg_users where id=any($1::int[])', [users]);
  await db.end();
}
