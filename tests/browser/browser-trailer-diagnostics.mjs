// Isolated diagnostic UI, mocked provider events; never proof of live playback.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const deps = createRequire(process.env.UI_TEST_DEPS ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium } = deps('playwright-core');
const executable = deps('@sparticuz/chromium').default;
const server = spawn(process.execPath, ['scripts/dev/trailer-preview-demo.mjs'], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Demo startup timeout')), 15000);
    server.once('error', reject);
    server.once('exit', code => { clearTimeout(timer); reject(new Error(`Demo exited: ${code}`)); });
    server.stdout.on('data', chunk => {
      const match = String(chunk).match(/0\.0\.0\.0:(\d+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
  });
  const base = `http://127.0.0.1:${port}`;
  browser = await chromium.launch({ executablePath: await executable.executablePath(), args: executable.args.filter(arg => !['--single-process', '--disable-web-security'].includes(arg)), headless: true });
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, reducedMotion: 'no-preference' });
  const errors = [], mediaRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (route.request().url().startsWith(base)) return route.continue();
    if (route.request().url().startsWith('https://rutube.ru/play/embed/')) return route.fulfill({ contentType: 'text/html', body: `<button onclick="parent.postMessage(JSON.stringify({type:'player:changeState',data:{state:'playing',private:'secret'}}),'*')">Play mock</button><script>parent.postMessage(JSON.stringify({type:'player:ready',data:{secret:'private'}}),'*')</script>` });
    if (route.request().url().includes('/video/32676/')) mediaRequests.push(route.request().url());
    return route.abort();
  });
  await page.goto(base);
  await page.getByRole('heading', { name: 'Почему не запускается трейлер?' }).waitFor();
  await page.getByRole('button', { name: 'Открыть обычный плеер' }).click();
  await page.frameLocator('.demo-manual iframe').getByRole('button').click();
  await page.waitForFunction(() => document.querySelector('pre')?.textContent.includes('manual player:changeState playing'));
  assert.match(await page.locator('.demo-manual iframe').getAttribute('src'), /autoplay=false/);
  await page.locator('.demo-cover').first().hover();
  await page.locator('.demo-cover iframe').first().waitFor();
  await page.waitForFunction(() => document.querySelector('pre')?.textContent.includes('cover player:ready'));
  await page.getByRole('button', { name: 'Скачать отчёт' }).scrollIntoViewIfNeeded();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать отчёт' }).click();
  const download = await downloaded;
  const stream = await download.createReadStream();
  let text = ''; for await (const chunk of stream) text += chunk;
  const report = JSON.parse(text);
  assert.deepEqual(report.source, { kind: 'embed', host: 'rutube.ru' });
  assert(report.events.some(event => event.scope === 'manual' && event.state === 'playing'));
  assert(!/secret|private|de17d4d/.test(text));
  await page.getByRole('button', { name: '2. MP4 · 7 психопатов' }).click();
  assert.equal(await page.locator('.demo-manual iframe').count(), 0);
  await page.getByRole('button', { name: 'Открыть обычный плеер' }).click();
  assert.equal(await page.locator('.demo-manual .trailer-direct-frame').count(), 1);
  assert.match(await page.locator('.demo-manual iframe').getAttribute('srcdoc'), /no-referrer/);
  await page.locator('.demo-cover').first().hover();
  await page.waitForFunction(() => document.querySelector('pre')?.textContent.includes('cover video:'));
  assert(mediaRequests.length > 0);
  assert.deepEqual(errors, []);
  console.log('Trailer diagnostics UI: PASS (mocked provider; live playback not verified)');
} finally {
  await browser?.close(); server.kill();
}
