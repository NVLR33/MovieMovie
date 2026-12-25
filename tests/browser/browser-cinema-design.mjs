// Read-only production UI fixtures: original artwork, not a claim about the live catalog.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
const deps = createRequire(
  process.env.UI_TEST_DEPS
    ? resolve(process.env.UI_TEST_DEPS, 'package.json')
    : import.meta.url,
);
const { chromium: pw } = deps('playwright-core'),
  chromium = deps('@sparticuz/chromium').default;
const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const snapshot = await (await fetch(base + '/api/data')).json();
assert(
  snapshot.films.length >= 2,
  'Needs the existing isolated catalog fixture',
);
const designs = [
  ['За горизонтом', 'orbital-relic'],
  ['Тихая гавань', 'quiet-harbor'],
  ['Последний дубль', 'last-take'],
  ['После полуночи', 'midnight-screen'],
  ['Неоновый след', 'neon-pursuit'],
  ['Выше титров', 'above-credits'],
];
const films = Array.from({ length: 12 }, (_, i) => ({
  ...snapshot.films[i % 2],
  id: i < 2 ? snapshot.films[i].id : 900000 + i,
  title: designs[i % 6][0] + (i >= 6 ? ' · другая история' : ''),
  originalTitle: 'A different perspective',
  description:
    'Иногда одно небольшое решение открывает целый мир. История о любопытстве, неожиданных встречах и возвращении к тому, что действительно важно.',
  category: 'Фильм',
  genre: 'Драма, Приключения',
  studio: 'Тестовая студия',
  director: 'Автор тестового материала',
  country: 'Франция',
  poster: `/images/collectibles/${designs[i % 6][1]}-card-low-poly.webp`,
  backdrop: '/images/design/cinema-sculpture-1280.webp',
  rating: 8.8 - i * 0.2,
  ratingCount: 5,
  ratingDist: { 9: 5 },
  duration: 106,
  year: 2024,
  ageRating: '12+',
  featured: i < 4,
  playbackUrl: 'https://rutube.ru/video/0123456789abcdef0123456789abcdef/',
  trailerUrl: null,
}));
const browser = await pw.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter(
    (a) => !['--single-process', '--disable-web-security'].includes(a),
  ),
  headless: true,
});
const shots = '/tmp/mm-cinema-design';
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
  await context.route('**/api/data', (r) =>
    r.fulfill({
      json: {
        ...snapshot,
        films,
        user: null,
        bookmarks: [],
        favoriteIds: [],
        ratings: [],
        watches: [],
        comments: [],
      },
    }),
  );
  await context.route('**/api/pulse*', (r) =>
    r.fulfill({
      json: {
        films,
        weeklyLeaders: snapshot.weeklyLeaders,
        weeklyPulse: snapshot.weeklyPulse,
      },
    }),
  );
  const remote = [],
    writes = [],
    errors = [];
  await context.route('https://rutube.ru/**', (r) => {
    remote.push(r.request().url());
    return r.fulfill({
      contentType: 'text/html',
      body: '<p>Isolated player fixture, not live playback.</p>',
    });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).pathname.startsWith('/api/'))
      writes.push(r.url());
  });
  const load = async (path) => {
    await page.goto(base + path);
    await page.waitForFunction(
      () =>
        document.querySelector('.app-shell')?.getAttribute('data-hud-busy') ===
        'false',
    );
    await page.evaluate(() => document.fonts.ready);
  };
  for (const path of ['/', '/discover', '/catalog', `/movie/${films[0].id}`]) {
    await load(path);
    for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      for (const width of [320, 390, 760, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.waitForTimeout(70);
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          `${path} ${theme}/${width} fits`,
        );
        const selector =
          path === '/'
            ? '.welcome-hero'
            : path === '/discover'
              ? '.spotlight-stage'
              : path === '/catalog'
                ? '.catalog-editorial-head'
                : '.detail-hero';
        const opening = page.locator(selector);
        assert(await opening.isVisible());
        const heading = opening.locator('h1');
        assert.equal(await heading.count(), 1);
        assert(
          await heading.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
          'complete heading fits',
        );
        if (['dark', 'light'].includes(theme) && [390, 1440].includes(width)) {
          await page.evaluate(() => scrollTo(0, 0));
          await page.screenshot({
            path: `${shots}/${path === '/' ? 'welcome' : path === '/discover' ? 'home' : path === '/catalog' ? 'catalog' : 'detail'}-${theme}-${width}.png`,
            fullPage: false,
          });
        }
      }
    }
  }
  await load('/discover');
  const before = await page.locator('.spotlight-story h1').innerText();
  await page
    .getByRole('button', { name: 'Следующая история', exact: true })
    .click();
  assert.notEqual(
    await page.locator('.spotlight-story h1').innerText(),
    before,
  );
  assert.equal(
    await page.locator('.spotlight-posters [aria-pressed=true]').count(),
    1,
  );
  await load(`/movie/${films[0].id}`);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .locator('.detail-play-actions')
    .getByRole('button', { name: 'Смотреть', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Просмотр: ${films[0].title}`,
    exact: true,
  });
  await dialog.waitFor();
  assert.equal(remote.length, 0);
  assert.equal(await dialog.locator('iframe,video').count(), 0);
  for (const width of [320, 390, 760, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForFunction(
      () => {
        const r = document
          .querySelector('dialog.material-player')
          ?.getBoundingClientRect();
        return (
          r &&
          r.x >= 0 &&
          r.right <= innerWidth + 1 &&
          r.y >= 0 &&
          r.bottom <= innerHeight + 1
        );
      },
      null,
      { polling: 100 },
    );
    const box = await dialog.boundingBox();
    assert(box.x >= 0 && box.x + box.width <= width + 1);
    assert(box.y >= 0 && box.y + box.height <= 801);
    assert(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    if ([390, 1440].includes(width))
      await page.screenshot({ path: `${shots}/player-${width}.png` });
  }
  await dialog
    .getByRole('button', { name: 'Подключить Rutube', exact: true })
    .click();
  await dialog.locator('iframe').waitFor();
  assert.equal(remote.length, 1);
  assert.equal(await dialog.locator('[data-connected=true]').count(), 1);
  await dialog
    .getByRole('button', { name: 'Отключить источник', exact: true })
    .click();
  assert.equal(await dialog.locator('iframe,video').count(), 0);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.deepEqual(
    writes,
    [],
    'design navigation and source consent never write rewards/history',
  );
  assert.deepEqual(errors, []);
  console.log(
    'PASS cinema design: four real routes × five themes × six widths, complete headings, original local art, manual feature selector, native player viewport/consent/disconnect/Escape, no action writes or page errors. Catalog and Rutube content are isolated fixtures, not live-service proof.',
  );
  await context.close();
} finally {
  await browser.close();
}
