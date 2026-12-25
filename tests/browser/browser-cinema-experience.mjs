// Native quick view + history + actual collection actions. Only the marker-guarded local DB.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { Client } from 'pg';
import { browserAudit } from '../support/browser-audit-support.mjs';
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
const shots =
  process.env.EXPERIENCE_SCREENSHOTS || '/tmp/mm-experience-screenshots';
await mkdir(shots, { recursive: true });
const ids = [];
let userId, audit;
try {
  const stamp = Date.now(),
    studio = 'QuickViewFixture' + stamp;
  for (let i = 0; i < 4; i++)
    ids.push(
      (
        await db.query(
          "insert into mg_movies(title,description,category,genre,studio,year,duration,poster,backdrop,trailer_url,featured)values($1,$2,'Фильм','Драма, Фантастика, Триллер, Приключения, Детектив, Комедия',$3,2024,118,'/brand/moviemovie-logo.png','/brand/moviemovie-logo.png','https://media.example.com/preview.mp4',true)returning id",
          [
            'История за пределами кадра ' +
              i +
              ' — НазваниеБезПробеловДляПроверкиПереноса'.repeat(2),
            'История о выборе и втором шансе. '.repeat(30),
            studio,
          ],
        )
      ).rows[0].id,
    );
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    }),
    page = await context.newPage(),
    errors = [];
  await context.addInitScript(() =>
    localStorage.setItem('mg_season_mode', 'off'),
  );
  await context.route('https://media.example.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'video/mp4', body: Buffer.from([]) }),
  );
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && /hydration|Minified React error/.test(m.text()))
      errors.push(m.text());
  });
  audit = await browserAudit(page, 'quick-view-studio');
  audit.stage('guest preview, synopsis, genres and keyboard');
  let actionWrites = 0;
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname === '/api/action' &&
      request.method() === 'POST'
    )
      actionWrites++;
  });
  const quick = page.locator('dialog.movie-quick-view'),
    catalog = `/catalog?studio=${encodeURIComponent(studio)}`;
  const openCatalog = async () => {
    await page.goto(base + catalog);
    await page.locator('.film-card').first().waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector('.app-shell')?.getAttribute('data-hud-busy') ===
        'false',
    );
  };
  const openQuick = async () => {
    const card = page.locator('.film-card').first();
    await card.focus();
    await page.keyboard.press('Enter');
    await quick.waitFor();
  };
  const closed = async () => {
    await quick.waitFor({ state: 'detached' });
    await page.waitForFunction(() => !history.state?.moviemovieQuickView);
  };
  await openCatalog();
  // CSS smooth scrolling also applies to focus(). Finish positioning before
  // recording the background that the modal must restore, rather than sampling
  // an intermediate animation frame (0px) and opening the modal at another (10px).
  await page.locator('.film-card').first().evaluate((card) => {
    card.scrollIntoView({ behavior: 'instant', block: 'center' });
    card.focus({ preventScroll: true });
  });
  const route = page.url();
  const scroll = await page.evaluate(() => scrollY);
  await openQuick();
  assert.equal(page.url(), route);
  assert.equal(
    await quick.locator('video,iframe').count(),
    0,
    'No player until explicit trailer action',
  );
  assert.equal(
    await page.evaluate(() => document.body.style.overflow),
    'hidden',
  );
  assert(
    await quick.evaluate((node) => node.parentElement === document.body),
    'Preview must be portaled outside the app shell',
  );
  assert(
    (await quick.locator('h2').innerText()).includes('НазваниеБезПробелов'),
  );
  assert(
    (await quick.locator('.quick-studio-score').innerText()).includes(
      'Пока без оценок',
    ),
  );
  assert((await quick.locator('.quick-studio-header').innerText()).includes('БЫСТРЫЙ ПРОСМОТР'));
  await quick.getByRole('region', { name: 'Личные списки', exact: true }).waitFor();
  const listGroup = quick.getByRole('group', { name: 'Твои коллекции', exact: true });
  assert.equal(await listGroup.getAttribute('aria-busy'), 'false');
  assert.equal(await listGroup.getAttribute('aria-describedby'), await quick.locator('.quick-collection-help').getAttribute('id'));
  assert((await quick.locator('.quick-collection-help').innerText()).includes('понадобится вход'));
  assert.equal(await quick.getByRole('link', { name: 'Полная карточка', exact: true }).getAttribute('aria-describedby'), await quick.locator('.quick-view-footnote').getAttribute('id'));
  assert((await quick.locator('.quick-view-footnote').innerText()).includes('Своя оценка, комментарии и доступные способы просмотра'));
  assert.equal(await quick.getByRole('button', { name: /Я посмотрел|Оценить по критериям/ }).count(), 0, 'No second watched toggle or rating editor in quick view');
  const reveal = quick.getByRole('button', {
    name: 'Читать описание',
    exact: true,
  });
  await reveal.waitFor();
  assert.equal(await reveal.getAttribute('aria-expanded'), 'false');
  const shortHeight = await quick
    .locator('.quick-view-description')
    .evaluate((node) => node.clientHeight);
  await reveal.click();
  assert(
    await quick
      .locator('.quick-view-description')
      .evaluate((node, short) => node.clientHeight > short, shortHeight),
  );
  await quick
    .getByRole('button', { name: 'Свернуть описание', exact: true })
    .click();
  assert.equal(await quick.locator('.quick-view-genres > span').count(), 4);
  await quick.getByRole('button', { name: 'Ещё 2', exact: true }).click();
  assert.equal(await quick.locator('.quick-view-genres > span').count(), 6);
  await quick
    .getByRole('button', { name: 'Скрыть жанры', exact: true })
    .click();
  assert(
    (await quick.locator('.quick-studio-facts').innerText()).includes(
      '118 мин',
    ),
  );
  assert.equal(
    actionWrites,
    0,
    'Reading metadata does not write watches/collections',
  );

  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    assert(
      await quick.evaluate((e) => e.contains(document.activeElement)),
      'Quick-view keyboard trap',
    );
  }
  await page.goBack();
  await closed();
  assert.equal(page.url(), route);
  await page.waitForFunction((y) => Math.abs(scrollY - y) < 3, scroll);
  assert(Math.abs((await page.evaluate(() => scrollY)) - scroll) < 3);
  assert(
    await page
      .locator('.film-card')
      .first()
      .evaluate((e) => e === document.activeElement),
  );
  await page.goForward();
  await quick.waitFor();
  await page.keyboard.press('Escape');
  await closed();
  await openQuick();
  assert.equal(await quick.getByRole('button', { name: 'Трейлер', exact: true }).getAttribute('aria-expanded'), 'false');
  await quick.getByRole('button', { name: 'Трейлер', exact: true }).click();
  assert.equal(await quick.getByRole('button', { name: 'Трейлер', exact: true }).getAttribute('aria-expanded'), 'true');
  await quick.locator('video').waitFor();
  assert.equal(await quick.locator('video').getAttribute('autoplay'), null);
  await page.keyboard.press('Escape');
  await quick.locator('video').waitFor({ state: 'detached' });
  assert.equal(await quick.getByRole('button', { name: 'Трейлер', exact: true }).getAttribute('aria-expanded'), 'false');
  assert(await quick.getByRole('button', { name: 'Трейлер', exact: true }).evaluate(node => node === document.activeElement), 'Closing the inline trailer restores focus to its trigger');
  assert(await quick.isVisible());
  await page.keyboard.press('Escape');
  await closed();
  assert.equal(await page.evaluate(() => document.body.style.overflow), '');
  await openQuick();
  await quick
    .getByRole('button', { name: 'Буду смотреть', exact: true })
    .click();
  await page.locator('.auth-modal').waitFor();
  await closed();
  await page.locator('.auth-modal .modal-close').click();
  // Full detail replaces the temporary quick-view entry. Browser Back returns to the filtered catalog.
  await openQuick();
  const movieHref = await quick
    .getByRole('link', { name: 'Полная карточка', exact: true })
    .getAttribute('href');
  await quick
    .getByRole('link', { name: 'Полная карточка', exact: true })
    .click();
  await page.waitForURL('**' + movieHref);
  await page.locator('.movie-detail-page').waitFor();
  assert.equal(await quick.count(), 0);
  await page.goBack();
  await page.waitForURL('**/catalog?studio=*');
  await page.locator('.film-card').first().waitFor();
  assert.equal(await quick.count(), 0);
  // Signed-in actions use the existing real handler and ownership, not local-only state.
  const signup = await context.request.post(base + '/api/auth', {
    data: {
      action: 'register',
      email: `quick-${stamp}@example.test`,
      username: `Quick${stamp}`,
      password: 'isolated-quick-view-password',
    },
  });
  assert.equal(signup.status(), 200);
  userId = (await signup.json()).user.id;
  await openCatalog();
  await openQuick();
  let currentId = Number(
    (
      await quick
        .getByRole('link', { name: 'Полная карточка', exact: true })
        .getAttribute('href')
    )
      .split('/')
      .at(-1),
  );
  audit.stage('real actions, synchronous duplicate guard and rollback');
  const save = quick.locator('.quick-save');
  assert((await quick.locator('.quick-collection-help').innerText()).includes('Добавление в списки не отмечает просмотр'));
  const saveOff = await save.evaluate(el => getComputedStyle(el).backgroundColor);

  let release,
    entered,
    finished,
    mutations = 0;
  const gate = new Promise((resolve) => (release = resolve)),
    started = new Promise((resolve) => (entered = resolve)),
    done = new Promise((resolve) => (finished = resolve));
  const held = async (route) => {
    mutations++;
    entered();
    await gate;
    try {
      await route.continue();
    } finally {
      finished();
    }
  };
  await context.route('**/api/action', held);
  try {
    await save.click();
    await started;
    await save.evaluate((node) => {
      node.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      node.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    assert.equal(await save.isDisabled(), true);
    assert.equal(await quick.locator('.quick-favorite').isDisabled(), true);
    assert.equal(await listGroup.getAttribute('aria-busy'), 'true');
    assert((await quick.locator('.quick-studio-status').innerText()).includes('Окно можно закрыть'));
    assert.equal(await quick.locator('.quick-view-close').isDisabled(), false);

    assert.equal(mutations, 1);
  } finally {
    release();
    await done;
    await context.unroute('**/api/action', held);
  }

  await page.waitForFunction(
    () =>
      document.querySelector('.quick-save')?.getAttribute('aria-pressed') ===
        'true' && !document.querySelector('.quick-save')?.disabled,
  );
  assert.equal(
    (
      await db.query(
        'select count(*)::int as n from mg_bookmarks where user_id=$1 and movie_id=$2',
        [userId, currentId],
      )
    ).rows[0].n,
    1,
  );
  assert.notEqual(await save.evaluate(el => getComputedStyle(el).backgroundColor), saveOff, 'Saved background is stronger');
  const favorite = quick.locator('.quick-favorite');
  const favoriteOff = await favorite.evaluate(el => getComputedStyle(el).backgroundColor);
  await favorite.click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('.quick-favorite')
        ?.getAttribute('aria-pressed') === 'true' &&
      !document.querySelector('.quick-favorite')?.disabled,
  );
  assert.equal(
    (
      await db.query(
        'select count(*)::int as n from mg_favorites where user_id=$1 and movie_id=$2',
        [userId, currentId],
      )
    ).rows[0].n,
    1,
  );
  assert.notEqual(await favorite.evaluate(el => getComputedStyle(el).backgroundColor), favoriteOff, 'Favorite background is stronger');
  assert.equal(await favorite.innerText(), 'В любимом');
  await favorite.click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('.quick-favorite')
        ?.getAttribute('aria-pressed') === 'false' &&
      !document.querySelector('.quick-favorite')?.disabled,
  );
  await context.route('**/api/action', (r) =>
    r.fulfill({
      status: 500,
      json: { error: 'Intentional quick-view failure' },
    }),
  );
  await save.click();
  await quick.getByRole('alert').waitFor();
  await page.waitForFunction(
    () =>
      document.querySelector('.quick-save')?.getAttribute('aria-pressed') ===
        'true' && !document.querySelector('.quick-save')?.disabled,
  );
  await context.unroute('**/api/action');
  // Responsive top layer, long text scrolling, no overlap with sticky mobile controls.
  audit.stage('five themes, long titles, responsive geometry and contrast');
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    for (const width of [
      1920, 1440, 1280, 1024, 800, 761, 760, 600, 390, 360, 320,
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(160);
      const b = await quick.boundingBox();
      assert(
        b.x >= 0 &&
          b.y >= 0 &&
          b.x + b.width <= width + 1 &&
          b.y + b.height <= 900,
        `${theme}/${width} dialog bounds`,
      );
      assert(
        await quick.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
        `${theme}/${width} dialog overflow`,
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `${theme}/${width} page overflow`,
      );
      const collectionColors = await quick.locator('.quick-studio-collections > button').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).color));
      assert.notEqual(collectionColors[0], collectionColors[1], `${theme}/${width} bookmark and favorite colors differ`);
      for (const selector of ['.quick-view-close', '.quick-studio-reveal', '.quick-view-genres > button', '.quick-studio-collections > button']) {
        for (const control of await quick.locator(selector).all()) {
          assert((await control.boundingBox()).height >= 44, `${theme}/${width} ${selector} touch height`);
        }
      }
      const ratio = await quick.locator('.primary-btn').evaluate((node) => {
        const style = getComputedStyle(node);
        const lum = (color) => {
          const v = color
            .match(/[\d.]+/g)
            .slice(0, 3)
            .map(Number)
            .map((n) => {
              n /= 255;
              return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
            });
          return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722;
        };
        const a = lum(style.color),
          b = lum(style.backgroundColor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      assert(ratio >= 4.5, `${theme}/${width} primary contrast ${ratio}`);
      if (['dark', 'light'].includes(theme) && [1440, 390].includes(width)) {
        await page.screenshot({ path: `${shots}/quick-${theme}-${width}.png` });
        await quick.locator('.quick-studio-footer').scrollIntoViewIfNeeded();
        const footerBox = await quick.locator('.quick-studio-footer').boundingBox();
        const closeBox = await quick.locator('.quick-view-close').boundingBox();
        assert(footerBox.y >= 0 && footerBox.y + footerBox.height <= 900, 'Full-page context remains reachable inside the single dialog scroll');
        assert(closeBox.y >= 0 && closeBox.y + closeBox.height <= 900 && closeBox.width >= 44, 'Close is reachable while reading footer context');
        await page.screenshot({ path: `${shots}/quick-actions-${theme}-${width}.png` });
        await quick.evaluate(node => node.scrollTo({ top: 0, behavior: 'instant' }));
      }
    }
  }
  await page.keyboard.press('Escape');
  await closed();
  assert.equal(await page.evaluate(() => document.body.style.overflow), '');
  audit.stage('compact English series, missing poster and short synopsis');
  await db.query(
    "update mg_movies set category='Сериал', duration=44, episodes=12, poster='/__quick_missing_poster.png', backdrop=null, description='Короткое описание.', director='Режиссёр', country='Япония', original_title='Original title' where id=$1",
    [ids[0]],
  );
  const compact = await browser.newContext({
    viewport: { width: 320, height: 480 },
    reducedMotion: 'reduce',
  });
  await compact.addInitScript(() => {
    localStorage.setItem('mg_lang', 'en');
    localStorage.setItem('mg_season_mode', 'off');
  });
  try {
    const phone = await compact.newPage();
    phone.on('pageerror', (error) => errors.push(error.message));
    await phone.goto(base + catalog);
    await phone.locator('.app-shell[data-hud-busy="false"]').waitFor();
    const target = phone
      .locator('.film-card')
      .filter({
        has: phone.getByRole('heading', {
          name: /История за пределами кадра 0/,
        }),
      });
    await target.focus();
    await phone.keyboard.press('Enter');
    const preview = phone.locator('.quick-studio');
    await preview.waitFor();
    await preview
      .locator('.quick-view-poster [data-poster-state="fallback"]')
      .waitFor();
    assert(
      (await preview.locator('.quick-studio-facts').innerText()).includes(
        'Per episode',
      ),
    );
    assert(
      (await preview.locator('.quick-studio-facts').innerText()).includes(
        'Declared episodes',
      ),
    );
    assert(
      (await preview.locator('.quick-studio-facts').innerText()).includes(
        '44 min',
      ),
    );
    assert.equal(
      await preview
        .getByRole('button', { name: 'Read synopsis', exact: true })
        .count(),
      0,
    );
    assert.equal(
      await preview.locator('.quick-view-original').innerText(),
      'Original title',
    );
    await preview
      .getByRole('link', { name: 'Full movie page', exact: true })
      .focus();
    assert((await preview.locator('.quick-collection-help').innerText()).includes('Sign in to keep personal lists'));
    assert.equal(await preview.getByRole('button', { name: 'Add to favorites', exact: true }).count(), 1);
    assert((await preview.locator('.quick-view-footnote').innerText()).includes('Your rating, comments and available viewing options'));
    const closeRect = await preview.locator('.quick-view-close').boundingBox();
    assert(
      closeRect.y >= 0 && closeRect.y + closeRect.height <= 480,
      'Sticky close remains reachable after scrolling a short viewport',
    );
    assert(
      await preview.evaluate(
        (node) => node.scrollWidth <= node.clientWidth + 1,
      ),
    );
    await phone.keyboard.press('Escape');
    await preview.waitFor({ state: 'detached' });
  } finally {
    await compact.close();
    await page.bringToFront();
  }
  // Explicit refresh of an open preview returns to a clean background route.
  await openQuick();
  await page.reload();
  await page.locator('.film-card').first().waitFor();
  assert.equal(await quick.count(), 0);
  assert.equal(
    await page.evaluate(() => !!history.state?.moviemovieQuickView),
    false,
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(base);
  await page.locator('.spotlight-story h1').waitFor();
  const old = await page.locator('.spotlight-story h1').innerText();
  await page
    .getByRole('button', { name: 'Следующая история', exact: true })
    .click();
  assert.notEqual(await page.locator('.spotlight-story h1').innerText(), old);
  await page.screenshot({ path: `${shots}/home-member.png` });
  assert(
    (await page.locator('.launchpad-saved a').count()) > 0,
    'Signed-in homepage uses the real saved shelf',
  );
  assert.equal(
    (
      await db.query(
        'select count(*)::int as n from mg_watches where user_id=$1',
        [userId],
      )
    ).rows[0].n,
    0,
    'Preview must never auto-mark watched',
  );
  assert.deepEqual(errors, []);
  console.log(
    'PASS cinema experience: named personal-list group, guest guidance, distinct active list colors, accessible full-page context and 44px controls; quick look preserves route/filter/scroll/focus; Back/Forward/reload/full-page history; explicit trailer; guest auth; real bookmark/favorite persistence and rollback; no automatic watches; 11 widths × five themes; synopsis/genre reveal, portaled poster, contrast and duplicate guard; manual spotlight and adaptive saved shelf.',
  );
  await audit.finish();
  await context.close();
} catch (error) {
  if (audit) await audit.finish(error);
  throw error;
} finally {
  if (userId) {
    await db.query('delete from mg_bookmarks where user_id=$1', [userId]);
    await db.query('delete from mg_favorites where user_id=$1', [userId]);
  }
  if (ids.length)
    await db.query('delete from mg_movies where id=any($1::int[])', [ids]);
  await browser.close();
  await db.end();
}
