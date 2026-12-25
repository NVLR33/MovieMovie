// Production catalog facets and controls; SQL fixtures are restricted to marker-guarded localhost.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Client } from 'pg';
import {
  chooseTheme,
  openSettings,
  closeSettings,
} from '../integration/settings-controls.mjs';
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
      (arg) => !['--single-process', '--disable-web-security'].includes(arg),
    ),
    headless: true,
  }),
  ids = [];
let userId;
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    reducedMotion: 'reduce',
  });
  await context.addInitScript(() => {
    localStorage.setItem('mg_season_mode', 'off');
  });
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /hydration|Minified React error/i.test(message.text())
    )
      errors.push(message.text());
  });
  const stamp = Date.now(),
    studio = 'DiscoveryFixture' + stamp,
    signup = await context.request.post(base + '/api/auth', {
      data: {
        action: 'register',
        email: `discovery-${stamp}@example.test`,
        username: `Discovery${stamp}`,
        password: 'discovery-isolated-browser-password',
      },
    });
  assert.equal(signup.status(), 200);
  userId = (await signup.json()).user.id;
  const defs = [
    ['Драма', 'Фильм', 'Драма, ДРАМА, Детектив', 1959, 9, 'tears'],
    ['Комедия', 'Сериал', 'Комедия, Драма', 2020, 8, 'popcorn'],
    ['Аниме-сериал', 'Аниме-сериал', 'Фэнтези, Приключения', 2022, 7, 'cozy'],
    ['Аниме-фильм', 'Аниме-фильм', 'Фантастика, Приключения', 2023, 6, 'mind'],
    ['Триллер', 'Фильм', 'Триллер, Боевик, Ужасы, Нуар', 2024, 5, 'grip'],
    ['Мелодрама', 'Фильм', 'Мелодрама, Семейный, Мюзикл', 2020, 4, 'night'],
    ['Исторический', 'Сериал', 'Исторический', 2024, 3, 'cozy'],
  ];
  for (const [label, category, genre, year, views, mood] of defs) {
    const id = (
      await db.query(
        "insert into mg_movies(title,description,category,genre,studio,year,duration,poster,views,mood)values($1,'Catalog discovery fixture',$2,$3,$4,$5,90,'/brand/moviemovie-logo.png',$6,$7)returning id",
        ['Плитка ' + label, category, genre, studio, year, views, mood],
      )
    ).rows[0].id;
    ids.push(id);
    await db.query(
      'insert into mg_ratings(user_id,movie_id,value)values($1,$2,$3)',
      [userId, id, views],
    );
  }
  for (let n = 0; n < ids.length; n++)
    await db.query(
      'update mg_movies set duration=$1,country=$2,trailer_url=$3 where id=$4',
      [
        [90, 45, 24, 151, 120, 0, 50][n],
        n % 2 ? 'Япония, США' : 'Россия',
        n === 0 ? 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' : '',
        ids[n],
      ],
    );
  await db.query('insert into mg_watches(user_id,movie_id)values($1,$2)', [
    userId,
    ids[0],
  ]);
  // The primary mood filter now uses actual rating impressions, not editorial tags.
  await db.query('insert into mg_movie_emotions(user_id,movie_id,emotions)values($1,$2,$3)', [
    userId, ids[0], ['moved'],
  ]);
  const fixtureUrl = base + '/catalog?studio=' + studio,
    genreGroup = page.getByRole('group', {
      name: 'Быстрый выбор жанра',
      exact: true,
    }),
    formats = page.getByRole('group', { name: 'Тип материала', exact: true }),
    panel = page.locator('#catalog-precise-filters'),
    chips = page.getByRole('group', { name: 'Выбранные фильтры', exact: true });
  async function titles() {
    return (
      await page.locator('.film-grid > .film-card h3').allTextContents()
    ).sort();
  }
  async function expectTitles(expected) {
    await page.waitForFunction(
      (n) => document.querySelectorAll('.film-grid > .film-card').length === n,
      expected.length,
    );
    assert.deepEqual(await titles(), expected.map((s) => 'Плитка ' + s).sort());
    const preview = page.locator('.catalog-screening');
    if (expected.length) {
      await preview.waitFor();
      assert(
        expected
          .map((s) => 'Плитка ' + s)
          .includes(await preview.locator('h2').innerText()),
        'Spotlight belongs to the current filtered results',
      );
      assert.equal(
        await preview
          .getByRole('button', {
            name: 'Следующая история в выборке',
            exact: true,
          })
          .isDisabled(),
        expected.length < 2,
      );
    } else
      assert.equal(
        await preview.count(),
        0,
        'No unrelated title for an empty selection',
      );
  }
  async function count(genre) {
    return Number(
      await genreGroup
        .getByRole('button', { name: 'Жанр: ' + genre, exact: true })
        .locator('.catalog-genre-tile-top > small')
        .innerText()
        .then((s) => s.match(/^\d+/)?.[0]),
    );
  }
  async function load(url = fixtureUrl) {
    await page.goto(url);
    await page.locator('.hud-xp-chip').waitFor();
    await genreGroup.waitFor();
    await page.waitForFunction(
      () => document.documentElement.dataset.season === 'off',
    );
    await page.evaluate(() => document.fonts.ready);
  }
  await load(base + '/catalog');
  assert.equal(await panel.isVisible(), false);
  assert.equal(
    await page
      .getByRole('combobox', { name: 'Сортировка', exact: true })
      .isVisible(),
    true,
  );
  await load();
  assert.equal(await page.locator('.catalog-console .catalog-active-filters').count(), 0);
  assert.equal(await page.locator('#catalog-results .catalog-active-filters').count(), 1);
  assert.equal(await page.getByLabel('Поиск в каталоге', { exact: true }).getAttribute('id'), await page.locator('.catalog-query-field > label').getAttribute('for'));
  assert.equal(await panel.locator('.catalog-studio-filter').getAttribute('data-filter-active'), 'true');
  assert.equal(await page.locator('.catalog-all-filters').getAttribute('data-filter-active'), 'true');
  await expectTitles(defs.map((d) => d[0]));
  // Category tiles count the current search/filter context, not the active format.
  assert.equal(await formats.getByRole('button').count(), 7);
  for (const [category, label] of [['Все', 'Всё'], ['Фильм', 'Фильмы'], ['Сериал', 'Сериалы'], ['Мультфильм', 'Мультфильмы'], ['Мультсериал', 'Мультсериалы'], ['Аниме-сериал', 'Аниме-сериалы'], ['Аниме-фильм', 'Аниме-фильмы']]) {
    const tile = formats.getByRole('button', { name: label, exact: true });
    const expected = category === 'Все' ? defs : defs.filter(d => d[1] === category);
    assert.equal(Number(await tile.locator('.catalog-category-count').innerText()), expected.length);
    await tile.click();
    await expectTitles(expected.map(d => d[0]));
    assert.equal(await tile.getAttribute('aria-pressed'), 'true');
    assert.equal(Number(await formats.locator('[data-category="Все"] .catalog-category-count').innerText()), defs.length);
    if (category !== 'Все') {
      await tile.focus();
      await page.keyboard.press('Space');
      await expectTitles(defs.map(d => d[0]));
      assert.equal(await formats.getByRole('button', { name: 'Всё', exact: true }).getAttribute('aria-pressed'), 'true');
    }
  }
  await page.getByRole('textbox', { name: 'Поиск в каталоге', exact: true }).fill('Плитка Аниме');
  assert.equal(Number(await formats.locator('[data-category="Все"] .catalog-category-count').innerText()), 2);
  assert.equal(Number(await formats.locator('[data-category="Фильм"] .catalog-category-count').innerText()), 0);
  await page.getByRole('textbox', { name: 'Поиск в каталоге', exact: true }).fill('');
  assert.equal(await count('Все жанры'), 7);
  assert.equal(await count('Драма'), 2);
  assert.equal(await count('Комедия'), 1);
  for (const name of ['Ужасы', 'Мелодрама', 'Семейный', 'Исторический', 'Биография', 'Документальный', 'Криминал', 'Военный', 'Музыка', 'Мюзикл', 'Спорт', 'Вестерн']) {
    assert.equal(await genreGroup.getByRole('button', { name: 'Жанр: ' + name, exact: true }).count(), 1, name);
  }
  assert.equal(await genreGroup.getByRole('button').count(), 21, '20 basic genres plus reset');
  assert.equal(await genreGroup.getByRole('button', { name: 'Жанр: Нуар', exact: true }).count(), 0);
  // Basic genres stay immediately usable; custom tags belong to precise filters.
  for (const [name, expected] of [['Ужасы', 'Триллер'], ['Семейный', 'Мелодрама'], ['Мюзикл', 'Мелодрама']]) {
    const tile = genreGroup.getByRole('button', { name: 'Жанр: ' + name, exact: true });
    assert.equal(await count(name), 1);
    await tile.click();
    await expectTitles([expected]);
    assert.equal(await tile.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getByRole('combobox', { name: 'Жанр', exact: true }).inputValue(), name);
    assert.equal(await count('Все жанры'), 7, 'Alternative genre counts ignore selected genre');
    await tile.click();
    await expectTitles(defs.map((d) => d[0]));
    assert.equal(await page.getByRole('combobox', { name: 'Студия', exact: true }).inputValue(), studio);
  }
  await page.getByRole('combobox', { name: 'Жанр', exact: true }).selectOption('Нуар');
  await expectTitles(['Триллер']);
  assert.equal(await genreGroup.getByRole('button').count(), 21, 'Custom selection must not add a tile');
  await load(fixtureUrl + '&genre=' + encodeURIComponent('Нуар'));
  await expectTitles(['Триллер']);
  assert.equal(await genreGroup.getByRole('button').count(), 21, 'Deep link must not add a tile');
  await page.getByRole('combobox', { name: 'Жанр', exact: true }).selectOption('Все жанры');
  await genreGroup
    .getByRole('button', { name: 'Жанр: Драма', exact: true })
    .click();
  await expectTitles(['Драма', 'Комедия']);
  assert.equal(
    await page
      .getByRole('combobox', { name: 'Жанр', exact: true })
      .inputValue(),
    'Драма',
  );
  assert.equal(
    await count('Комедия'),
    1,
    'Alternative genre counts ignore selected genre',
  );
  assert.equal(await count('Все жанры'), 7);
  await chips
    .getByRole('button', { name: 'Снять фильтр: Жанр — Драма', exact: true })
    .waitFor();
  await genreGroup
    .getByRole('button', { name: 'Жанр: Драма', exact: true })
    .click();
  await expectTitles(defs.map((d) => d[0]));
  assert.equal(
    await page
      .getByRole('combobox', { name: 'Студия', exact: true })
      .inputValue(),
    studio,
    'Toggle preserves unrelated filters',
  );
  await page
    .getByRole('combobox', { name: 'Жанр', exact: true })
    .selectOption('Триллер');
  await expectTitles(['Триллер']);
  assert.equal(
    await genreGroup
      .getByRole('button', { name: 'Жанр: Триллер', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  );
  await chips
    .getByRole('button', { name: 'Снять фильтр: Жанр — Триллер', exact: true })
    .click();
  await expectTitles(defs.map((d) => d[0]));
  await formats
    .getByRole('button', { name: 'Аниме-сериалы', exact: true })
    .click();
  await expectTitles(['Аниме-сериал']);
  assert.equal(await count('Приключения'), 1);
  assert.equal(await count('Драма'), 0);
  await formats
    .getByRole('button', { name: 'Аниме-фильмы', exact: true })
    .click();
  await expectTitles(['Аниме-фильм']);
  await chips
    .getByRole('button', {
      name: 'Снять фильтр: Тип — Аниме-фильмы',
      exact: true,
    })
    .click();
  await page
    .getByRole('combobox', { name: 'Год', exact: true })
    .selectOption('before1960');
  assert.equal(await count('Драма'), 1);
  await genreGroup
    .getByRole('button', { name: 'Жанр: Драма', exact: true })
    .click();
  await expectTitles(['Драма']);
  await chips
    .getByRole('button', { name: 'Снять фильтр: Год — До 1960', exact: true })
    .click();
  await expectTitles(['Драма', 'Комедия']);
  await page.getByRole('button', { name: 'Растрогал', exact: true }).click();
  await expectTitles(['Драма']);
  assert.equal(await count('Комедия'), 0);
  await page.getByRole('button', { name: 'Растрогал', exact: true }).click();
  await expectTitles(['Драма', 'Комедия']);
  await page
    .getByRole('combobox', { name: 'Статус просмотра', exact: true })
    .selectOption('watched');
  await expectTitles(['Драма']);
  assert.equal(await count('Комедия'), 0);
  await chips
    .getByRole('button', {
      name: 'Снять фильтр: Просмотр — Просмотренные',
      exact: true,
    })
    .click();
  await page
    .getByRole('combobox', { name: 'Минимальный рейтинг', exact: true })
    .selectOption('9');
  await expectTitles(['Драма']);
  await chips
    .getByRole('button', { name: 'Снять фильтр: Рейтинг — 9+', exact: true })
    .click();
  await page
    .getByRole('textbox', { name: 'Поиск в каталоге', exact: true })
    .fill('Комедия');
  await expectTitles(['Комедия']);
  assert.equal(await count('Все жанры'), 1);
  await page
    .getByRole('button', { name: 'Очистить поиск в каталоге', exact: true })
    .click();
  await expectTitles(['Драма', 'Комедия']);
  await chips
    .getByRole('button', { name: 'Снять фильтр: Жанр — Драма', exact: true })
    .click();
  await page
    .getByRole('combobox', { name: 'Жанр', exact: true })
    .selectOption('Исторический');
  await expectTitles(['Исторический']);
  assert.equal(
    await genreGroup
      .getByRole('button', { name: 'Жанр: Исторический', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  );
  await chips
    .getByRole('button', {
      name: 'Снять фильтр: Жанр — Исторический',
      exact: true,
    })
    .click();
  assert.equal(
    await genreGroup
      .getByRole('button', { name: 'Жанр: Исторический', exact: true })
      .getAttribute('aria-pressed'),
    'false',
    'Genres remain available after their active filter is removed',
  );
  // Zero facets stay operable and recover by removing the single conflicting condition.
  await page
    .getByRole('combobox', { name: 'Год', exact: true })
    .selectOption('before1960');
  await genreGroup
    .getByRole('button', { name: 'Жанр: Боевик', exact: true })
    .click();
  await page
    .getByRole('heading', { name: 'Пока ничего не найдено', exact: true })
    .waitFor();
  await chips
    .getByRole('button', { name: 'Снять фильтр: Жанр — Боевик', exact: true })
    .click();
  await expectTitles(['Драма']);
  await page.getByRole('button', { name: 'Все фильтры', exact: true }).click();
  assert.equal(await panel.isVisible(), false);
  assert.equal(await chips.isVisible(), true);
  await chips
    .getByRole('button', { name: 'Снять фильтр: Год — До 1960', exact: true })
    .click();
  await expectTitles(defs.map((d) => d[0]));
  await page
    .getByRole('combobox', { name: 'Сортировка', exact: true })
    .selectOption('old');
  assert.equal(
    (await page.locator('.film-grid h3').allTextContents())[0],
    'Плитка Драма',
  );
  await chips
    .getByRole('button', {
      name: 'Снять фильтр: Порядок — Сначала старые',
      exact: true,
    })
    .click();
  assert.equal(
    await page
      .getByRole('combobox', { name: 'Сортировка', exact: true })
      .inputValue(),
    'popular',
  );
  // Keyboard selection uses standard buttons, and the rail stays within page bounds.
  const comedy = genreGroup.getByRole('button', {
    name: 'Жанр: Комедия',
    exact: true,
  });
  await comedy.focus();
  await page.keyboard.press('Enter');
  await expectTitles(['Комедия']);
  await page.keyboard.press('Enter');
  await expectTitles(defs.map((d) => d[0]));
  fs.mkdirSync('/tmp/mm-catalog-screenshots', { recursive: true });
  await chooseTheme(page, 'Тёмная');
  const capture = {
    animations: 'disabled',
    style: '.topbar,.mobile-bottom-nav{visibility:hidden!important;}',
  };
  await page.locator('.catalog-discovery').screenshot({
    path: '/tmp/mm-catalog-screenshots/catalog-dark.png',
    ...capture,
  });
  async function wholeGenreCards() {
    await page.waitForFunction(() => {
      const track = document.querySelector('.catalog-genre-track');
      const rect = track.getBoundingClientRect(), style = getComputedStyle(track);
      const left = rect.left + parseFloat(style.paddingLeft), right = rect.right - parseFloat(style.paddingRight);
      return [...track.children].every(tile => {
        const box = tile.getBoundingClientRect();
        return box.right <= left + 1 || box.left >= right - 1 || (box.left >= left - 1 && box.right <= right + 1);
      });
    });
  }
  for (const width of [320, 360, 390, 600, 760, 1024, 1280, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await wholeGenreCards();
    await page.waitForFunction(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    );
    assert(
      await page
        .locator('.catalog-discovery')
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      `Discovery overflow ${width}`,
    );
    assert(await formats.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `Category overflow ${width}`);
    for (const tile of await formats.getByRole('button').all()) {
      const box = await tile.boundingBox();
      assert(box && box.width >= 44 && box.height >= 44, `Category touch target ${width}`);
    }
    await page
      .getByRole('button', { name: 'Все фильтры', exact: true })
      .click();
    assert(await panel.isVisible());
    assert(
      await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      `Precise overflow ${width}`,
    );
    await page
      .getByRole('button', { name: 'Все фильтры', exact: true })
      .click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .locator('.catalog-genre-track')
    .evaluate((el) => el.scrollTo({ left: 0, behavior: 'instant' }));
  await page
    .getByRole('button', { name: 'Следующие жанры', exact: true })
    .click();
  await page.waitForFunction(
    () => document.querySelector('.catalog-genre-track').scrollLeft > 0,
  );
  await wholeGenreCards();
  await page
    .getByRole('button', { name: 'Предыдущие жанры', exact: true })
    .click();
  await page.waitForFunction(
    () => document.querySelector('.catalog-genre-track').scrollLeft <= 2,
  );
  await wholeGenreCards();
  const firstGenre = genreGroup.getByRole('button', { name: 'Жанр: Все жанры', exact: true });
  await firstGenre.focus();
  assert(await firstGenre.evaluate(tile => {
    const card = tile.getBoundingClientRect(), rail = tile.parentElement.getBoundingClientRect(), mark = tile.querySelector('.catalog-genre-check').getBoundingClientRect();
    return card.left >= rail.left + 4 && card.right <= rail.right - 4 && mark.left >= card.left && mark.right <= card.right;
  }), 'First card, focus ring and selected badge stay inside the rail');
  await page.locator('.catalog-discovery').screenshot({
    path: '/tmp/mm-catalog-screenshots/catalog-mobile.png',
    ...capture,
  });
  await page.locator('.catalog-category-hub').screenshot({path: '/tmp/mm-catalog-screenshots/categories-mobile.png', ...capture});
  await chooseTheme(page, 'Светлая');
  await page.locator('.catalog-category-hub').screenshot({path: '/tmp/mm-catalog-screenshots/categories-light-mobile.png', ...capture});
  await page.locator('.catalog-discovery').screenshot({
    path: '/tmp/mm-catalog-screenshots/catalog-light-mobile.png',
    ...capture,
  });
  await page.getByRole('button', { name: 'Все фильтры', exact: true }).click();
  await panel.screenshot({
    path: '/tmp/mm-catalog-screenshots/catalog-precise-mobile.png',
    ...capture,
  });
  await page
    .getByRole('textbox', { name: 'Поиск в каталоге', exact: true })
    .fill('a'.repeat(180));
  assert(await chips.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await page
    .getByRole('button', { name: 'Сбросить фильтры', exact: true })
    .click();
  assert.equal(await chips.count(), 0);
  await page.waitForFunction(() => document.activeElement === document.getElementById('catalog-results'));
  assert.equal(
    await page
      .getByRole('textbox', { name: 'Поиск в каталоге', exact: true })
      .inputValue(),
    '',
  );
  assert.equal(
    await page
      .getByRole('combobox', { name: 'Студия', exact: true })
      .inputValue(),
    'Все студии',
  );
  // Existing collection/deep links retain exact state and counts after reload.
  await load(
    fixtureUrl +
      '&genre=' +
      encodeURIComponent('Драма') +
      '&category=' +
      encodeURIComponent('Фильм') +
      '&year=before1960&minRating=8&watch=watched&sort=rating',
  );
  await expectTitles(['Драма']);
  assert.equal(await count('Драма'), 1);
  await page.reload();
  await page.locator('.hud-xp-chip').waitFor();
  await expectTitles(['Драма']);
  assert.equal(
    await genreGroup
      .getByRole('button', { name: 'Жанр: Драма', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  );
  // New catalog lenses and routes preserve the unrelated studio selection.
  await load();
  const route = (id) => page.locator(`.catalog-route[data-route="${id}"]`);
  assert.match(await route('short').innerText(), /1 в выборке/);
  await route('short').click();
  await expectTitles(['Драма']);
  assert.equal(await route('short').getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Шаг назад', exact: true }).click();
  await expectTitles(defs.map((d) => d[0]));
  await route('long').click();
  await expectTitles(['Аниме-фильм']);
  await route('long').click();
  await route('trailer').click();
  await expectTitles(['Драма']);
  await route('trailer').click();
  await page
    .getByRole('combobox', { name: 'Страна производства', exact: true })
    .selectOption('Япония');
  await expectTitles(['Комедия', 'Аниме-фильм', 'Мелодрама']);
  await page
    .getByRole('combobox', { name: 'Длительность фильма', exact: true })
    .selectOption('long');
  await expectTitles(['Аниме-фильм']);
  await page
    .getByRole('combobox', { name: 'Эпоха кино', exact: true })
    .selectOption('before1990');
  await expectTitles([]);
  await page.getByRole('button', { name: 'Шаг назад', exact: true }).click();
  await expectTitles(['Аниме-фильм']);
  await load(
    fixtureUrl +
      '&runtime=short&era=before1990&country=' +
      encodeURIComponent('Россия') +
      '&trailer=yes',
  );
  await expectTitles(['Драма']);
  await page.reload();
  await expectTitles(['Драма']);
  await page.evaluate(() => {
    window.__copied = '';
    navigator.clipboard.writeText = async (text) => {
      window.__copied = text;
    };
  });
  await page
    .getByRole('button', { name: 'Ссылка на выборку', exact: true })
    .click();
  await page
    .getByText('Ссылка на выборку скопирована', { exact: true })
    .waitFor();
  const shared = new URL(await page.evaluate(() => window.__copied));
  assert.equal(shared.searchParams.get('runtime'), 'short');
  assert.equal(shared.searchParams.get('studio'), studio);
  await load(shared.href);
  await expectTitles(['Драма']);
  await load();
  const spotlight = page.locator('.catalog-screening h2'),
    beforeNext = await spotlight.innerText();
  await page
    .getByRole('button', { name: 'Следующая история в выборке', exact: true })
    .click();
  assert.notEqual(await spotlight.innerText(), beforeNext);
  assert((await titles()).includes(await spotlight.innerText()));
  // Catalog-only preferences: a journal or shelf never replaces personal library layouts.
  const views = page.getByRole('group', { name: 'Вид каталога', exact: true });
  await page.evaluate(() => localStorage.setItem('mg_material_view', 'list'));
  for (const theme of ['Тёмная', 'Светлая']) {
    await chooseTheme(page, theme);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForFunction((w) => innerWidth === w, width);
      for (const [mode, label] of [
        ['editorial', 'Журнал'],
        ['shelf', 'Кинополка'],
      ]) {
        await views.getByRole('button', { name: label, exact: true }).click();
        const grid = page.locator('.material-view-' + mode);
        await grid.waitFor();
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          `overflow ${theme}/${width}/${mode}`,
        );
        if (mode === 'editorial')
          assert.equal(
            await grid.locator('.card-list-description').first().isVisible(),
            true,
          );
        if (mode === 'shelf') {
          await grid.focus();
          await page.keyboard.press('ArrowRight');
          await page.waitForFunction(
            () => document.querySelector('.material-view-shelf').scrollLeft > 0,
          );
          await page
            .getByRole('button', {
              name: 'Листать кинополку назад',
              exact: true,
            })
            .click();
          await page.waitForFunction(
            () =>
              document.querySelector('.material-view-shelf').scrollLeft <= 2,
          );
        }
        if (width === 390 || width === 1440)
          await page.locator('.catalog-canvas').screenshot({
            path: `/tmp/mm-catalog-screenshots/${mode}-${theme}-${width}.png`,
            ...capture,
          });
      }
    }
  }
  await page.reload();
  await page.locator('.material-view-shelf').waitFor();
  assert.equal(
    await page.evaluate(() => localStorage.getItem('mg_material_view')),
    'list',
  );
  await views.getByRole('button', { name: 'Карточки', exact: true }).click();
  await load(
    fixtureUrl + '&genre=' + encodeURIComponent('Драма') + '&sort=rating',
  );
  assert.equal(await page.locator('.catalog-sort select').getAttribute('data-filter-active'), 'true');
  assert.match(await page.locator('.catalog-result-summary > span').innerText(), /Всего в каталоге: \d+/);
  // Keep keyboard focus in the selection while removing it, including the final chip.
  const selected = page.locator('.catalog-active-chips button');
  assert.equal(await selected.count(), 3);
  await selected.first().focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement === document.querySelector('.catalog-active-chips button'));
  assert.equal(await selected.count(), 2);
  assert.match(await selected.first().getAttribute('aria-label'), /Студия/);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement === document.querySelector('.catalog-active-chips button'));
  assert.equal(await selected.count(), 1);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement === document.getElementById('catalog-results'));
  assert.equal(await chips.count(), 0);
  assert.equal(await page.locator('.catalog-all-filters').getAttribute('data-filter-active'), 'false');
  assert.equal(await page.locator('.catalog-sort select').getAttribute('data-filter-active'), 'false');
  // Isolated five-theme control matrix, preserving the existing page composition.
  await load(fixtureUrl + '&genre=' + encodeURIComponent('Драма') + '&sort=rating');
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
    for (const width of [320, 390, 760, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
      for (const selector of ['.catalog-query-field', '.catalog-active-filters', '.catalog-results-toolbar', '.catalog-sort']) {
        assert(await page.locator(selector).evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${selector} fits ${theme}/${width}`);
      }
      assert(await page.locator('.catalog-result-summary > span').isVisible());
      const searchBox = await page.locator('.catalog-search').boundingBox();
      assert(searchBox.height >= 44, 'search remains touch sized');
      if (['dark', 'light'].includes(theme) && [390, 1440].includes(width)) {
        await page.locator('.catalog-console').screenshot({ path: `/tmp/mm-catalog-screenshots/controls-${theme}-${width}.png`, ...capture });
        await page.locator('.catalog-result-deck').screenshot({ path: `/tmp/mm-catalog-screenshots/results-${theme}-${width}.png`, ...capture });
      }
    }
  }
  const settings = await openSettings(page);
  await settings.getByRole('radio', { name: 'English', exact: true }).check();
  await settings.getByText('Settings applied.', { exact: true }).waitFor();
  await closeSettings(page);
  await page
    .getByRole('group', { name: 'Quick genre selection', exact: true })
    .waitFor();
  assert.equal(
    await page
      .getByRole('combobox', { name: 'Sort order', exact: true })
      .inputValue(),
    'rating',
  );
  assert.equal(
    await page
      .getByRole('button', { name: 'Genre: Drama', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  );
  const guest = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    }),
    gp = await guest.newPage();
  gp.on('pageerror', (e) => errors.push(e.message));
  await gp.goto(fixtureUrl);
  await gp.getByRole('button', { name: 'Жанр: Драма', exact: true }).click();
  await gp.waitForFunction(
    () => document.querySelectorAll('.film-grid > .film-card').length === 2,
  );
  assert.equal(await gp.locator('.auth-modal').count(), 0);
  await guest.close();
  assert.deepEqual(errors, []);
  console.log(
    'Passed production catalog discovery: category count tiles/toggle/keyboard/search/touch targets, exact/contextual/deduplicated counts, synchronized tile/select/chips, anime formats, intersections/query/mood/rating/watch, custom and zero genres, individual/full reset and keyboard focus, result-adjacent selected controls, visible sort/total/active fields across five themes, runtime/era/country/trailer routes, undo/share/reload, manual next title from matching results, journal/shelf isolation and keyboard scroll, 8 widths/light/dark/EN, guest access and no runtime/hydration errors. Screenshots /tmp/mm-catalog-screenshots',
  );
} finally {
  if (ids.length) {
    await db.query('delete from mg_ratings where movie_id=any($1::int[])', [
      ids,
    ]);
    await db.query('delete from mg_watches where movie_id=any($1::int[])', [
      ids,
    ]);
    await db.query('delete from mg_movies where id=any($1::int[])', [ids]);
  }
  if (userId) await db.query('delete from mg_users where id=$1', [userId]);
  await browser.close();
  await db.end();
}
