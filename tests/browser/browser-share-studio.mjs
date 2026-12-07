// Real public movie UI + disposable marker-guarded local SQL. No external publishing.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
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
const movies = [],
  shots = '/tmp/mm-share-screenshots',
  capture = process.env.SHARE_SCREENSHOTS === '1';
if (capture) await mkdir(shots, { recursive: true });
let audit;
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
    acceptDownloads: true,
  });
  await context.addInitScript(() => {
    if (!['http:', 'https:'].includes(location.protocol)) return;
    localStorage.setItem('mg_season_mode', 'off');
    localStorage.setItem('mg_ambient_canvas', 'false');
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
      if (window.__failSharePng) {
        window.__failSharePng = false;
        callback(null);
        return;
      }
      return original.call(this, callback, ...args);
    };
  });
  const page = await context.newPage(),
    errors = [],
    actions = [];
  audit = await browserAudit(page, 'share-studio');
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (
      r.method() === 'POST' &&
      ['/api/action', '/api/pet', '/api/chat'].includes(
        new URL(r.url()).pathname,
      )
    )
      actions.push(r.url());
  });
  const posterPath = '/audit-share-poster.svg';
  const posterSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="#203a48"/><circle cx="430" cy="250" r="220" fill="#d6c69f"/><path d="M0 620L600 330V900H0Z" fill="#13232b"/><text x="55" y="680" fill="#f1ead7" font-family="Arial" font-size="60">ТИХИЙ</text><text x="55" y="750" fill="#f1ead7" font-family="Arial" font-size="60">КАДР</text><text x="55" y="820" fill="#b3b9a4" font-size="16" font-family="Arial">ISOLATED TEST FIXTURE</text></svg>';
  const posterRoute = (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: posterSvg,
    });
  await page.route('**' + posterPath, posterRoute);
  for (const title of [
    'Тихий кадр: история, которой хочется поделиться',
    'НеобыкновенноДлинноеНазваниеБезПробелов'.repeat(5),
  ])
    movies.push(
      (
        await db.query(
          "insert into mg_movies(title,description,category,genre,year,duration,poster,country)values($1,'СЮЖЕТ_НЕ_ЭКСПОРТИРОВАТЬ','Фильм','Драма',2024,110,$2,'Япония')returning id",
          [title, posterPath],
        )
      ).rows[0].id,
    );
  const open = async (id) => {
    await page.goto(base + '/movie/' + id);
    await waitForAppReady(page);
  };
  await open(movies[0]);
  const trigger = page.getByRole('button', {
      name: 'Поделиться в соцсетях',
      exact: true,
    }),
    dialog = page.getByRole('dialog', {
      name: 'Хорошее кино хочется передать.',
    });
  const launch = async () => {
    await trigger.click();
    await dialog.waitFor();
  };
  const ready = async () =>
    page.waitForFunction(() => {
      const d = document.querySelector('.share-studio'),
        img = d?.querySelector('.share-studio-frame img');
      return (
        img?.complete &&
        img.naturalWidth === 1080 &&
        [...d.querySelectorAll('button')].some(
          (b) => b.textContent.includes('Скачать PNG') && !b.disabled,
        )
      );
    });
  audit.stage('native modal, guest sharing and initial artwork');
  await launch();
  await ready();
  assert.equal(await dialog.evaluate((el) => el.matches(':modal')), true);
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.body).overflow),
    'hidden',
  );
  assert.equal(
    await dialog
      .getByRole('textbox', { name: 'Ссылка на материал' })
      .inputValue(),
    base + '/movie/' + movies[0],
  );
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(
    await trigger.evaluate((el) => el === document.activeElement),
    true,
  );
  await launch();
  await ready();
  audit.stage('all six actual PNG downloads equal their previews');
  for (const format of ['post', 'story']) {
    await dialog
      .locator('.share-studio-formats button')
      .nth(format === 'post' ? 0 : 1)
      .click();
    for (let theme = 0; theme < 3; theme++) {
      await dialog.locator('.share-studio-themes button').nth(theme).click();
      await ready();
      const previewHash = await dialog
        .locator('.share-studio-frame img')
        .evaluate(async (img) => {
          const bytes = await (await fetch(img.src)).arrayBuffer();
          return [
            ...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
          ]
            .map((x) => x.toString(16).padStart(2, '0'))
            .join('');
        });
      const pending = page.waitForEvent('download');
      await dialog
        .getByRole('button', { name: 'Скачать PNG', exact: true })
        .click();
      const download = await pending,
        bytes = await readFile(await download.path());
      assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
      assert.equal(bytes.readUInt32BE(16), 1080);
      assert.equal(bytes.readUInt32BE(20), format === 'post' ? 1350 : 1920);
      assert.equal(
        createHash('sha256').update(bytes).digest('hex'),
        previewHash,
        'The downloaded PNG must be the exact preview, not a second composition',
      );
      assert.equal(
        download.suggestedFilename(),
        `moviemovie-movie-${format}.png`,
      );
    }
  }
  audit.stage('responsive controls, image bounds and theme contrast');
  for (const theme of ['dark', 'light', 'pink', 'purple', 'yellow']) {
    await page.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    const contrast = await dialog
      .getByRole('button', { name: 'Скачать PNG', exact: true })
      .evaluate((button) => {
        // Measure the final palette, not a transition between two site themes.
        const transition = button.style.transition;
        button.style.transition = 'none';
        const style = getComputedStyle(button);
        const luminance = (color) => {
          const rgb = color
            .match(/[\d.]+/g)
            .slice(0, 3)
            .map(Number)
            .map((value) => {
              const v = value / 255;
              return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
            });
          return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
        };
        const a = luminance(style.color),
          b = luminance(style.backgroundColor);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        button.style.transition = transition;
        return ratio;
      });
    assert(contrast >= 4.5, `${theme}/primary text contrast: ${contrast}`);
    for (const width of [320, 390, 560, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 950 });
      for (const format of ['post', 'story']) {
        await dialog
          .locator('.share-studio-formats button')
          .nth(format === 'post' ? 0 : 1)
          .click();
        await ready();
        assert(
          await dialog.evaluate((el) => {
            const b = el.getBoundingClientRect();
            return (
              b.left >= 0 &&
              b.right <= innerWidth + 1 &&
              b.top >= 0 &&
              b.bottom <= innerHeight + 1 &&
              el.scrollWidth <= el.clientWidth + 1
            );
          }),
          `${theme}/${width}/${format}/dialog`,
        );
        assert(
          await dialog.locator('.share-studio-frame img').evaluate((el) => {
            const b = el.getBoundingClientRect(),
              p = el.parentElement.getBoundingClientRect();
            return b.left >= p.left && b.right <= p.right + 1;
          }),
          `${theme}/${width}/${format}/preview`,
        );
        if (
          capture &&
          ['dark', 'light'].includes(theme) &&
          [390, 1440].includes(width)
        ) {
          await dialog.evaluate((el) => (el.scrollTop = 0));
          await page.screenshot({
            path: `${shots}/${theme}-${width}-${format}.png`,
          });
        }
      }
    }
  }
  // Return to an earlier theme/format repeatedly: revoked previous object URLs must never reappear.
  await dialog.locator('.share-studio-themes button').nth(0).click();
  await ready();
  await dialog.locator('.share-studio-themes button').nth(2).click();
  await dialog.locator('.share-studio-themes button').nth(0).click();
  await ready();
  assert.equal(
    await dialog
      .locator('.share-studio-themes button[aria-pressed=true]')
      .innerText(),
    'Аврора',
  );
  audit.stage(
    'clipboard failures, native share capabilities, cancellation and send guard',
  );
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('Denied');
        },
      },
    }),
  );
  await dialog
    .getByRole('button', { name: 'Копировать ссылку', exact: true })
    .click();
  assert.match(
    await dialog.locator('.share-studio-status').innerText(),
    /Буфер обмена недоступен/,
  );
  const field = dialog.getByRole('textbox', { name: 'Ссылка на материал' });
  await field.focus();
  assert.equal(
    await field.evaluate((el) => el.selectionEnd - el.selectionStart),
    base.length + ('/movie/' + movies[0]).length,
  );
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.__copiedShare = value;
        },
      },
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: undefined,
    });
  });
  await dialog
    .getByRole('button', { name: 'Меню устройства', exact: true })
    .click();
  assert.match(
    await dialog.locator('.share-studio-status').innerText(),
    /Меню устройства недоступно/,
  );
  assert.equal(
    await page.evaluate(() => window.__copiedShare),
    base + '/movie/' + movies[0],
  );
  const fallback = page.waitForEvent('download');
  await dialog
    .getByRole('button', { name: 'Отправить PNG', exact: true })
    .click();
  await fallback;
  assert.match(
    await dialog.locator('.share-studio-status').innerText(),
    /PNG скачан/,
  );
  await page.evaluate(() => {
    window.__nativeShares = [];
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data) => {
        window.__nativeShares.push({
          url: data.url,
          text: data.text,
          fileType: data.files?.[0]?.type,
          fileSize: data.files?.[0]?.size,
        });
      },
    });
  });
  await dialog
    .getByRole('button', { name: 'Меню устройства', exact: true })
    .click();
  await dialog
    .getByRole('button', { name: 'Отправить PNG', exact: true })
    .click();
  const shares = await page.evaluate(() => window.__nativeShares);
  assert.equal(shares.length, 2);
  assert.equal(shares[0].url, base + '/movie/' + movies[0]);
  assert.equal(shares[1].fileType, 'image/png');
  assert(shares[1].fileSize > 1000);
  assert(!JSON.stringify(shares).includes('СЮЖЕТ_НЕ_ЭКСПОРТИРОВАТЬ'));
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async () => {
        throw new DOMException('Cancelled', 'AbortError');
      },
    }),
  );
  await dialog
    .getByRole('button', { name: 'Отправить PNG', exact: true })
    .click();
  await page.waitForFunction(
    () => !document.querySelector('.share-studio-export button').disabled,
  );
  assert.equal(await dialog.locator('.share-studio-status').innerText(), '');
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async () => {
        throw new Error('Unavailable');
      },
    }),
  );
  await dialog
    .getByRole('button', { name: 'Меню устройства', exact: true })
    .click();
  assert.match(
    await dialog.locator('.share-studio-status').innerText(),
    /Не удалось открыть отправку/,
  );
  await page.evaluate(() => {
    window.__pendingShares = 0;
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: () => {
        window.__pendingShares++;
        return new Promise((resolve) => (window.__finishShare = resolve));
      },
    });
  });
  await dialog
    .getByRole('button', { name: 'Отправить PNG', exact: true })
    .evaluate((button) => {
      button.click();
      button.click();
    });
  assert.equal(await page.evaluate(() => window.__pendingShares), 1);
  await page.evaluate(() => window.__finishShare());
  await page.waitForFunction(
    () => !document.querySelector('.share-studio-export button').disabled,
  );
  const tg = new URL(
    await dialog
      .getByRole('link', { name: 'Telegram', exact: true })
      .getAttribute('href'),
  );
  assert.equal(tg.searchParams.get('url'), base + '/movie/' + movies[0]);
  await dialog.locator('.share-studio-manual summary').click();
  assert.match(
    await dialog.locator('.share-studio-manual').innerText(),
    /Ничего не публикуется автоматически/,
  );
  for (let i = 0; i < 28; i++) {
    await page.keyboard.press('Tab');
    assert(await dialog.evaluate((el) => el.contains(document.activeElement)));
  }
  for (let i = 0; i < 28; i++) {
    await page.keyboard.press('Shift+Tab');
    assert(await dialog.evaluate((el) => el.contains(document.activeElement)));
  }
  audit.stage('PNG encoder failure and recovery');
  await page.evaluate(() => (window.__failSharePng = true));
  await dialog.locator('.share-studio-themes button').nth(1).click();
  await dialog
    .getByRole('button', { name: 'Повторить подготовку PNG', exact: true })
    .waitFor();
  assert.equal(
    await dialog
      .getByRole('button', { name: 'Скачать PNG', exact: true })
      .isDisabled(),
    true,
  );
  assert.equal(
    await dialog
      .getByRole('button', { name: 'Копировать ссылку', exact: true })
      .isEnabled(),
    true,
  );
  await dialog
    .getByRole('button', { name: 'Повторить подготовку PNG', exact: true })
    .click();
  await ready();
  await dialog
    .getByRole('button', { name: 'Закрыть окно «Поделиться»' })
    .click();
  audit.stage('missing/CORS-blocked poster fallback and retry');
  await page.unroute('**' + posterPath, posterRoute);
  await page.route('**' + posterPath, (route) => route.abort());
  await launch();
  await ready();
  await dialog.locator('.share-studio-asset-note').waitFor();
  assert.match(
    await dialog.locator('.share-studio-asset-note').innerText(),
    /нейтральная подложка/,
  );
  const fallbackPreview = await dialog
    .locator('.share-studio-frame img')
    .getAttribute('src');
  await page.unroute('**' + posterPath);
  await page.route('**' + posterPath, posterRoute);
  await dialog
    .getByRole('button', { name: 'Повторить загрузку оформления' })
    .click();
  await ready();
  assert.notEqual(
    await dialog.locator('.share-studio-frame img').getAttribute('src'),
    fallbackPreview,
  );
  assert.equal(await dialog.locator('.share-studio-asset-note').count(), 0);
  await page.keyboard.press('Escape');
  audit.stage('logo fallback and in-place reload');
  const logoPattern = /\/moviemovie-logo(?:\.[^/?]+)?\.png(?:\?.*)?$/;
  let blockedLogoRequests = 0;
  await page.route(logoPattern, (route) => {
    blockedLogoRequests++;
    return route.abort();
  });
  // A previously decoded Image may be reused without a network request in the
  // same document. Start a fresh document so the route really injects failure.
  await open(movies[0]);
  await launch();
  await ready();
  assert(blockedLogoRequests > 0, 'Logo load failure was actually injected');
  assert.match(
    await dialog.locator('.share-studio-asset-note').innerText(),
    /Логотип не загрузился/,
  );
  await page.unroute(logoPattern);
  await dialog
    .getByRole('button', { name: 'Повторить загрузку оформления' })
    .click();
  await ready();
  assert.equal(await dialog.locator('.share-studio-asset-note').count(), 0);
  await page.keyboard.press('Escape');
  audit.stage('close while loading, aborted work and long-title content');
  let releasePoster;
  const held = new Promise((resolve) => (releasePoster = resolve));
  let posterRequested;
  const requested = new Promise((resolve) => (posterRequested = resolve));
  let finishPoster, failPoster;
  const posterFinished = new Promise((resolve, reject) => {
    finishPoster = resolve;
    failPoster = reject;
  });
  await page.unroute('**' + posterPath);
  await page.route('**' + posterPath, async (route) => {
    posterRequested();
    await held;
    // Propagate handler errors through the awaited barrier, not an unhandled
    // Playwright callback. Never unroute an outstanding handler underneath it.
    try {
      await posterRoute(route);
      finishPoster();
    } catch (error) {
      failPoster(error);
    }
  });
  await launch();
  await requested;
  assert.equal(
    await dialog
      .getByRole('button', { name: 'Копировать ссылку', exact: true })
      .isEnabled(),
    true,
  );
  await page.keyboard.press('Escape');
  releasePoster();
  await posterFinished;
  await page.unroute('**' + posterPath);
  await page.route('**' + posterPath, posterRoute);
  assert.equal(await dialog.count(), 0);
  assert.notEqual(
    await page.evaluate(() => getComputedStyle(document.body).overflow),
    'hidden',
  );
  await open(movies[1]);
  await launch();
  await ready();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    assert(
      await dialog
        .locator('.share-studio-subject')
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  await page.mouse.click(1, 1);
  await dialog.waitFor({ state: 'detached' });
  assert.equal(
    await trigger.evaluate((el) => el === document.activeElement),
    true,
  );
  assert.deepEqual(actions, []);
  assert.deepEqual(errors, []);
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_watches where movie_id=any($1::int[])',
        [movies],
      )
    ).rows[0].n,
    0,
  );
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from mg_ratings where movie_id=any($1::int[])',
        [movies],
      )
    ).rows[0].n,
    0,
  );
  await audit.finish();
  console.log(
    'PASS share studio: guest/native modal focus and keyboard, all 6 real PNGs byte-identical to preview, 5 themes ×6 widths ×2 formats, Unicode long titles, clipboard/manual fallback, real link params, native file/link boundary and cancellation/send guard, encoding retry, poster fallback/retry and abort-on-close; no action/watch/rating mutations.',
  );
  await context.close();
} catch (error) {
  await audit?.finish(error);
  throw error;
} finally {
  await browser.close();
  if (movies.length)
    await db.query('delete from mg_movies where id=any($1::int[])', [movies]);
  await db.end();
}
