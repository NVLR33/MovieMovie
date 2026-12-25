// Real app, disposable local fixtures only. No production writes.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { Client } from 'pg';
import {
  browserAudit,
  waitForAppReady,
} from '../support/browser-audit-support.mjs';
import { continueMoviePreview } from '../integration/movie-preview-controls.mjs';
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
const ids = [],
  gates = [],
  stamp = Date.now(),
  shots = '/tmp/mm-material-actions-screenshots';
let audit;
try {
  await mkdir(shots, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  await context.addInitScript(() => {
    localStorage.setItem('mg_season_mode', 'off');
    localStorage.setItem('mg_ambient_canvas', 'false');
  });
  const signup = await context.request.post(`${base}/api/auth`, {
    data: {
      action: 'register',
      email: `actions-${stamp}@example.test`,
      username: `Actions${stamp}`,
      password: 'isolated-material-actions-password',
    },
  });
  assert.equal(signup.status(), 200);
  const user = (await signup.json()).user;
  for (const title of ['Путь зрителя', 'Другая история'])
    ids.push(
      (
        await db.query(
          "insert into mg_movies(title,description,category,genre,year,duration,poster)values($1,'История о выборе.','Фильм','Драма',2024,100,'/brand/moviemovie-logo.png')returning id",
          [`${title} ${stamp}`],
        )
      ).rows[0].id,
    );
  const root = (
    await db.query(
      'insert into mg_comments(user_id,movie_id,body)values($1,$2,$3)returning id',
      [user.id, ids[0], 'Корневая ветка для ответа'],
    )
  ).rows[0].id;
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  audit = await browserAudit(page, 'material-actions');
  async function hold(kind, mode = 'continue') {
    let release,
      entered,
      writes = 0;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    gates.push(release);
    const started = new Promise((resolve) => {
      entered = resolve;
    });
    const handler = async (route) => {
      if (route.request().postDataJSON()?.action !== kind)
        return route.continue();
      writes++;
      entered();
      await gate;
      if (mode === 'failure')
        await route.fulfill({
          status: 500,
          json: { error: 'Intentional action failure' },
        });
      else await route.continue();
    };
    await context.route('**/api/action', handler);
    return {
      release,
      started,
      writes: () => writes,
      close: () => context.unroute('**/api/action', handler),
    };
  }
  const mainSave = () =>
    page
      .locator('.detail-library-actions button')
      .filter({ hasText: /В желаем/ });
  const mobileSave = page.locator('.mobile-save-action');
  const feedback = page.locator('.detail-action-feedback');
  await page.goto(`${base}/movie/${ids[0]}`);
  await waitForAppReady(page);
  audit.stage(
    'shared bookmark pending, cross-surface duplicate guard, failure and retry',
  );
  const failedBookmark = await hold('bookmark', 'failure');
  try {
    await mainSave().evaluate((button) => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await failedBookmark.started;
    assert.equal(failedBookmark.writes(), 1);
    assert.equal(await mainSave().isDisabled(), true);
    assert.equal(await mobileSave.isDisabled(), true);
    await page.locator('#story-verdict').scrollIntoViewIfNeeded();
    assert.equal(await mobileSave.getAttribute('aria-busy'), 'true');
    await mobileSave.evaluate((button) =>
      button.dispatchEvent(new MouseEvent('click', { bubbles: true })),
    );
    assert.equal(failedBookmark.writes(), 1);
  } finally {
    failedBookmark.release();
  }
  await feedback.getByRole('alert').waitFor();
  await failedBookmark.close();
  assert.equal(await mainSave().getAttribute('aria-pressed'), 'false');
  assert.equal(await mainSave().isEnabled(), true);
  await feedback.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.screenshot({ path: `${shots}/collection-error-mobile.png` });

  // Keep the write held while navigating away and back through the actual quick view.
  const bookmark = await hold('bookmark');
  try {
    await mainSave().click();
    await bookmark.started;
    await page.locator('.back-link').click();
    await page.waitForURL('**/catalog');
    const card = page.locator(`.film-card[data-movie-id="${ids[0]}"]`).first();
    await card.click();
    await page.locator('.quick-studio-collections button').first().waitFor();
    assert.equal(
      await page.locator('.quick-save').isDisabled(),
      true,
      'Quick view shares an earlier write lock',
    );
    await continueMoviePreview(page, `/movie/${ids[0]}`);
    assert.equal(
      await mainSave().isDisabled(),
      true,
      'Pending survives title unmount/remount within the shell',
    );
    assert.equal(bookmark.writes(), 1);
  } finally {
    bookmark.release();
  }
  await page.waitForFunction(
    () =>
      document
        .querySelector('.detail-library-actions button')
        ?.getAttribute('aria-busy') === 'false',
  );
  await bookmark.close();
  assert.equal(await mainSave().getAttribute('aria-pressed'), 'true');
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_bookmarks where user_id=$1 and movie_id=$2',
        [user.id, ids[0]],
      )
    ).rows[0].n,
    1,
  );

  audit.stage(
    'favorite and watched controls, real persistence, five themes and eight widths',
  );
  for (const [kind, selector, table] of [
    ['favorite', '.detail-favorite-btn', 'mg_favorites'],
    ['watch', '.detail-watch-toggle', 'mg_watches'],
  ]) {
    const held = await hold(kind);
    try {
      const button = page.locator(selector);
      await button.click();
      await held.started;
      assert.equal(await button.isDisabled(), true);
      assert.equal(await button.getAttribute('aria-busy'), 'true');
      await button.evaluate((node) =>
        node.dispatchEvent(new MouseEvent('click', { bubbles: true })),
      );
      assert.equal(held.writes(), 1);
    } finally {
      held.release();
    }
    await page.waitForFunction(
      (selector) =>
        document.querySelector(selector)?.getAttribute('aria-busy') === 'false',
      selector,
    );
    await held.close();
    assert.equal(
      (
        await db.query(
          `select count(*)::int n from ${table} where user_id=$1 and movie_id=$2`,
          [user.id, ids[0]],
        )
      ).rows[0].n,
      1,
    );
  }
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      theme,
    );
    for (const width of [320, 360, 390, 600, 760, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `${theme}/${width} overflow`,
      );
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });

  audit.stage(
    'reactions held across drawer reopen, failed count and explicit retry',
  );
  await page.locator('.detail-comments-button').click();
  const drawer = page.getByRole('dialog', { name: 'Комментарии', exact: true }),
    row = drawer.locator(`#comment-${root}`);
  const reaction = () => row.getByRole('button', { name: /Нравится ·/ });
  const reactFailure = await hold('react', 'failure');
  try {
    await reaction().evaluate((button) => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await reactFailure.started;
    assert.equal(reactFailure.writes(), 1);
    assert.equal(await reaction().isDisabled(), true);
    await page.keyboard.press('Escape');
    await page.locator('.detail-comments-button').click();
    assert.equal(await reaction().isDisabled(), true);
  } finally {
    reactFailure.release();
  }
  await row.getByRole('alert').waitFor();
  await reactFailure.close();
  assert.equal(await reaction().getAttribute('aria-label'), 'Нравится · 0');
  await reaction().click();
  await row
    .getByRole('button', { name: 'Нравится · 1', exact: true })
    .waitFor();
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_reactions where user_id=$1 and comment_id=$2',
        [user.id, root],
      )
    ).rows[0].n,
    1,
  );

  audit.stage(
    'deleted reply target blocks publication without dropping text or changing root semantics',
  );
  await row.getByRole('button', { name: 'Ответить', exact: true }).click();
  const input = drawer.getByRole('textbox', {
    name: 'Текст отзыва',
    exact: true,
  });
  await input.fill('Ответ, который не должен исчезнуть');
  await drawer
    .getByLabel('Содержит спойлер — скрыть текст до нажатия', { exact: true })
    .check();
  page.once('dialog', (dialog) => dialog.accept());
  await row.getByRole('button', { name: 'Удалить', exact: true }).click();
  await row.waitFor({ state: 'detached' });
  await drawer
    .getByRole('alert')
    .filter({ hasText: 'Ветка ответа больше недоступна' })
    .waitFor();
  const publish = drawer.locator('.comment-compose-fields button[type=submit]');
  assert.equal(await publish.isDisabled(), true);
  let blockedWrites = 0;
  const blockTrack = (req) => {
    if (
      req.url().endsWith('/api/action') &&
      req.postDataJSON()?.action === 'comment'
    )
      blockedWrites++;
  };
  page.on('request', blockTrack);
  await drawer
    .locator('.comment-compose-fields')
    .evaluate((form) =>
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      ),
    );
  assert.equal(blockedWrites, 0);
  await drawer
    .getByRole('button', { name: 'Отменить ответ', exact: true })
    .click();
  assert.equal(await input.inputValue(), 'Ответ, который не должен исчезнуть');
  assert.equal(
    await drawer
      .getByLabel('Содержит спойлер — скрыть текст до нажатия', { exact: true })
      .isChecked(),
    true,
  );
  assert.equal(await publish.isEnabled(), true);
  page.off('request', blockTrack);
  await page.keyboard.press('Escape');

  audit.stage(
    'rating: held immutable request, locked fields/close, failure draft and retry',
  );
  await page.locator('.impression-edit-button').click();
  const dialog = page.getByRole('dialog', { name: 'Твоя оценка', exact: true }),
    fields = dialog.locator('select');
  await fields.first().waitFor();
  for (let i = 0; i < 5; i++) await fields.nth(i).selectOption('8');
  const rateFailure = await hold('rate', 'failure');
  try {
    await dialog.locator('.impression-save-button').click();
    await rateFailure.started;
    assert.equal(await fields.first().isDisabled(), true);
    assert.equal(
      await dialog
        .getByRole('button', { name: 'Закрыть оценивание' })
        .isDisabled(),
      true,
    );
    await page.keyboard.press('Escape');
    assert.equal(await dialog.count(), 1);
    await dialog
      .locator('.impression-save-button')
      .evaluate((button) =>
        button.dispatchEvent(new MouseEvent('click', { bubbles: true })),
      );
    assert.equal(rateFailure.writes(), 1);
  } finally {
    rateFailure.release();
  }
  await dialog.getByRole('alert').waitFor();
  await rateFailure.close();
  assert.equal(await fields.first().inputValue(), '8');
  assert.equal(await fields.first().isEnabled(), true);
  await page.keyboard.press('Escape');
  await page.locator('.impression-edit-button').click();
  assert.equal(await fields.first().inputValue(), '8');
  // Clicking dialog padding is not a backdrop click.
  await dialog.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    node.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
        clientX: rect.left + 2,
        clientY: rect.top + 2,
      }),
    );
  });
  assert.equal(await dialog.count(), 1);
  await dialog.locator('.impression-save-button').click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(
    (
      await db.query(
        'select value from mg_ratings where user_id=$1 and movie_id=$2',
        [user.id, ids[0]],
      )
    ).rows[0].value,
    8,
  );

  audit.stage(
    'emotions: no-op disabled, failed selections retained, confirmed write vs failed summary read',
  );
  await page.locator('.impression-my-moods summary').click();
  const moodSave = page.locator('.impression-emotion-footer button'),
    moods = page.locator('.impression-emotion-options button');
  assert.equal(await moodSave.isDisabled(), true);
  await moods.nth(0).click();
  const offline = (route) =>
    route.request().method() === 'POST'
      ? route.abort('failed')
      : route.continue();
  await context.route('**/api/impressions', offline);
  await moodSave.click();
  await page.locator('.movie-impressions').getByRole('alert').waitFor();
  assert.equal(await moods.nth(0).getAttribute('aria-pressed'), 'true');
  assert.equal(await moodSave.isEnabled(), true);
  await context.unroute('**/api/impressions', offline);
  const summaryFailure = (route) =>
    route.fulfill({
      status: 502,
      json: { error: 'Intentional summary failure' },
    });
  await context.route('**/api/impressions?*', summaryFailure);
  await moodSave.click();
  await page
    .getByRole('alert')
    .filter({ hasText: 'Не удалось загрузить оценки' })
    .waitFor();
  await page
    .locator('.impression-notice')
    .filter({ hasText: 'Впечатления сохранены' })
    .waitFor();
  const stored = await context.request.get(
    `${base}/api/impressions?movieId=${ids[0]}`,
  );
  assert.deepEqual((await stored.json()).emotions, ['joy']);
  await context.unroute('**/api/impressions?*', summaryFailure);
  await page
    .getByRole('button', { name: 'Повторить загрузку', exact: true })
    .click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('.movie-impressions')
        ?.getAttribute('aria-busy') === 'false',
  );
  assert.equal(await moodSave.isDisabled(), true);
  await page.locator('.movie-impressions').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${shots}/saved-impressions-mobile.png` });
  await page.goto(`${base}/movie/${ids[1]}`);
  await waitForAppReady(page);
  assert.equal(await mainSave().getAttribute('aria-pressed'), 'false');
  assert.equal(await feedback.getByRole('alert').count(), 0);
  await page.locator('.detail-comments-button').click();
  assert.equal(
    await input.inputValue(),
    '',
    'No comment draft crosses movie identity',
  );
  assert.deepEqual(errors, []);
  await audit.finish();
  await context.close();
  console.log(
    'PASS material actions: shared collection pending/duplicate guard/rollback/retry/navigation, real bookmark/favorite/watch persistence, 5 themes × 8 widths, reaction failure/reopen/retry, missing reply preservation and explicit retarget, rating failure/locked snapshot/draft/retry/padding, emotion no-op/failure/confirmed-write-vs-read-failure, title isolation.',
  );
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  gates.forEach((release) => release());
  if (ids.length) {
    await db.query(
      'delete from mg_reactions where comment_id in(select id from mg_comments where movie_id=any($1::int[]))',
      [ids],
    );
    await db.query('delete from mg_comments where movie_id=any($1::int[])', [
      ids,
    ]);
    for (const table of [
      'mg_bookmarks',
      'mg_favorites',
      'mg_watches',
      'mg_ratings',
    ])
      await db.query(`delete from ${table} where movie_id=any($1::int[])`, [
        ids,
      ]);
    await db.query('delete from mg_movies where id=any($1::int[])', [ids]);
  }
  await browser.close();
  await db.end();
}
