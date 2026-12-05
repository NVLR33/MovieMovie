// Actual analytics UI/runtime in a browser. All vendor requests are intercepted locally;
// no production traffic, cookies, real visitor data or actual counter requests are generated.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFile, mkdir } from 'node:fs/promises';
const deps = createRequire(process.env.UI_TEST_DEPS ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium: pw } = deps('playwright-core'), chromium = deps('@sparticuz/chromium').default;
const { outputFiles } = await build({ stdin: { contents: `import React from 'react';import{createRoot}from'react-dom/client';import SiteAnalytics,{AnalyticsSettingsButton}from'./src/components/analytics/site-analytics';import{trackAnalyticsGoal}from'./src/lib/analytics';window.nav=path=>{history.pushState(null,'',path);window.dispatchEvent(new Event('fixture:navigate'))};window.goal=trackAnalyticsGoal;createRoot(document.getElementById('root')).render(<><h1>MovieMovie</h1><AnalyticsSettingsButton/><SiteAnalytics/></>);`, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_METRIKA_ENABLED': '"true"' }, plugins: [{ name: 'navigation', setup(b) {
  b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
  b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ resolveDir: process.cwd(), contents: `import{useSyncExternalStore}from'react';export const usePathname=()=>useSyncExternalStore(fn=>{window.addEventListener('fixture:navigate',fn);return()=>window.removeEventListener('fixture:navigate',fn)},()=>location.pathname);` }));
} }] });
const css = (await readFile('src/styles/visual-system.css', 'utf8')) + '\n' + (await readFile('src/components/analytics/site-analytics.css', 'utf8')) + '\nbody{margin:0;padding:24px;background:var(--bg);color:var(--text);font-family:Arial,sans-serif}*{box-sizing:border-box}button{font:inherit}';
const html = `<html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style><div id="root"></div></html>`;
const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: chromium.args.filter(a => a !== '--single-process'), headless: true });
const shots = '/tmp/mm-analytics-screenshots'; await mkdir(shots, { recursive: true });
try {
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  let requests = 0; const errors = [];
  await context.route('**/*', route => {
    if (route.request().url().startsWith('https://mc.yandex.ru/')) { requests++; return route.fulfill({ contentType: 'application/javascript', body: 'window.__ymCalls=window.__ymCalls||[];window.ym=(...args)=>window.__ymCalls.push(args);' }); }
    if (route.request().isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: html });
    return route.abort();
  });
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  const open = async path => { await page.goto('https://moviemovie.ru' + path); await page.addScriptTag({ content: outputFiles[0].text }); await page.getByRole('button', { name: 'Настройки аналитики', exact: true }).waitFor(); };
  await open('/catalog?search=private@example.test#secret');
  const banner = page.getByRole('complementary', { name: 'Выбор аналитики' }); await banner.waitFor(); assert.equal(requests, 0);
  await banner.getByRole('button', { name: 'Не разрешать', exact: true }).click(); await banner.waitFor({ state: 'detached' });
  await page.evaluate(() => window.nav('/movie/7')); assert.equal(requests, 0);
  await page.getByRole('button', { name: 'Настройки аналитики' }).click();
  const dialog = page.getByRole('dialog', { name: 'Аналитика без лишнего' }); await dialog.waitFor();
  for (const theme of ['dark', 'light']) {
    await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
    for (const width of [320, 390, 760, 1440]) {
      await page.setViewportSize({ width, height: 900 }); assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await page.screenshot({ path: `${shots}/${theme}-${width}.png` });
    }
  }
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); assert(await dialog.evaluate(el => el.contains(document.activeElement))); }
  await dialog.getByRole('button', { name: 'Разрешить аналитику' }).click();
  await page.waitForFunction(() => window.__ymCalls?.some(c => c[1] === 'hit'));
  assert.equal(requests, 1);
  assert.equal(await page.evaluate(() => window.__ymCalls.filter(c => c[1] === 'hit').length), 1);
  await page.evaluate(() => { window.goal('rating_save'); window.nav('/catalog?search=private@example.test#secret'); });
  await page.waitForFunction(() => window.__ymCalls?.filter(c => c[1] === 'hit').length === 2);
  await page.evaluate(() => window.goal('search'));
  let calls = await page.evaluate(() => window.__ymCalls);
  assert.deepEqual(calls.filter(c => c[1] === 'reachGoal').map(c => c[2]), ['title_open', 'rating_save']);
  assert(!JSON.stringify(calls).includes('private@example.test')); assert(!JSON.stringify(calls).includes('secret'));
  const other = await context.newPage(); await other.goto('https://moviemovie.ru/catalog');
  await other.evaluate(() => localStorage.setItem('mg_analytics_consent_v1', 'declined'));
  await page.waitForFunction(() => window.__ymCalls?.at(-1)?.[1] === 'destruct');
  await other.evaluate(() => localStorage.setItem('mg_analytics_consent_v1', 'accepted'));
  await page.waitForFunction(() => window.__ymCalls?.at(-1)?.[1] === 'hit');
  await other.close();
  await page.evaluate(() => window.nav('/chat?with=123&token=secret'));
  await page.waitForFunction(() => window.__ymCalls?.at(-1)?.[1] === 'destruct');
  const count = (await page.evaluate(() => window.__ymCalls)).length;
  await page.evaluate(() => window.goal('watchlist_add')); assert.equal((await page.evaluate(() => window.__ymCalls)).length, count);
  await page.getByRole('button', { name: 'Настройки аналитики' }).click(); await dialog.getByRole('button', { name: 'Не разрешать' }).click();
  await page.evaluate(() => { window.nav('/movie/8'); window.goal('title_open'); }); assert.equal((await page.evaluate(() => window.__ymCalls)).length, count);
  await page.reload(); await page.addScriptTag({ content: outputFiles[0].text }); await page.getByRole('button', { name: 'Настройки аналитики' }).click(); await dialog.waitFor(); assert.equal(requests, 1); await page.keyboard.press('Escape');
  // A choice must work even when both reads and writes to localStorage are blocked.
  const blocked = await browser.newContext();
  await blocked.route('**/*', route => route.request().isNavigationRequest() ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort());
  await blocked.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw Error('blocked'); } }); });
  const b = await blocked.newPage(); await b.goto('https://moviemovie.ru/catalog'); await b.addScriptTag({ content: outputFiles[0].text });
  await b.getByRole('complementary').getByRole('button', { name: 'Не разрешать' }).click(); assert.equal(await b.locator('.analytics-banner').count(), 0);
  await b.getByRole('button', { name: 'Настройки аналитики' }).click(); assert((await b.getByRole('dialog').innerText()).includes('выключена'));
  // A failed write must not restore an older accepted choice during local synchronization.
  const readonly = await browser.newContext(); let readonlyRequests = 0;
  await readonly.route('**/*', route => { if (route.request().isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: html }); readonlyRequests++; return route.abort(); });
  await readonly.addInitScript(() => { localStorage.setItem('mg_analytics_consent_v1', 'accepted'); Storage.prototype.setItem = () => { throw Error('readonly'); }; });
  const r = await readonly.newPage(); await r.goto('https://moviemovie.ru/profile'); await r.addScriptTag({ content: outputFiles[0].text });
  await r.getByRole('button', { name: 'Настройки аналитики' }).click(); await r.getByRole('dialog').getByRole('button', { name: 'Не разрешать' }).click();
  await r.evaluate(() => window.nav('/catalog')); await r.getByRole('button', { name: 'Настройки аналитики' }).click();
  assert((await r.getByRole('dialog').innerText()).includes('выключена')); assert.equal(readonlyRequests, 0); await readonly.close();
  // Host gating excludes local and Arena previews, even in a production build.
  await open('/admin'); assert.equal(await banner.count(), 0);
  await page.goto('https://3012-fixture.e2b.app/catalog'); await page.addScriptTag({ content: outputFiles[0].text });
  await page.getByRole('button', { name: 'Настройки аналитики' }).click(); assert((await dialog.innerText()).includes('В этой среде счётчик отключён')); assert.equal(requests, 1);
  assert.deepEqual(errors, []); await blocked.close(); await context.close();
  console.log('PASS analytics UI/runtime: zero vendor requests before consent/after refusal, opt-in, one script, safe SPA hits, goal/query/privacy gating, private-route destruction, persisted/cross-tab revoke, blocked/read-only storage, preview exclusion, focus/Escape, dark/light × four widths. All vendor responses mocked. Screenshots:', shots);
} finally { await browser.close(); }
