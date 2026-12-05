// Production Next/browser regression. Local marker-guarded disposable DB only.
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
const capture = process.env.AUTH_SCREENSHOTS === '1',
  shots = '/tmp/mm-auth-screenshots',
  accounts = [];
if (capture) await mkdir(shots, { recursive: true });
let audit;
try {
  const seed = await browser.newContext(),
    context = await browser.newContext({
      viewport: { width: 1280, height: 1000 },
      reducedMotion: 'reduce',
    });
  await context.addInitScript(() => {
    localStorage.setItem('mg_season_mode', 'off');
    localStorage.setItem('mg_ambient_canvas', 'false');
  });
  const suffix = Date.now(),
    email = `auth-browser-${suffix}@example.test`,
    password = 'browser-auth-password';
  const registered = await seed.request.post(base + '/api/auth', {
    data: { action: 'register', email, password, username: `Auth${suffix}` },
  });
  assert.equal(registered.status(), 200);
  const account = (await registered.json()).user;
  accounts.push(account.id);
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  audit = await browserAudit(page, 'auth-studio');
  audit.stage('OAuth diagnostics and persistent error');
  await page.goto(base + '/?auth=schema');
  await waitForAppReady(page);
  const modal = page.locator('.auth-modal'),
    message = modal.getByRole('alert');
  await message.waitFor();
  assert((await message.innerText()).includes('SQL-миграции Supabase'));
  await page.waitForTimeout(4200);
  assert(
    await message.isVisible(),
    'Error must remain after the toast expires',
  );
  assert(await message.evaluate((node) => node === document.activeElement));
  for (const [reason, text] of [
    ['state', 'cookie'],
    ['constructor', 'Не удалось выполнить вход'],
  ]) {
    await page.goto(base + '/?auth=' + reason);
    await waitForAppReady(page);
    await message.waitFor();
    assert((await message.innerText()).includes(text));
  }
  await page.goto(base + '/');
  await waitForAppReady(page);
  const trigger = page.locator('.user-trigger');
  await trigger.click();
  await modal.waitFor();
  const mail = modal.getByLabel('Электронная почта', { exact: true }),
    pass = modal.getByLabel('Пароль', { exact: true });
  // The accessible name changes to «Проверяем данные…» while busy.
  const submit = modal.locator('.auth-submit');
  assert.equal(await submit.innerText(), 'Войти в киновселенную');
  assert(await mail.evaluate((node) => node === document.activeElement));
  assert.equal(await pass.getAttribute('autocomplete'), 'current-password');
  await pass.fill('draft-password');
  await modal
    .getByRole('button', { name: 'Показать пароль', exact: true })
    .click();
  assert.equal(await pass.getAttribute('type'), 'text');
  assert.equal(await pass.inputValue(), 'draft-password');
  await modal
    .getByRole('button', { name: 'Скрыть пароль', exact: true })
    .click();
  assert.equal(await pass.getAttribute('type'), 'password');
  assert.equal(
    await modal.locator('.auth-studio-yandex').getAttribute('href'),
    '/api/oauth/yandex',
  );
  if (!(await modal.locator('.auth-studio-telegram-widget').count()))
    assert(
      (await modal.locator('.auth-studio-telegram').innerText()).includes(
        'не настроен',
      ),
    );
  await modal.locator('summary').click();
  assert(
    (await modal.locator('details').innerText()).includes(
      'Автоматического восстановления пароля здесь пока нет',
    ),
  );
  await modal.locator('summary').click();
  audit.stage(
    'five themes, two modes, six widths, contrast and short viewport',
  );
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate(
      (value) => (document.documentElement.dataset.theme = value),
      theme,
    );
    for (const width of [320, 390, 520, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      // Headless Chromium applies media queries/dvh on the next resize frame.
      await page.waitForTimeout(100);
      for (const mode of ['Регистрация', 'Войти']) {
        await modal.getByRole('button', { name: mode, exact: true }).click();
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
        assert(
          await modal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          `Overflow ${theme}/${width}/${mode}`,
        );
        const contrast = await modal
          .locator('.auth-submit')
          .evaluate((node) => {
            const style = getComputedStyle(node);
            const lum = (value) => {
              const values = value
                .match(/[\d.]+/g)
                .slice(0, 3)
                .map(Number)
                .map((v) => {
                  v /= 255;
                  return v <= 0.04045
                    ? v / 12.92
                    : ((v + 0.055) / 1.055) ** 2.4;
                });
              return (
                values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722
              );
            };
            const a = lum(style.color),
              b = lum(style.backgroundColor);
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          });
        assert(
          contrast >= 4.5,
          `Submit contrast ${theme}/${width}: ${contrast}`,
        );
        if (
          capture &&
          ['dark', 'light'].includes(theme) &&
          [390, 1440].includes(width) &&
          mode === 'Регистрация'
        )
          await page.screenshot({ path: `${shots}/${theme}-${width}.png` });
      }
    }
  }
  // A fresh compact viewport avoids a headless Chromium device-metrics/dvh
  // race after repeated desktop/mobile resizes; test actual scrollability here.
  const compact = await browser.newContext({
    viewport: { width: 320, height: 480 },
    reducedMotion: 'reduce',
  });
  try {
    const phone = await compact.newPage();
    phone.on('pageerror', (e) => errors.push(e.message));
    await phone.goto(base + '/');
    await waitForAppReady(phone);
    await phone.locator('.user-trigger').click();
    await phone.locator('.auth-studio summary').focus();
    await phone.waitForFunction(() => {
      const node = document.querySelector('.auth-studio summary');
      const r = node?.getBoundingClientRect();
      return (
        document.activeElement === node && r.top >= 0 && r.bottom <= innerHeight
      );
    });
    assert(
      await phone
        .locator('.auth-studio')
        .evaluate((node) => node.clientHeight <= innerHeight),
    );
    await phone.keyboard.press('Escape');
    await phone.locator('.auth-studio').waitFor({ state: 'detached' });
  } finally {
    await compact.close();
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  audit.stage('keyboard loop, close focus and draft disposal');
  await modal.locator('.modal-close').focus();
  await page.keyboard.press('Shift+Tab');
  assert(
    await modal
      .locator('summary')
      .evaluate((node) => node === document.activeElement),
  );
  await page.keyboard.press('Tab');
  assert(
    await modal
      .locator('.modal-close')
      .evaluate((node) => node === document.activeElement),
  );
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'detached' });
  assert(await trigger.evaluate((node) => node === document.activeElement));
  await trigger.click();
  await modal.waitFor();
  assert.equal(await pass.inputValue(), '');
  await mail.fill(email);
  await pass.fill('я'.repeat(37));
  await submit.click();
  await message.waitFor();
  assert((await message.innerText()).includes('72 байта'));
  assert.equal((await pass.inputValue()).length, 37);
  assert.equal(await pass.getAttribute('aria-invalid'), 'true');
  await pass.fill('wrong-password');
  await submit.click();
  await page.waitForFunction(() =>
    document
      .querySelector('.auth-error-message')
      ?.textContent.includes('Неверная почта или пароль'),
  );
  assert.equal(await mail.inputValue(), email);
  audit.stage('network failure, malformed success, duplicate/close guard');
  const fail = (route) => route.abort('failed');
  await page.route('**/api/auth', fail);
  await submit.click();
  await page.waitForFunction(() =>
    document
      .querySelector('.auth-error-message')
      ?.textContent.includes('Ошибка соединения'),
  );
  await page.unroute('**/api/auth', fail);
  const malformed = (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true }),
    });
  await page.route('**/api/auth', malformed);
  await submit.click();
  await page.waitForFunction(() =>
    document
      .querySelector('.auth-error-message')
      ?.textContent.includes('Сервер не подтвердил вход'),
  );
  await page.unroute('**/api/auth', malformed);
  let release,
    entered,
    handled,
    count = 0;
  const gate = new Promise((resolve) => (release = resolve)),
    started = new Promise((resolve) => (entered = resolve)),
    done = new Promise((resolve) => (handled = resolve));
  const held = async (route) => {
    count++;
    entered();
    await gate;
    try {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Контрольный ответ' }),
      });
    } finally {
      handled();
    }
  };
  await page.route('**/api/auth', held);
  try {
    await submit.click();
    await started;
    await modal.locator('form').evaluate((node) => {
      node.requestSubmit();
      node.requestSubmit();
    });
    await page.keyboard.press('Escape');
    // This control intentionally remains focusable but aria-disabled while busy.
    // A normal Playwright click waits until the request deadline unlocks it.
    await modal.locator('.modal-close').click({ force: true });
    assert(await modal.isVisible());
    assert.equal(await submit.isDisabled(), true);
    assert.equal(await mail.isDisabled(), true);
    assert.equal(
      await modal.locator('.auth-studio-yandex').getAttribute('tabindex'),
      '-1',
    );
    assert.equal(count, 1);
  } finally {
    release();
    await done;
  }
  await page.unroute('**/api/auth', held);
  await page.waitForFunction(() =>
    document
      .querySelector('.auth-error-message')
      ?.textContent.includes('Контрольный ответ'),
  );
  audit.stage('20-second request deadline and retry');
  // Only the browser boundary is held; the real timeout/AbortController remain in use.
  let timeoutRelease, timeoutEntered, timeoutHandled;
  const timeoutGate = new Promise((resolve) => (timeoutRelease = resolve)),
    timeoutStart = new Promise((resolve) => (timeoutEntered = resolve)),
    timeoutDone = new Promise((resolve) => (timeoutHandled = resolve));
  const stalled = async (route) => {
    timeoutEntered();
    await timeoutGate;
    try {
      await route.abort().catch(() => {});
    } finally {
      timeoutHandled();
    }
  };
  await page.route('**/api/auth', stalled);
  try {
    await submit.click();
    await timeoutStart;
    await page.waitForFunction(
      () =>
        document
          .querySelector('.auth-error-message')
          ?.textContent.includes('не пришло вовремя'),
      {},
      { timeout: 25000 },
    );
    assert.equal(await submit.isDisabled(), false);
    assert.equal(await pass.inputValue(), 'wrong-password');
  } finally {
    timeoutRelease();
    await timeoutDone;
    await page.unroute('**/api/auth', stalled);
  }
  audit.stage('actual login and httpOnly session');
  await pass.fill(password);
  await submit.click();
  await modal.waitFor({ state: 'detached' });
  await waitForAppReady(page);
  assert.equal(
    (await (await context.request.get(base + '/api/auth')).json()).user.id,
    account.id,
  );
  assert(
    (await context.cookies()).some(
      (cookie) => cookie.name === 'mg_session' && cookie.httpOnly,
    ),
  );
  audit.stage('actual registration and duplicate account error');
  await context.request.post(base + '/api/auth', {
    data: { action: 'logout' },
  });
  await page.goto(base + '/');
  await waitForAppReady(page);
  await trigger.click();
  await modal.waitFor();
  await modal.getByRole('button', { name: 'Регистрация', exact: true }).click();
  assert.equal(await pass.getAttribute('autocomplete'), 'new-password');
  const username = modal.locator('input[name=username]'),
    register = modal.getByRole('button', {
      name: 'Создать аккаунт',
      exact: true,
    });
  await username.fill(`New${suffix}`);
  await mail.fill(email);
  await pass.fill(password);
  await register.click();
  await page.waitForFunction(() =>
    document
      .querySelector('.auth-error-message')
      ?.textContent.includes('Почта или имя уже используются'),
  );
  const newEmail = `new-auth-browser-${suffix}@example.test`;
  await mail.fill(newEmail);
  await register.click();
  await modal.waitFor({ state: 'detached' });
  await waitForAppReady(page);
  const created = (await (await context.request.get(base + '/api/auth')).json())
    .user;
  accounts.push(created.id);
  assert.equal(created.email, newEmail);
  assert.equal(created.username, `New${suffix}`);
  assert(
    (await context.cookies()).some(
      (cookie) => cookie.name === 'mg_session' && cookie.httpOnly,
    ),
  );
  audit.stage('confirmed login with stalled app snapshot remains closable');
  await context.request.post(base + '/api/auth', {
    data: { action: 'logout' },
  });
  await page.goto(base + '/');
  await waitForAppReady(page);
  await trigger.click();
  await modal.waitFor();
  await mail.fill(email);
  await pass.fill(password);
  let snapshotRelease, snapshotEntered, snapshotHandled;
  const snapshotGate = new Promise((resolve) => (snapshotRelease = resolve));
  const snapshotStart = new Promise((resolve) => (snapshotEntered = resolve));
  const snapshotDone = new Promise((resolve) => (snapshotHandled = resolve));
  const snapshot = async (route) => {
    const response = await route.fetch();
    snapshotEntered();
    await snapshotGate;
    try {
      await route.fulfill({ response });
    } finally {
      snapshotHandled();
    }
  };
  await page.route('**/api/data', snapshot);
  try {
    await submit.click();
    await snapshotStart;
    await page.waitForFunction(
      () =>
        document
          .querySelector('.auth-error-message')
          ?.textContent.includes('Вход подтверждён'),
      {},
      { timeout: 25000 },
    );
    assert.equal(await submit.isDisabled(), false);
    assert.equal(
      (await (await context.request.get(base + '/api/auth')).json()).user.id,
      account.id,
    );
    await modal.locator('.modal-close').click();
    await modal.waitFor({ state: 'detached' });
  } finally {
    snapshotRelease();
    await snapshotDone;
    await page.unroute('**/api/data', snapshot);
  }
  await waitForAppReady(page);
  assert.deepEqual(errors, []);
  await audit.finish();
  console.log(
    'PASS auth studio: five themes × six widths × two modes; contrast, 320×480, keyboard/focus/draft disposal, password/autocomplete/UTF8, persistent OAuth diagnostics, network/malformed/timeout/dedup/close guards, real bad credentials, login and registration with httpOnly sessions, duplicate account.',
  );
} catch (error) {
  if (audit) await audit.finish(error);
  throw error;
} finally {
  await browser.close();
  try {
    if (accounts.length)
      await db.query('delete from mg_users where id = any($1::int[])', [
        accounts,
      ]);
  } finally {
    await db.end();
  }
}
