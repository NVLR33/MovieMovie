// Actual app + marker-guarded isolated database. Never run against production.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { Client } from 'pg';
const deps = createRequire(process.env.UI_TEST_DEPS ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium: pw } = deps('playwright-core'), chromium = deps('@sparticuz/chromium').default;
const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
assert.equal(new URL(process.env.AUDIT_DATABASE_URL).searchParams.get('host'), '/tmp/mm-audit-pg');
const db = new Client({ connectionString: process.env.AUDIT_DATABASE_URL }); await db.connect();
assert.equal((await db.query("select value from mm_audit_fixture where key='isolated'")).rows[0]?.value, 'yes');
const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: chromium.args.filter(a => !['--single-process', '--disable-web-security'].includes(a)), headless: true });
const ids = [], userIds = [], stamp = Date.now(), shots = '/tmp/mm-impressions-screenshots';
await mkdir(shots, { recursive: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const errors = [], page = await context.newPage(); page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.message));
  for (const category of ['Фильм', 'Аниме-фильм']) {
    ids.push((await db.query("insert into mg_movies(title,description,category,genre,year,duration,poster,country) values($1,'История о выборе и дружбе.',$2,'Драма',2020,95,'/brand/moviemovie-logo.png','Россия') returning id", ['Оценки ' + category + stamp, category])).rows[0].id);
  }
  await page.goto(base + '/movie/' + ids[0]);
  await page.getByRole('heading', { name: 'Из чего складывается оценка' }).waitFor();
  await page.getByRole('button', { name: 'Войти и оценить', exact: true }).waitFor();
  assert.equal(await page.locator('.impression-criteria select:disabled').count(), 5);
  const reg = await context.request.post(base + '/api/auth', { data: { action: 'register', email: `impressions-${stamp}@example.test`, username: 'Impression' + stamp, password: 'isolated-impressions-password' } });
  assert.equal(reg.status(), 200); const user = (await reg.json()).user; userIds.push(user.id);
  await db.query('insert into mg_ratings(user_id,movie_id,value) values($1,$2,7.5)', [user.id, ids[0]]);
  await page.reload();
  await page.locator('.impression-legacy').waitFor();
  const save = page.getByRole('button', { name: 'Сохранить оценку', exact: true });
  assert(await save.isDisabled());
  const fields = page.locator('.impression-criteria select');
  const values = ['8', '9', '7.5', '9', '7'];
  for (let i = 0; i < 4; i++) await fields.nth(i).selectOption(values[i]);
  assert(await save.isDisabled());
  await fields.nth(4).selectOption(values[4]);
  assert.match(await page.locator('.impression-total output').innerText(), /8\.1/);
  await save.click();
  await page.waitForFunction(() => document.querySelector('.impression-community summary')?.textContent.includes('подробных оценок: 1'));
  const rating = (await db.query('select value from mg_ratings where user_id=$1 and movie_id=$2', [user.id, ids[0]])).rows[0].value;
  assert(Math.abs(rating - 8.1) < 0.001);
  const options = page.locator('.impression-emotion-options button');
  for (const i of [0, 1, 2]) await options.nth(i).click();
  assert(await options.nth(3).isDisabled());
  await page.getByRole('button', { name: 'Сохранить впечатления', exact: true }).click();
  await page.getByRole('heading', { name: 'Общая картина · участников: 1' }).waitFor();
  await page.reload();
  await save.waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.impression-emotion-options button[aria-pressed=true]').length === 3 && document.querySelector('.movie-impressions')?.getAttribute('aria-busy') === 'false');
  assert.equal(await page.locator('.impression-emotion-options button[aria-pressed=true]').count(), 3);
  assert.equal(await fields.nth(2).inputValue(), '7.5');
  for (const theme of ['dark', 'light']) {
    await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
    for (const width of [320, 390, 760, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.locator('.movie-impressions').scrollIntoViewIfNeeded();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `overflow ${theme}/${width}`);
      assert(await page.locator('.movie-impressions').evaluate(el => el.scrollWidth <= el.clientWidth + 1), `form overflow ${width}`);
      const contrast = await fields.first().evaluate(el => {
        const luminance = color => {
          const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(n => { const v = n / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
          return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
        };
        const css = getComputedStyle(el), a = luminance(css.color), b = luminance(css.backgroundColor);
        return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      });
      assert(contrast >= 4.5, `select contrast ${contrast} ${theme}/${width}`);
      await page.screenshot({ path: `${shots}/${theme}-${width}.png` });
    }
  }
  // Mobile main actions lead to the same criterion form, never a raw-score sheet.
  await page.setViewportSize({ width: 390, height: 900 });
  await page.locator('.mobile-rate-action').click();
  assert.equal(await page.locator('#story-verdict').evaluate(el => document.activeElement === el), true);
  assert.equal(await page.locator('.mobile-rating-sheet').count(), 0);
  // Mobile destinations: games have moved to More, while Together is primary.
  assert.equal(await page.locator('.mobile-bottom-nav a[href="/collab"]').count(), 1);
  assert.equal(await page.locator('.mobile-bottom-nav a[href="/games"]').count(), 0);
  // Failed save keeps the entered values, reports failure, and can be retried.
  await fields.nth(0).selectOption('6');
  await page.route('**/api/action', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Тестовый отказ' }) }));
  await save.click(); await page.getByText('Оценка не сохранена. Твои изменения остались в форме.').waitFor();
  assert.equal(await fields.nth(0).inputValue(), '6'); await page.unroute('**/api/action');
  await page.goto(base + '/movie/' + ids[1]);
  await page.getByLabel('Персонажи и озвучка', { exact: true }).waitFor();
  assert.equal(await page.locator('.impression-emotion-options button[aria-pressed=true]').count(), 0);
  // Independent read unavailable: no silent fallback to manual scores or fabricated aggregates.
  await page.route('**/api/impressions?*', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Нужна миграция — тест' }) }));
  await page.reload(); await page.getByRole('alert').filter({ hasText: 'Нужна миграция' }).waitFor();
  assert(await page.getByRole('button', { name: 'Сохранить оценку', exact: true }).isDisabled());
  assert.equal(await page.locator('.impression-community').count(), 0);
  await page.unroute('**/api/impressions?*'); await page.getByRole('button', { name: 'Повторить загрузку' }).click();
  await page.locator('.impression-community').waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: real criteria save and mean, guest boundary, legacy preservation, emotion cap/persistence, dark/light at 4 widths, mobile unified form/navigation, failure draft preservation, animation labels, unavailable-schema retry. Screenshots:', shots);
  await context.close();
} finally {
  for (const id of ids) { await db.query('delete from mg_ratings where movie_id=$1', [id]); await db.query('delete from mg_movies where id=$1', [id]); }
  for (const id of userIds) await db.query('delete from mg_users where id=$1', [id]);
  await browser.close(); await db.end();
}
