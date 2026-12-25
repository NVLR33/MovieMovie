// Real production discussion + disposable, marker-guarded local fixtures only.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { Client } from 'pg';
import { commentMutationScenarios } from './comment-mutation-scenarios.mjs';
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
    (arg) => !['--single-process', '--disable-web-security'].includes(arg),
  ),
  headless: true,
});
const ids = [],
  shots = '/tmp/mm-comments-screenshots';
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
  const stamp = Date.now(),
    username = `Comments${stamp}`;
  const signup = await context.request.post(`${base}/api/auth`, {
    data: {
      action: 'register',
      email: `comments-${stamp}@example.test`,
      username,
      password: 'isolated-comment-password',
    },
  });
  assert.equal(signup.status(), 200);
  const user = (await signup.json()).user;
  for (const name of ['Комментарии', 'Другой фильм'])
    ids.push(
      (
        await db.query(
          "insert into mg_movies(title,description,category,genre,year,duration,poster)values($1,'История для проверки обсуждения.','Фильм','Драма',2024,100,'/brand/moviemovie-logo.png')returning id",
          [`${name} ${stamp}`],
        )
      ).rows[0].id,
    );
  const root = (
    await db.query(
      'insert into mg_comments(user_id,movie_id,body,spoiler)values($1,$2,$3,true)returning id',
      [user.id, ids[0], 'Секретная развязка для проверки спойлера.'],
    )
  ).rows[0].id;
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  audit = await browserAudit(page, 'movie-comments');
  audit.stage('composer labels, reply target, spoiler and pending snapshot');
  await page.goto(`${base}/movie/${ids[0]}`);
  await waitForAppReady(page);
  const opener = page.locator('.detail-comments-button');
  await opener.click();
  const drawer = page.getByRole('dialog', { name: 'Комментарии', exact: true });
  await drawer.waitFor();
  const input = drawer.getByRole('textbox', {
    name: 'Текст отзыва',
    exact: true,
  });
  const publish = drawer.locator(
    '.comment-compose-fields button[type="submit"]',
  );
  const spoiler = drawer.getByLabel(
    'Содержит спойлер — скрыть текст до нажатия',
    { exact: true },
  );
  assert.equal(await publish.isDisabled(), true);
  assert.equal(
    await input.getAttribute('id'),
    await drawer.locator('.comment-compose-label').getAttribute('for'),
  );
  await input.fill('x');
  assert.equal(
    await publish.isDisabled(),
    true,
    'Client matches server minimum',
  );
  const rootRow = drawer.locator(`#comment-${root}`);
  assert.equal(
    await rootRow
      .getByText('Секретная развязка для проверки спойлера.', { exact: true })
      .count(),
    0,
  );
  await rootRow.locator('.comment-spoiler-cover').click();
  await rootRow
    .getByText('Секретная развязка для проверки спойлера.', { exact: true })
    .waitFor();
  await rootRow
    .getByRole('button', { name: 'Скрыть спойлер', exact: true })
    .click();
  assert.equal(
    await rootRow
      .getByText('Секретная развязка для проверки спойлера.', { exact: true })
      .count(),
    0,
  );
  await rootRow.getByRole('button', { name: 'Ответить', exact: true }).focus();
  await page.keyboard.press('Enter');
  assert(
    await input.evaluate((node) => node === document.activeElement),
    'Reply focuses composer, not just scrolls it',
  );
  assert(
    (await drawer.locator('.comment-reply-context').innerText()).includes(
      username,
    ),
  );
  await input.fill('Отправленный ответ');
  await spoiler.check();
  let release,
    entered,
    writes = 0;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const started = new Promise((resolve) => {
    entered = resolve;
  });
  const hold = async (route) => {
    if (route.request().postDataJSON()?.action !== 'comment')
      return route.continue();
    writes++;
    entered();
    await gate;
    await route.continue();
  };
  await context.route('**/api/action', hold);
  try {
    await publish.click();
    await started;
    assert.equal(await publish.isDisabled(), true);
    assert.equal(await publish.getAttribute('aria-busy'), 'true');
    assert.equal(await input.isEditable(), true);
    await drawer.locator('form').evaluate((form) => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
    });
    assert.equal(writes, 1, 'One synchronous in-flight submit');
    await input.fill('Новый черновик во время отправки');
    await spoiler.uncheck();
    await drawer
      .getByRole('button', { name: 'Отменить ответ', exact: true })
      .click();
    await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'detached' });
    await opener.click();
    await drawer.waitFor();
    assert.equal(await input.inputValue(), 'Новый черновик во время отправки');
    assert.equal(
      await publish.isDisabled(),
      true,
      'Closing does not unlock an unfinished request',
    );
  } finally {
    release();
  }
  await page.waitForFunction(
    () =>
      document
        .querySelector('.comment-compose-fields button[type="submit"]')
        ?.getAttribute('aria-busy') === 'false',
  );
  await context.unroute('**/api/action', hold);
  assert.equal(
    await input.inputValue(),
    'Новый черновик во время отправки',
    'Success must not clear newer edits',
  );
  assert.equal(await spoiler.isChecked(), false);
  assert.equal(await drawer.locator('.comment-reply-context').count(), 0);
  const sent = (
    await db.query(
      'select body,parent_id,spoiler from mg_comments where movie_id=$1 and body=$2',
      [ids[0], 'Отправленный ответ'],
    )
  ).rows;
  assert.deepEqual(sent, [
    { body: 'Отправленный ответ', parent_id: root, spoiler: true },
  ]);
  audit.stage('failed publication, retained full draft and explicit retry');
  await rootRow.getByRole('button', { name: 'Ответить', exact: true }).click();
  await input.fill('Ответ после ошибки');
  await spoiler.check();
  await context.route('**/api/action', (route) =>
    route.fulfill({
      status: 500,
      json: { error: 'Intentional comment failure' },
    }),
  );
  await publish.click();
  await drawer.locator('.comment-compose-error[role="alert"]').waitFor();
  await page.keyboard.press('Escape');
  await opener.click();
  assert.equal(await input.inputValue(), 'Ответ после ошибки');
  assert.equal(await spoiler.isChecked(), true);
  assert(
    (await drawer.locator('.comment-reply-context').innerText()).includes(
      username,
    ),
  );
  assert(
    (await drawer.locator('.comment-compose-error').innerText()).includes(
      'Проверь обсуждение',
    ),
  );
  await context.unroute('**/api/action');
  await publish.click();
  await page.waitForFunction(
    () =>
      document.querySelector('.comment-compose-fields textarea')?.value === '',
  );
  assert.equal(await spoiler.isChecked(), false);
  assert.equal(await drawer.locator('.comment-reply-context').count(), 0);
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_comments where movie_id=$1 and body=$2',
        [ids[0], 'Ответ после ошибки'],
      )
    ).rows[0].n,
    1,
  );
  assert.equal(await drawer.locator('.comment-compose-error').count(), 0);
  audit.stage(
    'editing: immutable save, duplicate guard, drawer lifecycle and newer revisions',
  );
  const editTrigger = rootRow.getByRole('button', {
    name: 'Изменить',
    exact: true,
  });
  const editForm = rootRow.locator('.comment-edit-box');
  const editInput = rootRow.getByRole('textbox', {
    name: 'Редактировать отзыв',
    exact: true,
  });
  const editSave = editForm.getByRole('button', {
    name: 'Сохранить',
    exact: true,
  });
  const editSpoiler = editForm.getByLabel('Содержит спойлер', { exact: true });
  const editCancel = editForm.getByRole('button', {
    name: 'Отмена',
    exact: true,
  });
  await editTrigger.click();
  assert(
    await editInput.evaluate((node) => node === document.activeElement),
    'Opening editor focuses text',
  );
  assert.equal(
    await editInput.inputValue(),
    'Секретная развязка для проверки спойлера.',
  );
  assert.equal(await editSpoiler.isChecked(), true);
  await editInput.fill('Сохранённая версия отзыва');
  await editSpoiler.uncheck();
  let releaseEdit,
    editEntered,
    editWrites = 0;
  const editGate = new Promise((resolve) => {
    releaseEdit = resolve;
  });
  const editStarted = new Promise((resolve) => {
    editEntered = resolve;
  });
  const holdEdit = async (route) => {
    if (route.request().postDataJSON()?.action !== 'commentEdit')
      return route.continue();
    editWrites++;
    editEntered();
    await editGate;
    await route.continue();
  };
  await context.route('**/api/action', holdEdit);
  const editResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/action') &&
      response.request().postDataJSON()?.action === 'commentEdit',
  );
  try {
    // Two submit events in one JS task, before React can disable the button.
    await editForm.evaluate((form) => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
    });
    await editStarted;
    assert.equal(await editCancel.isDisabled(), true);
    assert.equal(await editInput.isEditable(), true);
    await editForm.evaluate((form) => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
    });
    assert.equal(editWrites, 1);
    await editInput.fill('Новые правки во время сохранения');
    await editSpoiler.check();
    await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'detached' });
    await opener.click();
    assert.equal(
      await editInput.inputValue(),
      'Новые правки во время сохранения',
    );
    assert.equal(await editSpoiler.isChecked(), true);
    assert.equal(
      await editForm.locator('button[type="submit"]').isDisabled(),
      true,
    );
    // Completing the request with the portal closed must still preserve the newer editor.
    await page.keyboard.press('Escape');
  } finally {
    releaseEdit();
  }
  await editResponse;
  await context.unroute('**/api/action', holdEdit);
  await opener.click();
  await editForm
    .getByRole('status')
    .filter({ hasText: 'Новые изменения в поле ещё не сохранены' })
    .waitFor();
  assert.equal(
    await editInput.inputValue(),
    'Новые правки во время сохранения',
  );
  assert.equal(await editSpoiler.isChecked(), true);
  assert.deepEqual(
    (await db.query('select body,spoiler from mg_comments where id=$1', [root]))
      .rows[0],
    { body: 'Сохранённая версия отзыва', spoiler: false },
  );
  await editCancel.click();
  assert(
    await editTrigger.evaluate((node) => node === document.activeElement),
    'Cancel restores edit trigger focus',
  );
  await editTrigger.click();
  assert.equal(await editInput.inputValue(), 'Сохранённая версия отзыва');
  assert.equal(
    await editSpoiler.isChecked(),
    false,
    'Cancel discards text and spoiler together',
  );
  audit.stage(
    'editing: failed response, disconnected network and explicit retry',
  );
  for (const failure of ['response', 'network']) {
    await editInput.fill(`Правки после ошибки ${failure}`);
    await editSpoiler.check();
    await context.route('**/api/action', (route) => {
      if (route.request().postDataJSON()?.action !== 'commentEdit')
        return route.continue();
      return failure === 'network'
        ? route.abort('failed')
        : route.fulfill({
            status: 500,
            json: { error: 'Intentional edit failure' },
          });
    });
    await editSave.click();
    await editForm.getByRole('alert').waitFor();
    assert.equal(
      await editInput.inputValue(),
      `Правки после ошибки ${failure}`,
    );
    assert.equal(await editSpoiler.isChecked(), true);
    assert.equal(await editSave.isEnabled(), true);
    assert.equal(await editCancel.isEnabled(), true);
    await page.keyboard.press('Escape');
    await opener.click();
    await editForm.getByRole('alert').waitFor();
    assert.equal(
      await editInput.inputValue(),
      `Правки после ошибки ${failure}`,
    );
    await context.unroute('**/api/action');
  }
  await editSave.click();
  await editForm.waitFor({ state: 'detached' });
  assert(
    await editTrigger.evaluate((node) => node === document.activeElement),
    'Success restores edit trigger focus',
  );
  assert.deepEqual(
    (await db.query('select body,spoiler from mg_comments where id=$1', [root]))
      .rows[0],
    { body: 'Правки после ошибки network', spoiler: true },
  );
  assert.equal(
    await rootRow
      .getByText('Правки после ошибки network', { exact: true })
      .count(),
    0,
    'Saved spoiler is concealed',
  );
  await editTrigger.click();
  await editInput.fill('x');
  assert.equal(await editSave.isDisabled(), true);
  await editCancel.click();
  audit.stage('emoji limits, five themes and eight widths');
  await input.fill('x'.repeat(1999));
  await drawer.locator('.comment-emoji-picker summary').click();
  const emoji = drawer.getByRole('button', {
    name: 'Добавить эмодзи 🔥',
    exact: true,
  });
  assert.equal(await emoji.isDisabled(), true);
  await input.fill('x'.repeat(1998));
  await emoji.click();
  assert.equal((await input.inputValue()).length, 2000);
  assert((await input.inputValue()).endsWith('🔥'));
  assert.equal(
    await drawer.locator('.comment-character-count').innerText(),
    '2000 / 2000',
  );
  await drawer.locator('.comment-emoji-picker summary').click();
  await input.fill('Черновик остаётся при закрытии окна.');
  await editTrigger.click();
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
    }, theme);
    for (const width of [320, 360, 390, 600, 760, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      assert(
        await drawer.evaluate(
          (node) => node.scrollWidth <= node.clientWidth + 1,
        ),
        `${theme}/${width} drawer overflow`,
      );
      assert(
        await drawer
          .locator('.comment-compose-fields')
          .evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
        `${theme}/${width} composer overflow`,
      );
      assert((await publish.boundingBox()).height >= 44);
      assert((await editSave.boundingBox()).height >= 44);
      assert((await editCancel.boundingBox()).height >= 44);
      assert(
        await editForm.evaluate(
          (node) => node.scrollWidth <= node.clientWidth + 1,
        ),
        `${theme}/${width} editor overflow`,
      );
      for (const [label, button] of [
        ['publish', publish],
        ['save', editSave],
      ]) {
        const contrast = await button.evaluate((node) => {
          const style = getComputedStyle(node);
          const lum = (color) => {
            const rgb = color
              .match(/[\d.]+/g)
              .slice(0, 3)
              .map(Number)
              .map((value) => {
                value /= 255;
                return value <= 0.04045
                  ? value / 12.92
                  : ((value + 0.055) / 1.055) ** 2.4;
              });
            return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
          };
          const a = lum(style.color),
            b = lum(style.backgroundColor);
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        });
        assert(
          contrast >= 4.5,
          `${theme}/${width} ${label} contrast ${contrast}`,
        );
      }

      if (['dark', 'light'].includes(theme) && [390, 1440].includes(width)) {
        await drawer
          .locator('.review-drawer-scroll')
          .evaluate((node) => node.scrollTo({ top: 0, behavior: 'instant' }));
        await page.screenshot({
          path: `${shots}/composer-${theme}-${width}.png`,
        });
        await editForm.scrollIntoViewIfNeeded();
        await page.screenshot({
          path: `${shots}/editor-${theme}-${width}.png`,
        });
      }
    }
  }
  await page.setViewportSize({ width: 320, height: 480 });
  await editInput.focus();
  await page.keyboard.press('Tab');
  assert(await editSpoiler.evaluate((node) => node === document.activeElement));
  await page.keyboard.press('Tab');
  assert(await editSave.evaluate((node) => node === document.activeElement));
  await page.keyboard.press('Tab');
  assert(await editCancel.evaluate((node) => node === document.activeElement));
  await page.keyboard.press('Enter');
  assert(await editTrigger.evaluate((node) => node === document.activeElement));
  await drawer
    .getByRole('button', { name: 'Закрыть комментарии', exact: true })
    .focus();
  await page.keyboard.press('Shift+Tab');
  assert(
    await drawer
      .locator('.comment-delete-btn')
      .last()
      .evaluate((node) => node === document.activeElement),
    'Shift+Tab wraps to the last discussion action',
  );
  await page.keyboard.press('Tab');
  assert(
    await drawer
      .getByRole('button', { name: 'Закрыть комментарии', exact: true })
      .evaluate((node) => node === document.activeElement),
    'Tab wraps to close without leaving the modal',
  );
  await input.focus();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    assert(
      await drawer.evaluate((node) => node.contains(document.activeElement)),
      'Focus stays inside the short discussion sheet',
    );
  }
  await page.keyboard.press('Escape');
  assert(await opener.evaluate((node) => node === document.activeElement));
  await opener.click();
  assert.equal(
    await input.inputValue(),
    'Черновик остаётся при закрытии окна.',
  );
  await page.keyboard.press('Escape');
  await commentMutationScenarios({ page, context, db, browser, base, movieId: ids[0], user, stamp, audit, shots });
  await page.goto(`${base}/movie/${ids[1]}?discussion=1`);
  await waitForAppReady(page);
  await drawer.waitFor();
  assert.equal(
    await input.inputValue(),
    '',
    'Another movie cannot inherit the draft',
  );
  const guest = await browser.newContext({ reducedMotion: 'reduce' }),
    guestPage = await guest.newPage();
  await guestPage.goto(`${base}/movie/${ids[0]}?discussion=1`);
  await waitForAppReady(guestPage);
  await guestPage.locator('.review-drawer').waitFor();
  assert(
    (await guestPage.locator('.compose-footer').innerText()).includes(
      'понадобится вход',
    ),
  );
  await guestPage
    .getByRole('textbox', { name: 'Текст отзыва', exact: true })
    .fill('Комментарий гостя');
  await guestPage
    .getByRole('button', { name: 'Опубликовать', exact: true })
    .click();
  await guestPage.locator('.auth-modal').waitFor();
  assert.equal(await guestPage.locator('.review-drawer').count(), 0);
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_watches where user_id=$1',
        [user.id],
      )
    ).rows[0].n,
    0,
  );
  assert.deepEqual(errors, []);
  await audit.finish();
  await guest.close();
  await context.close();
  console.log(
    'PASS movie comments: immutable sent snapshot/newer edits survive success, close/reopen while pending, synchronous duplicate guard, failed full draft/retry, real persisted root reply/spoiler, reply focus/cancel, safe edit snapshot/newer revisions/close-reopen/network failure/retry/focus, confirmed deletion/cascade/focus recovery and moderation reason/spoiler/permissions/shared guard, emoji limit, 5 themes × 8 widths, short keyboard/focus, title isolation and guest auth; no automatic watches.',
  );
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  if (ids.length) {
    await db.query(
      'delete from mg_reactions where comment_id in (select id from mg_comments where movie_id=any($1::int[]))',
      [ids],
    );
    await db.query('delete from mg_comments where movie_id=any($1::int[])', [
      ids,
    ]);
    await db.query('delete from mg_movies where id=any($1::int[])', [ids]);
  }
  await browser.close();
  await db.end();
}
