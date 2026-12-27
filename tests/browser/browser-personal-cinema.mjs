// Owned-collection UX on the actual production app. All writes are isolated/local.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { Client } from 'pg';
import { assertMaterialCovers } from '../support/material-cover-contract.mjs';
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
const ids = [],
  users = [],
  shots = '/tmp/mm-personal-screenshots';
await mkdir(shots, { recursive: true });
let audit;
try {
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    }),
    peer = await browser.newContext(),
    stamp = Date.now();
  await context.addInitScript(() => {
    localStorage.setItem('mg_season_mode', 'off');
    localStorage.setItem('mg_ambient_canvas', 'false');
    localStorage.setItem('mg_memory_view', 'list');
  });
  async function signup(ctx, name) {
    const response = await ctx.request.post(base + '/api/auth', {
      data: {
        action: 'register',
        email: `personal-${name}-${stamp}@example.test`,
        username: name + stamp,
        password: 'isolated-personal-cinema-password',
      },
    });
    assert.equal(response.status(), 200);
    const user = (await response.json()).user;
    users.push(user.id);
    return user;
  }
  const user = await signup(context, 'Shelf'),
    other = await signup(peer, 'Peer');
  const defs = [
    ['Альфа', 'Фильм', 2023],
    ['Бета', 'Сериал', 2024],
    ['Гамма', 'Аниме-фильм', 2020],
    ['Дельта', 'Фильм', 2025],
    ['Чужая история', 'Фильм', 2026],
  ];
  for (const [name, category, year] of defs)
    ids.push(
      (
        await db.query(
          "insert into mg_movies(title,description,category,genre,year,duration,poster,backdrop)values($1,$2,$3,'Драма, Фантастика',$4,100,'/brand/moviemovie-logo.png','/brand/moviemovie-logo.png')returning id",
          [
            name + ' ' + stamp,
            'Личная история о том, что остаётся с нами после финальных титров. '.repeat(
              4,
            ),
            category,
            year,
          ],
        )
      ).rows[0].id,
    );
  for (const id of ids.slice(0, 4))
    await db.query('insert into mg_favorites(user_id,movie_id)values($1,$2)', [
      user.id,
      id,
    ]);
  for (const id of [ids[1], ids[3]])
    await db.query('insert into mg_bookmarks(user_id,movie_id)values($1,$2)', [
      user.id,
      id,
    ]);
  for (const id of [ids[0], ids[2]])
    await db.query('insert into mg_watches(user_id,movie_id)values($1,$2)', [
      user.id,
      id,
    ]);
  await db.query(
    'insert into mg_ratings(user_id,movie_id,value)values($1,$2,8.5),($1,$3,9.5)',
    [user.id, ids[0], ids[2]],
  );
  await db.query('insert into mg_bookmarks(user_id,movie_id)values($1,$2)', [
    other.id,
    ids[1],
  ]);
  await db.query('insert into mg_favorites(user_id,movie_id)values($1,$2)', [
    other.id,
    ids[1],
  ]);
  await db.query('update mg_users set username=$1,bio=$2 where id=$3', [
    'ИмяБезПробелов' + String(stamp).slice(-10),
    'Личный кинодневник. '.repeat(4),
    user.id,
  ]);
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  audit = await browserAudit(page, 'personal-cinema');
  audit.stage('shelf search and keyboard controls');
  const load = async (path) => {
    await page.goto(base + path);
    await page.waitForFunction(
      () =>
        document.querySelector('.app-shell')?.getAttribute('data-hud-busy') ===
        'false',
    );
  };
  const titles = async () =>
    page.locator('.personal-library-desk .film-card h3').allTextContents();
  const count = async (n) =>
    page.waitForFunction(
      (n) =>
        document.querySelectorAll('.personal-library-desk .film-card')
          .length === n,
      n,
    );
  audit.stage('real shelf layouts, persistence and navigation');
  const layoutGroup = page.getByRole('group', { name: 'Вид материалов', exact: true });
  const assertLayout = async (mode) => {
    const grid = page.locator('.personal-library-desk .film-grid');
    await page.waitForFunction((mode) => document.querySelector('.personal-library-desk .film-grid')?.classList.contains(`material-view-${mode}`), mode);
    const metrics = await grid.evaluate((node) => {
      const style = getComputedStyle(node), card = node.querySelector('.film-card');
      return {
        columns: style.gridTemplateColumns.split(' ').length,
        gap: parseFloat(style.columnGap),
        cardDisplay: getComputedStyle(card).display,
        overflow: node.scrollWidth > node.clientWidth + 1,
      };
    });
    assert.equal(metrics.overflow, false, `${mode}: no horizontal overflow`);
    if (mode === 'list') {
      assert.equal(metrics.columns, 1, 'List is actually a single column');
      assert.equal(metrics.cardDisplay, 'grid', 'List uses horizontal poster/text rows');
    } else {
      assert(metrics.columns >= 2, `${mode}: actual multi-column grid`);
    }
    assert.equal(await layoutGroup.getByRole('button', { name: { cards: 'Карточки', compact: 'Больше постеров', list: 'Список' }[mode], exact: true }).getAttribute('aria-pressed'), 'true');
    return metrics;
  };
  for (const [path, total] of [['/favorites', 4], ['/watchlist', 2]]) {
    await load(path);
    await count(total);
    const original = await titles();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      let cards;
      for (const [mode, label] of [['cards', 'Карточки'], ['compact', 'Больше постеров'], ['list', 'Список']]) {
        const button = layoutGroup.getByRole('button', { name: label, exact: true });
        await button.focus();
        await page.keyboard.press('Enter');
        const metrics = await assertLayout(mode);
        if (mode === 'cards') cards = metrics;
        if (mode === 'compact') {
          assert(metrics.columns > cards.columns || metrics.gap < cards.gap, 'Compact visibly changes density or spacing');
        }
        assert.deepEqual(await titles(), original, 'Layout does not filter or reorder the collection');
        assert.equal(await page.evaluate(() => localStorage.getItem('mg_material_view')), mode);
      }
      await page.reload();
      await waitForAppReady(page);
      await count(total);
      await assertLayout('list');
      await page.screenshot({ path: `${shots}/layout-${path.slice(1)}-${width}.png` });
    }
  }
  await page.locator('.personal-collection-nav a[href="/favorites"]').click();
  await count(4);
  await assertLayout('list');
  await layoutGroup.getByRole('button', { name: 'Карточки', exact: true }).click();
  await assertLayout('cards');
  await page.setViewportSize({ width: 1440, height: 1000 });
  audit.stage('shelf search and keyboard controls');
  await load('/favorites');
  await count(4);
  assert.equal(
    await page
      .locator('.personal-collection-nav a[aria-current]')
      .getAttribute('href'),
    '/favorites',
  );
  assert(
    !(await titles()).some((t) => t.includes('Чужая')),
    'No unowned title enters a personal shelf',
  );
  const query = page.getByRole('textbox', {
    name: 'Поиск в коллекции',
    exact: true,
  });
  assert.equal(await query.getAttribute('id'), await page.locator('.personal-library-search-label').getAttribute('for'));
  assert(await page.locator('.personal-library-search-label').isVisible());
  assert.match(await page.locator('.personal-library-results [role="status"]').innerText(), /Найдено 4 из 4 на полке/);
  await query.fill('Гамма');
  await count(1);
  assert.match(
    await page.locator('.personal-evening h2').innerText(),
    /^Гамма/,
  );
  assert.equal(await page.locator('.personal-library-filter-state').innerText(), 'Условий: 1');
  const clearSearch = page.getByRole('button', { name: 'Очистить поиск в коллекции', exact: true });
  await clearSearch.focus();
  await page.keyboard.press('Enter');
  await count(4);
  assert(await query.evaluate(el => el === document.activeElement), 'Clear returns keyboard focus to search');
  assert.equal(await page.locator('.personal-library-filter-state').innerText(), 'Без фильтров');
  await query.fill('Гамма');
  await count(1);
  await page
    .getByRole('combobox', { name: 'Формат коллекции', exact: true })
    .selectOption('Фильм');
  await count(0);
  assert.equal(await page.locator('.personal-library-filter-state').innerText(), 'Условий: 2');
  assert.equal(await page.getByRole('combobox', { name: 'Формат коллекции', exact: true }).getAttribute('data-active'), 'true');
  assert.equal(await page.locator('.personal-evening-cover').count(), 0);
  assert.equal(
    await page.locator('.personal-evening-empty a[href="/catalog"]').count(),
    0,
    'No unrelated catalog fallback for an empty filtered shelf',
  );
  await page
    .getByRole('button', { name: 'Показать всю коллекцию', exact: true })
    .click();
  await count(4);
  assert(await page.locator('.personal-library-desk').evaluate(el => el === document.activeElement), 'Empty-state reset retains a stable focus target');
  const sortOrder = page.getByRole('combobox', { name: 'Порядок коллекции', exact: true });
  await sortOrder.selectOption('title');
  assert.equal(await page.locator('.personal-library-filter-state').innerText(), 'Без фильтров', 'Sort is not a matching condition');
  const resetControls = page.locator('.personal-library-results').getByRole('button', { name: 'Сбросить фильтры', exact: true });
  await resetControls.focus();
  await page.keyboard.press('Enter');
  assert.equal(await sortOrder.inputValue(), 'collection');
  assert(await page.locator('.personal-library-desk').evaluate(el => el === document.activeElement), 'Sort-only reset does not strand focus');
  await page
    .getByRole('combobox', { name: 'Оценка в коллекции', exact: true })
    .selectOption('rated');
  await count(2);
  await page
    .getByRole('combobox', { name: 'Порядок коллекции', exact: true })
    .selectOption('mine');
  assert.match((await titles())[0], /^Гамма/);
  await page
    .getByRole('combobox', { name: 'Просмотр в коллекции', exact: true })
    .selectOption('unwatched');
  await count(0);
  await page
    .getByRole('button', { name: 'Показать всю коллекцию', exact: true })
    .click();
  await count(4);
  await page
    .getByRole('combobox', { name: 'Порядок коллекции', exact: true })
    .selectOption('year');
  assert.match((await titles())[0], /^Дельта/);
  const first = await page.locator('.personal-evening h2').innerText();
  await page
    .getByRole('button', { name: 'Следующая сохранённая история', exact: true })
    .click();
  assert.notEqual(
    await page.locator('.personal-evening h2').innerText(),
    first,
  );
  const quick = page.locator('dialog.movie-quick-view'),
    entry = page.locator('.personal-evening-story a');
  await entry.focus();
  const y = await page.evaluate(() => scrollY),
    url = page.url();
  await page.keyboard.press('Enter');
  await quick.waitFor();
  await page.keyboard.press('Escape');
  await quick.waitFor({ state: 'detached' });
  await page.waitForFunction((y) => Math.abs(scrollY - y) < 3, y);
  assert.equal(page.url(), url);
  assert(await entry.evaluate((e) => e === document.activeElement));
  assert.equal(
    await page
      .getByRole('combobox', { name: 'Порядок коллекции', exact: true })
      .inputValue(),
    'year',
  );
  // Real removal updates both shelves and profile, without touching another user's collection.
  await load('/watchlist');
  await count(2);
  const card = page.locator('.personal-library-desk .film-card').filter({
    has: page.getByRole('heading', { name: 'Бета ' + stamp, exact: true }),
  });
  await card.focus();
  await page.keyboard.press('Enter');
  await quick.waitFor();
  await quick.locator('.quick-save').click();
  await page.waitForFunction(
    () =>
      document.querySelector('.quick-save')?.getAttribute('aria-pressed') ===
        'false' && !document.querySelector('.quick-save')?.disabled,
  );
  await page.keyboard.press('Escape');
  await quick.waitFor({ state: 'detached' });
  await count(1);
  assert(
    await page
      .locator('#main-content')
      .evaluate((e) => e === document.activeElement),
    'Removed trigger restores focus to the main content',
  );
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_bookmarks where user_id=$1 and movie_id=$2',
        [user.id, ids[1]],
      )
    ).rows[0].n,
    0,
  );
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_bookmarks where user_id=$1 and movie_id=$2',
        [other.id, ids[1]],
      )
    ).rows[0].n,
    1,
  );
  await load('/favorites');
  await count(4);
  await page
    .locator('.personal-library-desk .film-card')
    .filter({
      has: page.getByRole('heading', { name: 'Бета ' + stamp, exact: true }),
    })
    .click();
  await quick.waitFor();
  await quick.locator('.quick-favorite').click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('.quick-favorite')
        ?.getAttribute('aria-pressed') === 'false' &&
      !document.querySelector('.quick-favorite')?.disabled,
  );
  await page.keyboard.press('Escape');
  await count(3);
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_favorites where user_id=$1 and movie_id=$2',
        [other.id, ids[1]],
      )
    ).rows[0].n,
    1,
  );
  await page.locator('.personal-library-desk .film-card').first().click();
  await quick.waitFor();
  await context.route('**/api/action', (r) =>
    r.fulfill({
      status: 500,
      json: { error: 'Intentional collection failure' },
    }),
  );
  await quick.locator('.quick-favorite').click();
  await quick.getByRole('alert').waitFor();
  await page.waitForFunction(
    () =>
      document
        .querySelector('.quick-favorite')
        ?.getAttribute('aria-pressed') === 'true' &&
      !document.querySelector('.quick-favorite')?.disabled,
  );
  await context.unroute('**/api/action');
  await page.keyboard.press('Escape');
  await count(3);
  await load('/profile');
  const sections = page.getByRole('navigation', { name: 'Разделы профиля' });
  assert.equal(await sections.locator('button').first().innerText(), 'Кинодневник');
  assert.equal(await sections.locator('button[aria-pressed="true"]').innerText(), 'Кинодневник');
  assert.equal(await sections.locator('button[data-utility="true"]').count(), 2);
  assert.equal(await page.locator('.cover-edit[data-primary="true"]').innerText(), 'Настроить профиль');
  assert.match(
    await page.locator('.profile-live-grid .personal-evening h2').innerText(),
    /^Дельта/,
  );
  await page
    .getByRole('button', { name: 'Настроить профиль', exact: true })
    .click();
  await page.locator('.customize-panel').waitFor();
  await page
    .getByRole('button', { name: 'Имя и описание', exact: true })
    .click();
  await page
    .locator('.customize-panel textarea')
    .fill('Сохранённое описание профиля');
  const posted = page.waitForResponse(
    (r) => r.url().endsWith('/api/action') && r.request().method() === 'POST',
  );
  await page
    .getByRole('button', { name: 'Сохранить оформление', exact: true })
    .click();
  assert.equal((await posted).status(), 200);
  await page.waitForFunction(
    () =>
      document.querySelector('.cover-main > p')?.textContent ===
      'Сохранённое описание профиля',
  );
  assert.equal(
    (await db.query('select bio from mg_users where id=$1', [user.id])).rows[0]
      .bio,
    'Сохранённое описание профиля',
  );
  await page.getByRole('button', { name: 'Готово', exact: true }).click();
  // Composition matrix: preserve full responsive controls, unique h1 and cover ownership.
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow'])
    for (const path of ['/profile', '/watchlist', '/favorites']) {
      await load(path);
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      audit.stage(`composition ${theme} ${path}`);
      if (path !== '/profile') {
        await page.getByRole('textbox', { name: 'Поиск в коллекции', exact: true }).fill('Драма');
        await page.getByRole('combobox', { name: 'Формат коллекции', exact: true }).selectOption('Фильм');
        assert.equal(await page.locator('.personal-library-filter-state').innerText(), 'Условий: 2');
      }
      for (const width of [320, 390, 600, 760, 800, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.waitForTimeout(100);
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          `${theme}/${path}/${width} document overflow`,
        );
        assert.equal(await page.locator('main h1').count(), 1);
        if (path === '/profile') {
          assert.equal(
            await page
              .locator('.personal-profile-stage .profile-cover')
              .count(),
            1,
          );
          assert.equal(
            await page
              .locator(
                '.profile-live-grid [data-hud-tile="evening"] .personal-evening',
              )
              .count(),
            1,
          );
          const clipped = await page
            .locator('.personal-profile .profile-cover')
            .evaluate((el) => {
              const b = el.getBoundingClientRect();
              return [
                ...el.querySelectorAll(
                  '.profile-name,.cover-side,.cover-main,.cover-edit',
                ),
              ].some((c) => {
                const r = c.getBoundingClientRect();
                return (
                  r.x < b.x - 1 ||
                  r.right > b.right + 1 ||
                  r.y < b.y - 1 ||
                  r.bottom > b.bottom + 1
                );
              });
            });
          assert(!clipped, `${theme}/${width} identity clipping`);
          assert.equal(
            await page.locator('.profile-live-grid > [data-hud-tile]').count(),
            9,
          );
        } else {
          assert(await page.locator('.personal-library-tools').evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${theme}/${width} search tools overflow`);
          const clearBox = await page.getByRole('button', { name: 'Очистить поиск в коллекции', exact: true }).boundingBox();
          assert(clearBox.width >= 44 && clearBox.height >= 44, 'Clear is a full touch target');
          const activeFormat = page.getByRole('combobox', { name: 'Формат коллекции', exact: true });
          assert.equal(await activeFormat.evaluate(el => getComputedStyle(el).borderInlineStartWidth), '3px');
          await page.getByRole('textbox', { name: 'Поиск в коллекции', exact: true }).focus();
          assert.equal(await page.locator('.personal-library-query').evaluate(el => getComputedStyle(el).outlineWidth), '2px', 'Search focus surrounds the whole control');
          assert.equal(await page.getByRole('textbox', { name: 'Поиск в коллекции', exact: true }).evaluate(el => getComputedStyle(el).outlineStyle), 'none', 'No nested focus ring');
          for (const field of await page
            .locator('.personal-library-controls select')
            .all()) {
            const b = await field.boundingBox();
            assert(
              b.x >= 0 && b.x + b.width <= width + 1 && b.height >= 42,
              `${theme}/${width} collection controls`,
            );
          }
        }
        await assertMaterialCovers(
          page,
          path === '/profile' ? '.profile-live-grid' : '.personal-library',
        );
        if (['dark', 'light'].includes(theme) && [390, 1440].includes(width)) {
          if (path !== '/profile') await page.locator('.personal-library-tools').screenshot({ path: `${shots}/controls-${path.slice(1)}-${theme}-${width}.png` });
          await page.evaluate(() => scrollTo(0, 0));
          await page.screenshot({
            path: `${shots}/${path.slice(1)}-${theme}-${width}.png`,
          });
        }
      }
    }
  // Existing profile subspaces remain reachable and do not pile up behind the diary.
  await load('/profile');
  await page.getByRole('button', { name: 'Титулы', exact: true }).click();
  assert.equal(await page.locator('.cinema-passport').count(), 0);
  await page.getByRole('button', { name: 'Кинодневник', exact: true }).click();
  await page.locator('.profile-atlas-disclosure > summary').click();
  await page.locator('.cinema-passport').waitFor();
  for (const style of [1, 2, 3, 4, 5]) {
    await page
      .locator('.personal-profile .profile-cover')
      .evaluate((el, value) => (el.dataset.style = String(value)), style);
    for (const width of [320, 760, 1182, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForTimeout(100);
      assert(
        await page
          .locator('.personal-profile .profile-cover')
          .evaluate((el) => {
            const box = el.getBoundingClientRect();
            return [
              ...el.querySelectorAll(
                '.cover-main,.cover-side,.profile-name,.cover-edit',
              ),
            ].every((child) => {
              const r = child.getBoundingClientRect();
              return (
                r.left >= box.left - 1 &&
                r.right <= box.right + 1 &&
                r.top >= box.top - 1 &&
                r.bottom <= box.bottom + 1
              );
            });
          }),
        `Owned cover skin ${style}/${width}`,
      );
    }
  }
  // An actually empty member shelf is distinct from a filtered-empty collection.
  for (const table of ['mg_bookmarks', 'mg_favorites'])
    await db.query(`delete from ${table} where user_id=$1`, [other.id]);
  await peer.addInitScript(() => {
    localStorage.setItem('mg_lang', 'en');
    localStorage.setItem('mg_season_mode', 'off');
  });
  const emptyPage = await peer.newPage();
  for (const path of ['/watchlist', '/favorites']) {
    await emptyPage.goto(base + path);
    await waitForAppReady(emptyPage);
    await emptyPage.locator('.personal-library-desk .empty-state').waitFor();
    assert((await emptyPage.locator('.personal-library-desk .empty-state p').innerText()).includes(path === '/watchlist' ? 'bookmark' : 'heart'));
    assert.equal(await emptyPage.locator('.personal-library-filter-state').innerText(), 'No filters');
    assert.equal(
      await emptyPage.locator('.film-card,.personal-evening-cover').count(),
      0,
    );
    await emptyPage
      .getByRole('textbox', { name: 'Search your collection', exact: true })
      .waitFor();
    assert.equal(
      await emptyPage
        .getByRole('combobox', { name: 'Collection format', exact: true })
        .locator('option[value="Аниме-фильм"]')
        .innerText(),
      'Anime films',
    );
  }
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_watches where user_id=$1',
        [user.id],
      )
    ).rows[0].n,
    2,
    'Browsing must not mark new watches',
  );
  // Guest gates must never reveal a previous member's shelf.
  const guest = await browser.newContext({ reducedMotion: 'reduce' }),
    g = await guest.newPage();
  for (const path of ['/profile', '/watchlist', '/favorites']) {
    await g.goto(base + path);
    await g
      .getByRole('button', {
        name: 'Войти или зарегистрироваться',
        exact: true,
      })
      .waitFor();
    assert.equal(
      await g.locator('.personal-library,.personal-profile').count(),
      0,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS personal cinema: actual cards/compact/list on favorites + watchlist at mobile/desktop widths, keyboard selection, reload/navigation persistence and stable collection order; visible search label, active condition count/select markers, keyboard clear/reset and sort-only reset, shelf-specific empty instructions; owned shelves/query/format/watch/my-rating/sorts/empty reset; filtered manual spotlight; quick-view state/focus and removed-trigger fallback; real ownership-safe removal + failed-action rollback; saved profile text/subspaces; five themes × eight widths × three pages; no automatic watches; all five owned cover skins; actual empty shelves/English; guest gates.',
  );
  await audit.finish();
  await guest.close();
  await peer.close();
  await context.close();
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  for (const table of [
    'mg_bookmarks',
    'mg_favorites',
    'mg_ratings',
    'mg_watches',
  ])
    await db.query(`delete from ${table} where user_id=any($1::int[])`, [
      users,
    ]);
  if (ids.length)
    await db.query('delete from mg_movies where id=any($1::int[])', [ids]);
  await browser.close();
  await db.end();
}
