// Real production app + marker-guarded disposable DB. No production data or migrations.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { chooseTheme } from '../integration/settings-controls.mjs';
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
const ids = [];
let userId;
try {
  const stamp = Date.now(),
    genre = 'Рулетка ' + stamp;
  for (const [index, [category, duration]] of [
    ['Фильм', 100],
    ['Сериал', 45],
    ['Фильм', 90],
    ['Фильм', 175],
    ['Фильм', 0],
    ['Аниме-фильм', 80],
  ].entries()) {
    ids.push(
      (
        await db.query(
          "insert into mg_movies(title,description,category,genre,year,duration,poster)values($1,'Fixture',$2,$3,2024,$4,'/brand/moviemovie-logo.png')returning id",
          ['Рулетка ' + index, category, genre, duration],
        )
      ).rows[0].id,
    );
  }
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    }),
    page = await context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (
      m.type() === 'error' &&
      /hydration|Minified React error/i.test(m.text())
    )
      errors.push(m.text());
  });
  await context.addInitScript(() =>
    localStorage.setItem('mg_season_mode', 'off'),
  );
  const signup = await context.request.post(base + '/api/auth', {
    data: {
      action: 'register',
      email: `roulette-${stamp}@example.test`,
      username: 'Roulette' + stamp,
      password: 'roulette-test-password',
    },
  });
  assert.equal(signup.status(), 200);
  userId = (await signup.json()).user.id;
  await db.query('insert into mg_watches(user_id,movie_id)values($1,$2)', [
    userId,
    ids[0],
  ]);
  for (const id of [ids[1], ids[2]])
    await db.query('insert into mg_bookmarks(user_id,movie_id)values($1,$2)', [
      userId,
      id,
    ]);
  const ready = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/data',
  );
  await page.goto(base);
  await ready;
  await page
    .getByRole('button', { name: 'Крутить рулетку', exact: true })
    .click();
  const dialog = page.locator('dialog.cinema-roulette');
  await dialog.waitFor();
  const setMode = async (mode) => {
    await dialog.locator(`.rr-modes button[data-mode=${mode}]`).click();
    await page.waitForFunction(
      (mode) =>
        document.querySelector('dialog.cinema-roulette .cinematic-roulette')
          ?.dataset.source === mode,
      mode,
    );
  };
  await dialog.locator('.rr-filters summary').click();
  await dialog.getByLabel('Жанр', { exact: true }).selectOption(genre);
  const poolCount = async (count) => {
    await page.waitForFunction(
      (count) =>
        document
          .querySelector('dialog.cinema-roulette .rr-status')
          ?.textContent?.includes(`В розыгрыше: ${count} ·`),
      count,
    );
  };
  await poolCount(6);
  const draw = async () => {
    await dialog.locator('.rr-spin').click();
    await dialog.locator('.rr-result').waitFor();
    return Number(
      await dialog.locator('.rr-result').getAttribute('data-winner-id'),
    );
  };
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    const id = await draw();
    assert(ids.includes(id));
    assert(!seen.has(id), 'No repeated titles before pool exhaustion');
    seen.add(id);
  }
  const last = Number(
    await dialog.locator('.rr-result').getAttribute('data-winner-id'),
  );
  assert.notEqual(await draw(), last);
  await setMode('unwatched');
  await poolCount(5);
  for (let i = 0; i < 3; i++) assert.notEqual(await draw(), ids[0]);
  await setMode('watchlist');
  await poolCount(2);
  for (let i = 0; i < 3; i++) assert([ids[1], ids[2]].includes(await draw()));
  await setMode('evening');
  await poolCount(3);
  for (let i = 0; i < 3; i++)
    assert([ids[0], ids[2], ids[5]].includes(await draw()));
  await dialog.getByLabel('Время на фильм').selectOption('180');
  await poolCount(4);
  await dialog.getByLabel('Формат', { exact: true }).selectOption('Сериал');
  await dialog
    .getByText('Пока нет подходящих историй', { exact: true })
    .waitFor();
  assert.equal(await dialog.locator('.rr-spin').count(), 0);
  await dialog.getByLabel('Формат', { exact: true }).selectOption('all');
  // Single candidate, reduced-motion result is immediate, real bookmark persists.
  await setMode('unwatched');
  await dialog
    .getByLabel('Формат', { exact: true })
    .selectOption('Аниме-фильм');
  await poolCount(1);
  assert.equal(await draw(), ids[5]);
  assert.equal(
    await dialog.locator('.poster-reel-shell').getAttribute('data-phase'),
    'done',
  );
  await dialog
    .getByRole('button', { name: 'Буду смотреть', exact: true })
    .click();
  await dialog.getByRole('button', { name: 'В списке', exact: true }).waitFor();
  assert(
    (
      await (await context.request.get(base + '/api/data')).json()
    ).bookmarks.some((b) => b.movieId === ids[5]),
  );
  // Same full-sized reel in the page and the dialog, no obsolete style selector.
  assert.equal(await dialog.locator('.rr-styles').count(), 0);
  const centeredWinner = async () => {
    const winner = await dialog
      .locator('.rr-result')
      .getAttribute('data-winner-id');
    const center = dialog.locator('[data-reel-slot="0"]');
    await page.waitForFunction(
      (id) =>
        document.querySelector('dialog [data-reel-slot="0"]')?.dataset
          .filmId === id,
      winner,
    );
    assert.equal(await center.getAttribute('data-film-id'), winner);
    assert(
      await center.evaluate((el) => {
        const card = el.getBoundingClientRect(),
          target = el
            .closest('.poster-reel')
            .querySelector('.poster-reel-target')
            .getBoundingClientRect();
        return (
          Math.abs(
            card.left + card.width / 2 - target.left - target.width / 2,
          ) < 1.5
        );
      }),
      'The winning poster stops exactly under the pointer',
    );
  };
  await centeredWinner();
  await dialog.getByRole('button', { name: 'Закрыть рулетку' }).click();
  fs.mkdirSync('/tmp/mm-roulette-screenshots', { recursive: true });
  for (const theme of ['Тёмная', 'Светлая']) {
    await chooseTheme(page, theme);
    await page
      .getByRole('button', { name: 'Крутить рулетку', exact: true })
      .click();
    for (const mode of ['surprise', 'unwatched', 'watchlist', 'evening']) {
      await setMode(mode);
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        assert(
          await dialog.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.left >= 0 &&
              r.right <= innerWidth + 1 &&
              r.top >= 0 &&
              r.bottom <= innerHeight + 1 &&
              el.scrollWidth <= el.clientWidth + 1
            );
          }),
          `${theme}/${mode}/${width}`,
        );
        await draw();
        await centeredWinner();
        assert(await dialog.locator('.poster-reel').evaluate(el => {
          const frame = el.querySelector('.poster-reel-target').getBoundingClientRect();
          const reel = el.getBoundingClientRect();
          return reel.height <= 360 && reel.bottom - frame.bottom >= 35 && reel.bottom - frame.bottom < 110;
        }), 'Reel height follows the posters, with room for labels but no empty floor');
        assert(await dialog.locator('.rr-controls').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Compact controls stay inside their column');
        assert.equal(
          await dialog.locator('.poster-reel-card').count(),
          13,
          'Bounded image DOM',
        );
      }
    }
    await dialog.screenshot({
      path: `/tmp/mm-roulette-screenshots/reel-${theme}.png`,
    });
    await dialog.getByRole('button', { name: 'Закрыть рулетку' }).click();
  }
  // Scope directly: the large home experience is not a separate implementation.
  const inline = page.locator('.cinematic-roulette').first();
  await inline.locator('.rr-spin').click();
  await inline.locator('.rr-result').waitFor();
  const homeWinner = await inline
    .locator('.rr-result')
    .getAttribute('data-winner-id');
  assert.equal(
    await inline.locator('[data-reel-slot="0"]').getAttribute('data-film-id'),
    homeWinner,
  );
  await inline
    .getByRole('button', { name: 'Развернуть рулетку', exact: true })
    .click();
  await dialog.waitFor();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const pause = dialog.getByRole('button', {
    name: 'Приостановить движение',
    exact: true,
  });
  await pause.click();
  const centerBefore = await dialog
    .locator('[data-reel-slot="0"]')
    .getAttribute('style');
  await page.waitForTimeout(200);
  assert.equal(
    await dialog.locator('[data-reel-slot="0"]').getAttribute('style'),
    centerBefore,
    'Pause freezes the actual reel',
  );
  await dialog
    .getByRole('button', { name: 'Продолжить движение', exact: true })
    .click();
  const movingBefore = await dialog
    .locator('[data-reel-slot="0"]')
    .getAttribute('style');
  await page.waitForTimeout(250);
  assert.notEqual(
    await dialog.locator('[data-reel-slot="0"]').getAttribute('style'),
    movingBefore,
    'Idle reel really moves',
  );
  await dialog.locator('.rr-spin').click();
  await dialog.locator('.poster-reel-shell[data-phase=spinning]').waitFor();
  assert.equal(await dialog.locator('.rr-spin').isDisabled(), true);
  await page.setViewportSize({ width: 390, height: 844 });
  await dialog
    .getByRole('button', { name: 'Показать результат', exact: true })
    .click();
  await dialog.locator('.rr-result').waitFor();
  await centeredWinner();
  // Natural finish and mid-flight reduced motion both resolve the same selected poster.
  await dialog.locator('.rr-spin').click();
  await dialog.locator('.rr-result').waitFor({ timeout: 7500 });
  await centeredWinner();
  await dialog.locator('.rr-spin').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await dialog.locator('.rr-result').waitFor({ timeout: 1200 });
  await centeredWinner();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // A source change cancels the in-flight result and its timer.
  await dialog.locator('.rr-spin').click();
  await setMode('evening');
  await page.waitForTimeout(5800);
  assert.equal(await dialog.locator('.rr-result').count(), 0);
  for (let i = 0; i < 18; i++) {
    await page.keyboard.press('Tab');
    assert(
      await dialog.evaluate((el) => el.contains(document.activeElement)),
      'Dialog focus stays contained',
    );
  }
  await dialog.locator('.rr-spin').click();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.body.style.overflow), '');
  await inline
    .getByRole('button', { name: 'Развернуть рулетку', exact: true })
    .click();
  await dialog.locator('.rr-spin').click();
  await dialog.getByRole('button', { name: 'Закрыть рулетку' }).click();
  await dialog.waitFor({ state: 'detached' });
  // Guest modes explain authentication rather than silently using the full catalog.
  const guest = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    }),
    gp = await guest.newPage();
  await guest.addInitScript(() =>
    localStorage.setItem('mg_season_mode', 'off'),
  );
  // Root is the guest welcome page; Discover is the public cinematic home.
  await gp.goto(base + '/discover');
  await gp
    .getByRole('button', { name: 'Крутить рулетку', exact: true })
    .click();
  const guestDialog = gp.locator('dialog.cinema-roulette');
  await guestDialog.locator('.rr-spin').click();
  await guestDialog.locator('.rr-result').waitFor();
  for (const mode of ['unwatched', 'watchlist']) {
    await guestDialog.locator(`.rr-modes button[data-mode=${mode}]`).click();
    await guestDialog
      .getByText('Твоя личная подборка', { exact: true })
      .waitFor();
    assert.equal(
      await guestDialog.locator('.rr-spin').count(),
      0,
      'Personal sources require auth',
    );
  }
  await gp
    .locator('dialog.cinema-roulette')
    .getByRole('button', { name: 'Войти', exact: true })
    .click();
  await gp.getByRole('heading', { name: 'С возвращением!' }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'PASS cinematic roulette: four actual source pools, runtime/genre/format filters, no repeats, real bookmarking, home and dialog share the same bounded reel, exact pointer/winner alignment, 2 themes ×4 widths ×4 sources, natural finish/skip/reduced-motion/in-flight source cancellation, Escape/close/focus cleanup and guest gates. Screenshots /tmp/mm-roulette-screenshots',
  );
} finally {
  await browser.close();
  if (ids.length) {
    for (const table of ['mg_ratings', 'mg_watches', 'mg_bookmarks'])
      await db.query(`delete from ${table} where movie_id=any($1::int[])`, [
        ids,
      ]);
    await db.query('delete from mg_movies where id=any($1::int[])', [ids]);
  }
  if (userId) await db.query('delete from mg_users where id=$1', [userId]);
  await db.end();
}
