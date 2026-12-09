// Actual production catalog/grid/layouts + real native video decode. No live CDN proof.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { waitForAppReady, browserAudit } from '../support/browser-audit-support.mjs';
const deps = createRequire(process.env.UI_TEST_DEPS ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium } = deps('playwright-core'), executable = deps('@sparticuz/chromium').default;
const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const connectionString = process.env.AUDIT_DATABASE_URL;
assert.equal(new URL(connectionString).searchParams.get('host'), '/tmp/mm-audit-pg');
const db = new Client({ connectionString }); await db.connect();
assert.equal((await db.query("select value from mm_audit_fixture where key='isolated'")).rows[0]?.value, 'yes');
const movieIds = [], studio = `CatalogTrailer${Date.now()}`;
const motion = await readFile('tests/browser/fixtures/hover-motion.mp4');
const browser = await chromium.launch({ executablePath: await executable.executablePath(), args: executable.args.filter(a => !['--single-process', '--disable-web-security'].includes(a)), headless: true });
let audit;
try {
  for (let i = 0; i < 2; i++) movieIds.push((await db.query("insert into mg_movies(title,description,category,genre,studio,year,duration,poster,trailer_url)values($1,'Catalog native autoplay regression','Фильм','Драма',$2,2026,90,'/brand/moviemovie-logo.png',$3)returning id", [`Catalog trailer ${i}`, studio, i === 0 ? `https://catalog-trailer.example.test/clip-${i}.mp4` : 'https://www.kino-teatr.ru/video/59138/video_59138_4df8.mp4'])).rows[0].id);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'no-preference' });
  await context.addInitScript(() => { localStorage.setItem('mg_season_mode', 'off'); });
  await context.route('https://catalog-trailer.example.test/**', route => route.fulfill({ status: 200, contentType: 'video/mp4', body: motion }));
  const isolatedReferrers = [];
  await context.route('https://www.kino-teatr.ru/**', route => {
    const referrer = route.request().headers().referer ?? '';
    isolatedReferrers.push(referrer);
    return referrer ? route.fulfill({ status: 403, body: 'Referrer refused' }) : route.fulfill({ contentType: 'video/mp4', body: motion });
  });
  const page = await context.newPage();
  audit = await browserAudit(page, 'catalog-trailers');
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}/catalog?studio=${studio}`); await waitForAppReady(page);
  const screening = page.locator('.catalog-screening-cover');
  await screening.hover();
  await page.waitForFunction(() => {
    const v = document.querySelector('.catalog-screening-cover video');
    return v && !v.paused && v.muted && v.currentTime > .2 && getComputedStyle(v.closest('.trailer-preview')).opacity === '1';
  });
  await page.mouse.move(0, 0);
  await screening.locator('video').waitFor({ state: 'detached' });
  const card = page.locator(`.film-grid > .film-card[data-movie-id="${movieIds[0]}"]`);
  const cover = card.locator('[data-material-cover]');
  for (const name of ['Карточки', 'Постеры', 'Список', 'Журнал', 'Кинополка']) {
    audit.stage(`Native MP4 in catalog layout ${name}`);
    await page.mouse.move(0, 0);
    await page.getByRole('group', { name: 'Вид каталога', exact: true }).getByRole('button', { name, exact: true }).click();
    await cover.hover();
    await cover.locator('video').waitFor();
    // Keep the 4-second local sample running during pointer-movement checks.
    // This does not stub play/events; natural ended is covered by trailers:browser.
    await cover.locator('video').evaluate(video => { video.loop = true; });
    await page.waitForFunction(id => {
      const video = document.querySelector(`.film-grid .film-card[data-movie-id="${id}"] video`);
      return video && !video.paused && video.muted && video.currentTime > .2 && video.getVideoPlaybackQuality().totalVideoFrames > 1 && getComputedStyle(video.closest('.trailer-preview')).opacity === '1';
    }, movieIds[0], { timeout: 15000 });
    await page.mouse.move(0, 0);
    await cover.locator('video').waitFor({ state: 'detached' });
    // Hovering only the title/text must be equivalent to hovering the artwork.
    await card.locator('h3').hover();
    await cover.locator('video').waitFor();
    // Keep the 4-second local sample running during pointer-movement checks.
    // This does not stub play/events; natural ended is covered by trailers:browser.
    await cover.locator('video').evaluate(video => { video.loop = true; });
    await page.waitForFunction(id => {
      const video = document.querySelector(`.film-grid .film-card[data-movie-id="${id}"] video`);
      return video && !video.paused && video.muted && video.currentTime > .2 && video.getVideoPlaybackQuality().totalVideoFrames > 1 && getComputedStyle(video.closest('.trailer-preview')).opacity === '1';
    }, movieIds[0], { timeout: 15000 });
    // Moving within the same card must not tear down or restart the player.
    const session = await cover.locator('video').elementHandle();
    const box = await card.locator('h3').boundingBox();
    assert(box, 'Hovered title has geometry');
    // Raw in-card pointer motion, not locator.hover(), which may auto-scroll
    // and intentionally trigger the production scroll-to-stop safeguard.
    await page.mouse.move(box.x + Math.min(3, box.width / 2), box.y + box.height / 2);
    assert(await session.evaluate(video => video.isConnected && !video.paused));
    await page.mouse.move(0, 0);
    await cover.locator('video').waitFor({ state: 'detached' });
    const isolated = page.locator(`.film-grid > .film-card[data-movie-id="${movieIds[1]}"] [data-material-cover]`);
    await isolated.hover();
    await page.waitForFunction(id => {
      const card = document.querySelector(`.film-card[data-movie-id="${id}"]`);
      const video = card?.querySelector('.trailer-direct-frame')?.contentDocument?.querySelector('video');
      const preview = card?.querySelector('.trailer-preview');
      return video && preview && !video.paused && video.muted && video.currentTime > .2 && video.getVideoPlaybackQuality().totalVideoFrames > 1 && getComputedStyle(preview).opacity === '1';
    }, movieIds[1]);
    await page.mouse.move(0, 0);
    await isolated.locator('iframe').waitFor({ state: 'detached' });
  }
  assert(isolatedReferrers.length >= 5 && isolatedReferrers.every(value => value === ''), 'Reported host plays without referrer in every catalog layout');
  assert.deepEqual(errors, []);
  await audit.finish();
  console.log('PASS production catalog: real muted H.264/AAC hover playback, advancing time/decoded frames/visible preview and leave cleanup on artwork AND title in cards/posters/list/journal/shelf. Marker-guarded local SQL; no live external availability claim.');
} catch (error) { await audit?.finish(error); throw error; }
finally {
  await browser.close();
  if (movieIds.length) await db.query('delete from mg_movies where id=any($1::int[])', [movieIds]);
  await db.end();
}
