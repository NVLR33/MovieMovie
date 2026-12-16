import { waitForAppReady } from '../support/browser-audit-support.mjs';
import { assertMaterialCovers } from '../support/material-cover-contract.mjs';
// Production build; optional browser tools and marker-guarded disposable SQL only.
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
    (a) => !['--single-process', '--disable-web-security'].includes(a),
  ),
  headless: true,
});
const ids = [];
let userId;
try {
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    }),
    page = await context.newPage(),
    errors = [],
    external = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== new URL(base).origin)
      external.push(request.url());
  });
  await context.addInitScript(() => {
    localStorage.setItem('mg_season_mode', 'off');
    window.geoCalls = 0;
    window.geoDeny = false;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition(ok, fail) {
          window.geoCalls++;
          if (window.geoDeny) fail({ code: 1 });
          else
            ok({
              coords: { latitude: 56.4149, longitude: 61.9187, accuracy: 50 },
            });
        },
      },
    });
  });
  const stamp = Date.now(),
    studio = 'CitySeries' + stamp;
  const signup = await context.request.post(base + '/api/auth', {
    data: {
      action: 'register',
      email: `cityseries-${stamp}@example.test`,
      username: 'City' + stamp,
      password: 'city-series-browser-password',
    },
  });
  assert.equal(signup.status(), 200);
  userId = (await signup.json()).user.id;
  for (const category of ['Сериал', 'Фильм']) {
    const id = (
      await db.query(
        "insert into mg_movies(title,description,category,genre,studio,year,duration,episodes,poster,age_rating)values($1,'Fixture',$2,'Драма',$3,2024,48,100,'/brand/moviemovie-logo.png','16+')returning id",
        ['Издание ' + category, category, studio],
      )
    ).rows[0].id;
    ids.push(id);
    await db.query(
      'insert into mg_ratings(user_id,movie_id,value)values($1,$2,9)',
      [userId, id],
    );
    await db.query('insert into mg_watches(user_id,movie_id)values($1,$2)', [
      userId,
      id,
    ]);
  }
  await db.query('update mg_movies set views=999999999 where id=$1', [
    ids[0],
  ]);
  await db.query(
    "insert into mg_series_seasons(movie_id,number,title)values($1,1,'Первый'),($1,2,'Второй')",
    [ids[0]],
  );
  fs.mkdirSync('/tmp/mm-city-series-screenshots', { recursive: true });
  const open = async (path) => {
    await page.goto(base + path);
    await waitForAppReady(page);
  };
  await open('/catalog?studio=' + studio);
  await page.locator('.film-card').last().waitFor();
  const serial = page
      .locator('.film-card')
      .filter({ hasText: 'Издание Сериал' }),
    film = page.locator('.film-card').filter({ hasText: 'Издание Фильм' });
  assert.equal(await serial.locator('[data-series=true]').count(), 1);
  assert.equal(await film.locator('[data-series=true]').count(), 0);
  assert.equal(
    await page.locator('.series-poster-caption').count(),
    0,
    'No episode banner over artwork',
  );
  assert.match(
    await serial.locator('.card-info p').first().innerText(),
    /100 сер\./,
  );
  const heart = serial.locator('.card-favorite-btn');
  assert.equal(await heart.getAttribute('aria-pressed'), 'false');
  const neutral = await heart.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await heart.click();
  await page.waitForFunction(() =>
    document.querySelector(
      '.film-card .card-favorite-btn[aria-pressed="true"]',
    ),
  );
  assert.equal(await heart.getAttribute('aria-pressed'), 'true');
  assert(
    await heart.evaluate((el) => {
      const style = getComputedStyle(el),
        svg = el.querySelector('svg');
      return (
        style.color === 'rgb(251, 113, 143)' &&
        svg.getAttribute('fill') === 'currentColor' &&
        getComputedStyle(svg).display === 'block'
      );
    }),
  );
  assert.equal(
    await heart.evaluate((el) => getComputedStyle(el).backgroundColor),
    neutral,
  );
  await heart.click();
  await page.waitForFunction(
    () =>
      !document.querySelector(
        '.film-card .card-favorite-btn[aria-pressed="true"]',
      ),
  );
  const data = await (await context.request.get(base + '/api/data')).json();
  assert.equal(data.films.find((f) => f.id === ids[0]).seasonCount, 2);
  for (const theme of ['Тёмная', 'Светлая']) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await chooseTheme(page, theme);
    for (const width of [320, 390, 768, 1182, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const mode of [0, 1, 2]) {
        await page.locator('.material-view-control button').nth(mode).click();
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        const issues = await serial.evaluate((el) => {
          const entries = [
              ...el.querySelectorAll(
                '.card-score,.card-favorite-btn,.card-age-rating,.card-watched-badge',
              ),
            ].map((node) => ({
              name: node.className,
              r: node.getBoundingClientRect(),
            })),
            p = el.querySelector('.cinema-poster').getBoundingClientRect(),
            issues = [];
          const surface = el.querySelector('.poster-wrap'),
            r = surface.getBoundingClientRect();
          if (el.querySelector('.series-poster'))
            issues.push('serial stack must not return');
          if (Math.abs(p.top - r.top) > 1 || Math.abs(p.right - r.right) > 1)
            issues.push('poster does not fill the standard cover');
          for (const pseudo of ['::before', '::after']) {
            if (getComputedStyle(surface, pseudo).content !== 'none')
              issues.push('legacy sheen or rear sheet remains');
          }
          if (getComputedStyle(el).borderTopWidth !== '2px')
            issues.push('thin card border');
          const age = getComputedStyle(el.querySelector('.card-age-rating')),
            score = getComputedStyle(el.querySelector('.card-score'));
          if (age.backgroundColor !== score.backgroundColor)
            issues.push('age chip does not match score background');
          if (
            age.color !== 'rgb(253, 186, 116)' ||
            age.borderTopColor === 'rgba(199, 206, 216, 0.3)'
          )
            issues.push('age lost its classification color');
          for (const { name, r } of entries) {
            if (
              r.left < p.left - 1 ||
              r.right > p.right + 1 ||
              r.top < p.top - 1 ||
              r.bottom > p.bottom + 1
            )
              issues.push('outside ' + name);
          }
          for (let a = 0; a < entries.length; a++)
            for (let b = a + 1; b < entries.length; b++) {
              const x = entries[a],
                y = entries[b];
              if (
                x.r.left < y.r.right &&
                x.r.right > y.r.left &&
                x.r.top < y.r.bottom &&
                x.r.bottom > y.r.top
              )
                issues.push('overlap ' + x.name + ' / ' + y.name);
            }
          if (document.documentElement.scrollWidth > innerWidth + 1)
            issues.push('page overflow');
          return issues;
        });
        assert.deepEqual(issues, [], `${theme}/${width}/view${mode}`);
        await assertMaterialCovers(page, '.film-grid');
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.material-view-control button').first().click();
  await serial.screenshot({
    path: '/tmp/mm-city-series-screenshots/series-card.png',
  });
  // Artwork stays still; the outer card may use the gentle local spotlight.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.mouse.move(0, 0);
  await serial.evaluate(async (el) => { await Promise.all(el.getAnimations().map(animation => animation.finished)); });
  const idleShadow = await serial.evaluate(
    (el) => getComputedStyle(el).boxShadow,
  );
  // Optional stress mode for CI scheduling races, without slowing unrelated UI.
  const hoverCpuRate = Number(process.env.AUDIT_HOVER_CPU_RATE || 1);
  assert(Number.isFinite(hoverCpuRate) && hoverCpuRate >= 1 && hoverCpuRate <= 6);
  const hoverCdp = await context.newCDPSession(page);
  await hoverCdp.send('Emulation.setCPUThrottlingRate', { rate: hoverCpuRate });
  for (const season of ['off', 'winter', 'summer']) {
    await page.evaluate((season) => {
      document.documentElement.dataset.season = season;
      document.documentElement.dataset.seasonGlow = 'off';
    }, season);
    // Cancel native smooth scrolling before positioning the pointer. Otherwise
    // the card can slide out from under it after Playwright's hover completes.
    await serial.evaluate(el => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
    await serial.hover();
    // Poll this exact series card, not the first :hover card in the grid. Read
    // the assertions from the SAME settled sample: a separate evaluate after
    // waiting can observe a later hover-out/transition on a busy CI worker.
    const sample = await page.waitForFunction((el) => {
      const shadow = getComputedStyle(el).boxShadow;
      if (!el.matches(':hover') || !shadow.includes('24px')) return false;
      const surface = el.querySelector('.poster-wrap');
      const nodes = [
        el,
        surface,
        el.querySelector('.cinema-poster-image'),
        el.querySelector('.card-score'),
      ];
      return {
        transforms: nodes.map((node) => [
          node.className,
          getComputedStyle(node).transform,
        ]),
        // Artwork/chips stay still; the card's new spotlight has a subtle lift.
        subtleCard: (() => { const m = new DOMMatrix(getComputedStyle(el).transform); return m.a >= 1 && m.a <= 1.009 && m.d >= 1 && m.d <= 1.009 && Math.abs(m.m42) <= 2.01 && m.b === 0 && m.c === 0; })(),
        stationary: nodes.slice(1).every(
          (node) =>
            new DOMMatrix(getComputedStyle(node).transform).isIdentity,
        ),
        unfiltered:
          getComputedStyle(el.querySelector('.cinema-poster-image'))
            .filter === 'none',
        clean:
          !surface.getAttribute('style') &&
          !el.querySelector('.poster-gloss'),
        shadow,
        border: getComputedStyle(el).borderTopColor,
        rating: getComputedStyle(el)
          .getPropertyValue('--rating-color')
          .trim(),
      };
    }, await serial.elementHandle());
    const hover = await sample.jsonValue();
    await sample.dispose();
    assert(
      hover.subtleCard && hover.stationary && hover.unfiltered && hover.clean,
      `No old effects/${season}: ${JSON.stringify(hover)}`,
    );
    assert.notEqual(
      hover.shadow,
      'none',
      `Visible halo even with seasonal glow off/${season}`,
    );
    assert.notEqual(hover.shadow, idleShadow);
    assert(hover.shadow.includes('24px'), 'Broad halo is present');
    await page.mouse.move(0, 0);
  }
  await hoverCdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await hoverCdp.detach();
  await serial.focus();
  await page.waitForTimeout(450);
  assert.notEqual(
    await serial.evaluate((el) => getComputedStyle(el).boxShadow),
    'none',
  );
  await serial.screenshot({
    path: '/tmp/mm-city-series-screenshots/standard-cover-focus.png',
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert(
    await serial.evaluate((el) =>
      getComputedStyle(el).transitionDuration.split(',').every((duration) => {
        const seconds =
          parseFloat(duration) / (duration.trim().endsWith('ms') ? 1000 : 1);
        return Number.isFinite(seconds) && seconds <= 0.001;
      }),
    ),
    'Reduced motion removes perceptible transitions (at most 1ms)',
  );
  // Top-five uses the same ordinary full-bleed poster for series and films.
  await open('/');
  const five = page.locator('.home-five');
  await five
    .getByRole('button', { name: 'По просмотрам', exact: true })
    .click();
  const topSeries = five
    .locator('.home-five-card')
    .filter({ hasText: 'Издание Сериал' });
  await topSeries.waitFor();
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const cover = topSeries.locator('.home-five-poster');
    assert(
      await cover.evaluate((el) => {
        const front = el.querySelector('.cinema-poster'),
          p = front.getBoundingClientRect(),
          b = el.getBoundingClientRect(),
          s = getComputedStyle(el),
          badge = el.parentElement
            .querySelector('.cover-score')
            .getBoundingClientRect();
        return (
          !el.classList.contains('series-poster') &&
          s.paddingTop === '0px' &&
          s.paddingRight === '0px' &&
          s.borderTopWidth === '2px' &&
          Math.abs(p.top - b.top - 2) < 1 &&
          Math.abs(b.right - p.right - 2) < 1 &&
          badge.top >= p.top &&
          badge.right <= p.right + 1
        );
      }),
      `Standard full-bleed top-five at ${width}`,
    );
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await topSeries.hover();
  await page.waitForTimeout(450);
  assert(
    await topSeries.locator('.home-five-poster').evaluate((el) => {
      const style = getComputedStyle(el);
      return (
        new DOMMatrix(style.transform).isIdentity &&
        style.boxShadow.includes('24px')
      );
    }),
    'Top-five uses the new stationary rating halo too',
  );
  await topSeries.screenshot({
    path: '/tmp/mm-city-series-screenshots/top-series-frame.png',
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open('/catalog?studio=' + studio);
  // No mount-time location prompt; manual cities work without coordinates.
  assert.equal(await page.evaluate(() => window.geoCalls), 0);
  await page.route('**/api/location', route => route.fulfill({json:{city:'Каменск-Уральский',region:'Свердловская область',country:'Россия',source:'OpenStreetMap'}}));
  const panel = page.getByRole('dialog', {name:'Ваш город', exact:true});
  const openCity = async () => {
    // After reload the SSR button is visible before its React click handler is hydrated.
    await waitForAppReady(page);
    await page.locator('.header-city-button').click();
    await panel.waitFor();
  };
  await openCity();
  await panel.getByLabel('Город', {exact:true}).fill('Москва');
  await panel.getByLabel(/Запомнить на этом устройстве/).uncheck();
  await panel.getByRole('button', {name:'Применить',exact:true}).click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('mg_city_v1')).city),'');
  await page.reload();await openCity();
  assert.doesNotMatch(await page.locator('.header-city-button').innerText(),/Москва/);
  await panel.getByLabel('Город',{exact:true}).fill('Москва');
  assert.equal(await panel.getByLabel(/Запомнить на этом устройстве/).isChecked(),true);
  await panel.getByRole('button',{name:'Применить',exact:true}).click();
  await page.reload();await openCity();
  assert.match(await page.locator('.header-city-button').innerText(),/Москва/);
  assert.equal(await page.evaluate(()=>window.geoCalls),0);
  await panel.getByRole('button',{name:'Определить местоположение',exact:true}).click();
  await panel.getByText(/Найден город:/).waitFor();
  assert.equal(await panel.getByLabel('Город',{exact:true}).inputValue(),'Каменск-Уральский');
  assert.match(await page.locator('.header-city-button').innerText(),/Москва/,'GPS is a proposal, not consent to save');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('mg_city_v1')).city),'Москва');
  await panel.getByRole('button',{name:'Применить',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('mg_city_v1')))),['city']);
  await page.evaluate(()=>{window.geoDeny=true;});
  await panel.getByRole('button',{name:'Определить местоположение',exact:true}).click();
  await panel.getByText(/Доступ к геолокации запрещён/).waitFor();
  await panel.screenshot({path:'/tmp/mm-city-series-screenshots/city-choice-mobile.png'});
  await panel.getByRole('button',{name:'Закрыть выбор города',exact:true}).click();
  const settings = await openSettings(page);
  await settings
    .getByRole('heading', { name: 'Город и кинотеатры' })
    .waitFor();
  await closeSettings(page);
  await open('/movie/' + ids[1]);
  assert.equal(await page.getByRole('link', { name: /Искать сеансы/ }).count(), 0, 'Cinema search stays out of the material header');
  await open('/movie/' + ids[0]);
  await page.locator('.detail-series-cover[data-series=true]').waitFor();
  assert.equal(
    await page.getByRole('link', { name: /Искать сеансы/ }).count(),
    0,
  );
  // The own-profile tab ring must remain inside its scroll/paint ancestors on hover/focus.
  await open('/profile');
  await page.locator('.stats-tabs').waitFor();
  for (const width of [320, 390, 768, 1182, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const button of await page.locator('.stats-tabs button').all()) {
      await button.hover();
      await button.focus();
      const clipped = await button.evaluate((el) => {
        const r = el.getBoundingClientRect();
        let p = el.parentElement;
        while (p) {
          const s = getComputedStyle(p),
            b = p.getBoundingClientRect();
          if (
            /hidden|auto|scroll|clip/.test(s.overflowX + ' ' + s.overflowY) &&
            (r.top - 2 < b.top ||
              r.bottom + 2 > b.bottom ||
              r.left - 2 < b.left ||
              r.right + 2 > b.right)
          )
            return true;
          p = p.parentElement;
        }
        return false;
      });
      assert(!clipped, `Clipped hover ring at ${width}`);
    }
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(
    external,
    [],
    'No maps, reverse geocoder or schedule request without deliberate outbound navigation',
  );
  console.log(
    'Passed series editions/city/privacy/profile hover: real season counts, uniform standard covers on films and series, badge isolation in 3 views/5 widths/2 themes, explicit location only, manual/session/remembered city, mocked reverse-geocoding confirmation, denied-permission fallback, settings and detail links, unclipped profile tab rings. Screenshots /tmp/mm-city-series-screenshots',
  );
} finally {
  await browser.close();
  if (ids.length) {
    for (const table of ['mg_ratings', 'mg_watches', 'mg_favorites'])
      await db.query(`delete from ${table} where movie_id=any($1::int[])`, [
        ids,
      ]);
    await db.query('delete from mg_movies where id=any($1::int[])', [ids]);
  }
  if (userId) await db.query('delete from mg_users where id=$1', [userId]);
  await db.end();
}
