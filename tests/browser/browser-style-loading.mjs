// Read-only production-build smoke: delayed local CSS/fonts, never a live deployment.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { waitForAppReady } from '../support/browser-audit-support.mjs';

const deps = createRequire(
  process.env.UI_TEST_DEPS
    ? resolve(process.env.UI_TEST_DEPS, 'package.json')
    : import.meta.url,
);
const { chromium: pw } = deps('playwright-core');
const chromium = deps('@sparticuz/chromium').default;
const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const browser = await pw.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter(
    (arg) => !['--single-process', '--disable-web-security'].includes(arg),
  ),
  headless: true,
});
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 1000 },
      reducedMotion: 'reduce',
    });
    await context.addInitScript(() => localStorage.setItem('mg_season_mode', 'off'));
    // Routing disables the browser cache, exercising a cold request path.
    await context.route('**/_next/static/**', async (route) => {
      await delay(/\.woff2?(\?|$)/.test(route.request().url()) ? 1000 : 350);
      await route.continue();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('requestfailed', (request) => {
      if (request.url().startsWith(base + '/_next/static/'))
        errors.push(`${request.url()}: ${request.failure()?.errorText}`);
    });
    page.on('response', (response) => {
      if (response.url().startsWith(base + '/_next/static/') && response.status() >= 400)
        errors.push(`${response.status()} ${response.url()}`);
    });
    // Use baseline disposable titles from serve-audit-db.mjs.
    for (const path of ['/', '/catalog', '/movie/1']) {
      await page.goto(base + path);
      await waitForAppReady(page);
      await page.evaluate(() => document.fonts.ready);
      for (const theme of ['dark', 'light']) {
        await page.evaluate((value) => {
          document.documentElement.dataset.theme = value;
        }, theme);
        const state = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          fonts: document.fonts.status,
          styles: [...document.styleSheets]
            .filter((sheet) => sheet.href)
            .map((sheet) => ({ href: sheet.href, rules: sheet.cssRules.length })),
          fontRequests: performance.getEntriesByType('resource')
            .filter((entry) => /\.woff2?(\?|$)/.test(entry.name)).length,
        }));
        const label = `${width}/${path}/${theme}`;
        assert(!state.overflow, `${label}: page overflow`);
        assert.equal(state.fonts, 'loaded', `${label}: fonts not ready`);
        assert(state.fontRequests > 0, `${label}: local font requests expected`);
        assert(
          state.styles.length > 0 && state.styles.every((sheet) => sheet.rules > 0),
          `${label}: all linked stylesheets must load and parse`,
        );
      }
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log('PASS delayed CSS/font loading: 3 routes × 2 widths × 2 themes; local fonts, parsed CSS, no failed static requests, page errors or overflow.');
} finally {
  await browser.close();
}
