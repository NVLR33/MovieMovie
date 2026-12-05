// Real Next snapshot traffic; fake only the SSE event source and controlled response timing.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { waitForAppReady, browserAudit } from '../support/browser-audit-support.mjs';
const deps = createRequire(process.env.UI_TEST_DEPS ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium: pw } = deps('playwright-core'), chromium = deps('@sparticuz/chromium').default;
const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const url = process.env.AUDIT_DATABASE_URL;
assert(url && new URL(url).searchParams.get('host') === '/tmp/mm-audit-pg');
const db = new Client({ connectionString: url });
await db.connect();
assert.equal((await db.query("select value from mm_audit_fixture where key='isolated'")).rows[0]?.value, 'yes');
const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: chromium.args.filter(a => !['--single-process', '--disable-web-security'].includes(a)), headless: true });
let userId, audit, release;
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const stamp = Date.now();
  const signup = await context.request.post(base + '/api/auth', { data: { action: 'register', email: `perf-browser-${stamp}@example.test`, username: 'PerfBrowser' + stamp, password: 'isolated-performance-password' } });
  assert.equal(signup.status(), 200);
  userId = (await signup.json()).user.id;
  await context.addInitScript(() => {
    localStorage.setItem('mg_season_mode', 'off');
    localStorage.setItem('mg_ambient_canvas', 'false');
    window.__testSources = [];
    class Source extends EventTarget {
      readyState = 1;
      constructor() { super(); window.__testSources.push(this); setTimeout(() => this.onopen?.(new Event('open')), 0); }
      close() { this.readyState = 2; }
    }
    window.EventSource = Source;
  });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  audit = await browserAudit(page, 'performance');
  let requests = 0, active = 0, maxActive = 0, fail = false;
  let firstSeen, secondSeen;
  const first = new Promise(done => { firstSeen = done; });
  const second = new Promise(done => { secondSeen = done; });
  const gate = new Promise(done => { release = done; });
  await context.route('**/api/data', async route => {
    const n = ++requests;
    active++; maxActive = Math.max(maxActive, active);
    try {
      if (n === 1) { firstSeen(); await gate; }
      if (n === 2) secondSeen();
      if (fail) await route.fulfill({ status: 503, json: { error: 'temporary test outage' } });
      else await route.fulfill({ response: await route.fetch() });
    } finally { active--; }
  });
  const emit = () => page.evaluate(() => {
    const current = window.__testSources.filter(s => s.readyState === 1).at(-1);
    for (let i = 0; i < 30; i++) current.dispatchEvent(new MessageEvent('sync', { data: JSON.stringify({ channels: ['chat', 'social'] }) }));
  });
  audit.stage('initial snapshot and live burst never overlap');
  await page.goto(base + '/');
  await first;
  await page.waitForFunction(() => window.__testSources?.some(s => s.readyState === 1));
  await emit();
  await page.waitForTimeout(1300); // Exceeds the documented 900ms live debounce while the first snapshot is gated.
  assert.equal(requests, 1, 'The live burst queues a trailing read, not parallel initial snapshots');
  release();
  await second;
  await waitForAppReady(page);
  await page.locator('.spotlight-stage').waitFor();
  assert.equal(maxActive, 1);
  assert.equal(requests, 2, 'Thirty events collapse to one trailing snapshot');
  audit.stage('failed refresh preserves member homepage and manual retry recovers');
  fail = true;
  await emit();
  const retry = page.getByRole('button', { name: 'Повторить обновление', exact: true });
  await retry.waitFor();
  await waitForAppReady(page);
  assert.equal(await page.locator('.spotlight-stage').count(), 1);
  assert.equal(await page.locator('.guest-welcome').count(), 0);
  fail = false;
  await retry.click();
  await retry.waitFor({ state: 'detached' });
  assert.equal(await page.locator('.spotlight-stage').count(), 1);
  assert.equal((await db.query('select xp from mg_users where id=$1', [userId])).rows[0].xp, 0);
  assert.deepEqual(errors, []);
  await audit.finish();
  console.log('PASS browser performance: initial + 30 live events produce two sequential snapshots, max concurrency one; failed refresh preserves member state and shows non-blocking retry; recovery clears notice; no XP writes or runtime errors.');
} catch (error) { await audit?.finish(error); throw error; }
finally {
  release?.();
  await browser.close();
  if (userId) { await db.query('delete from mg_notifications where user_id=$1 or actor_id=$1', [userId]); await db.query('delete from mg_users where id=$1', [userId]); }
  await db.end();
}
