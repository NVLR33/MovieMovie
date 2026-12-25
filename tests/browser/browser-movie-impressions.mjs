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
  await page.getByRole('heading', { name: 'Рейтинг и впечатления' }).waitFor();
  await page.getByRole('button', { name: 'Войти и оценить', exact: true }).waitFor();
  assert.equal(await page.locator('.impression-dialog').count(), 0);
  const reg = await context.request.post(base + '/api/auth', { data: { action: 'register', email: `impressions-${stamp}@example.test`, username: 'Impression' + stamp, password: 'isolated-impressions-password' } });
  assert.equal(reg.status(), 200); const user = (await reg.json()).user; userIds.push(user.id);
  await db.query('insert into mg_ratings(user_id,movie_id,value) values($1,$2,7.5)', [user.id, ids[0]]);
  await page.reload(); await page.locator('.user-trigger', { hasText: 'Impression' + stamp }).waitFor();
  assert.equal(await page.locator('.detail-ticket').getByRole('button', { name: /Изменить оценку|Оценить по критериям/ }).count(), 0);
  await page.locator('.impression-edit-button').click();
  const dialog = page.getByRole('dialog', { name: 'Твоя оценка', exact: true }); await dialog.waitFor();
  await dialog.locator('.impression-legacy').waitFor();
  const save = dialog.getByRole('button', { name: 'Сохранить оценку', exact: true });
  assert(await save.isDisabled());
  const fields = dialog.locator('.impression-criteria select');
  const values = ['8', '9', '7.5', '9', '7'];
  for (let i = 0; i < 4; i++) await fields.nth(i).selectOption(values[i]);
  assert(await save.isDisabled()); await fields.nth(4).selectOption(values[4]);
  assert.match(await dialog.locator('output').innerText(), /8\.1/);
  for (let i = 0; i < 15; i++) { await page.keyboard.press('Tab'); assert(await dialog.evaluate(el => el.contains(document.activeElement))); }
  await save.click(); await dialog.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelector('.impression-community summary')?.textContent.includes('Подробных: 1'));
  const rating = (await db.query('select value from mg_ratings where user_id=$1 and movie_id=$2', [user.id, ids[0]])).rows[0].value;
  assert(Math.abs(rating - 8.1) < 0.001);
  await page.locator('.impression-my-moods summary').click();
  const options = page.locator('.impression-emotion-options button');
  for (const i of [0, 1, 2]) await options.nth(i).click(); assert(await options.nth(3).isDisabled());
  await page.getByRole('button', { name: 'Сохранить впечатления', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.impression-emotion-footer')?.textContent.includes('Участников: 1'));
  const moodTag = page.locator('.impression-mood-tags a[href="/catalog?emotion=joy"]');
  await moodTag.waitFor();
  assert.equal(await moodTag.locator('small').innerText(), '1');
  // Follow the tag immediately after saving: no reload or stale cached catalogue required.
  await moodTag.click();
  await page.waitForURL('**/catalog?emotion=joy');
  await page.getByRole('heading', { name: 'Настроить курс', exact: true }).waitFor();
  const viewerFilters = page.getByRole('group', { name: 'Настроение зрителей', exact: true });
  assert.equal(await viewerFilters.getByRole('button', { name: /Порадовал/ }).getAttribute('aria-pressed'), 'true');
  await page.locator(`#catalog-results .film-card`).filter({ hasText: 'Оценки Фильм' + stamp }).first().waitFor();
  await viewerFilters.getByRole('button', { name: /Успокоил/ }).click();
  assert.equal(await page.locator('#catalog-results .film-card').filter({ hasText: 'Оценки Фильм' + stamp }).count(), 0);
  assert.equal(await page.locator('.catalog-viewer-moods').count(), 0, 'One visible mood selector, no duplicate disclosure');
  assert.equal(await viewerFilters.getByRole('button').count(), 9);
  for (const name of ['Порадовал', 'Растрогал', 'Встревожил', 'Удивил', 'Вдохновил', 'Успокоил', 'Напугал', 'Оставил равнодушным']) {
    assert(await viewerFilters.getByRole('button', { name, exact: true }).isVisible());
  }
  // Selecting an already-active impression clears it without discarding the other filters.
  await viewerFilters.getByRole('button', { name: 'Успокоил', exact: true }).click();
  assert.equal(await viewerFilters.getByRole('button', { name: /Любое настроение/ }).getAttribute('aria-pressed'), 'true');
  await page.locator('#catalog-results .film-card').filter({ hasText: 'Оценки Фильм' + stamp }).first().waitFor();
  // Legacy editorial links remain readable, but cannot invisibly narrow a new impression search.
  await page.goto(base + '/catalog?mood=night&category=' + encodeURIComponent('Фильм'));
  await viewerFilters.waitFor();
  await page.getByRole('button', { name: /Прежнее настроение/ }).waitFor();
  await viewerFilters.getByRole('button', { name: 'Порадовал', exact: true }).click();
  await page.locator('#catalog-results .film-card').filter({ hasText: 'Оценки Фильм' + stamp }).first().waitFor();
  assert.equal(await page.getByRole('button', { name: /Прежнее настроение/ }).count(), 0);
  await page.getByRole('button', { name: /Тип.*Фильм/ }).waitFor();
  await page.getByRole('button', { name: 'Шаг назад', exact: true }).click();
  await page.getByRole('button', { name: /Прежнее настроение/ }).waitFor();
  assert.equal(await viewerFilters.getByRole('button', { name: 'Порадовал', exact: true }).getAttribute('aria-pressed'), 'false');
  await viewerFilters.getByRole('button', { name: /Любое настроение/ }).click();
  await page.locator('#catalog-results .film-card').filter({ hasText: 'Оценки Фильм' + stamp }).first().waitFor();
  for (const width of [320, 390, 760, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `catalog moods overflow at ${width}`);
    await viewerFilters.screenshot({ path: `${shots}/catalog-moods-${width}.png` });
  }

  await page.goto(base + '/movie/' + ids[0]);
  await page.reload(); await page.waitForFunction(() => document.querySelectorAll('.impression-emotion-options button[aria-pressed=true]').length === 3 && document.querySelector('.movie-impressions')?.getAttribute('aria-busy') === 'false');
  for (const theme of ['dark', 'light']) {
    await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
    for (const width of [320, 390, 760, 1440]) {
      await page.setViewportSize({ width, height: 1000 }); await page.locator('.movie-impressions').scrollIntoViewIfNeeded();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `overflow ${theme}/${width}`);
      if (width === 1440) assert((await page.locator('.movie-impressions').boundingBox()).height < 430, 'compact overview');
      await page.screenshot({ path: `${shots}/${theme}-${width}.png` });
      await page.locator('.impression-edit-button').click(); await dialog.waitFor();
      assert.equal(await fields.nth(2).inputValue(), '7.5');
      assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      const contrast = await fields.first().evaluate(el => {
        const lum = color => { const c = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(n => { const v = n / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return c[0] * .2126 + c[1] * .7152 + c[2] * .0722; };
        const css = getComputedStyle(el), a = lum(css.color), b = lum(css.backgroundColor); return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      }); assert(contrast >= 4.5, `contrast ${theme}/${width}`);
      await page.screenshot({ path: `${shots}/editor-${theme}-${width}.png` });
      await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
      assert(await page.locator('.impression-edit-button').evaluate(el => document.activeElement === el));
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.locator('.mobile-rate-action').click(); await dialog.waitFor();
  assert.equal(await page.locator('.mobile-rating-sheet').count(), 0);
  await fields.nth(0).selectOption('6');
  await page.route('**/api/action', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Тестовый отказ' }) }));
  await save.click(); await dialog.getByText('Сохранение оценки не подтверждено. Твои изменения остались в форме.').waitFor();
  assert.equal(await fields.nth(0).inputValue(), '6'); await page.unroute('**/api/action'); await page.keyboard.press('Escape');
  await page.goto(base + '/movie/' + ids[1]); await page.locator('.user-trigger', { hasText: 'Impression' + stamp }).waitFor();
  await page.locator('.impression-edit-button').click(); await dialog.getByRole('slider', { name: 'Персонажи и озвучка', exact: true }).waitFor(); await page.keyboard.press('Escape');
  // Deployment errors are not network errors: no deceptive retry, no giant disabled form.
  await page.route('**/api/impressions?*', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'IMPRESSIONS_SCHEMA_NOT_READY', error: 'Нужна миграция — тест' }) }));
  await page.reload(); await page.getByRole('alert').filter({ hasText: 'База сайта ещё не обновлена' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Повторить загрузку' }).count(), 0);
  assert.equal(await page.locator('.impression-criteria').count(), 0);
  await page.locator('.user-trigger', { hasText: 'Impression' + stamp }).waitFor();
  await page.locator('.impression-edit-button').click(); await dialog.waitFor();
  await dialog.getByRole('alert').waitFor(); await page.keyboard.press('Escape');
  await page.unroute('**/api/impressions?*');
  // Actual transient errors still offer a working retry.
  await page.route('**/api/impressions?*', route => route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: 'Тестовый сбой сети' }) }));
  await page.reload(); await page.locator('.user-trigger', { hasText: 'Impression' + stamp }).waitFor(); await page.getByRole('button', { name: 'Повторить загрузку' }).waitFor();
  await page.unroute('**/api/impressions?*'); await page.getByRole('button', { name: 'Повторить загрузку' }).click(); await page.locator('.impression-community').waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS compact rating: desktop/mobile real dialog triggers, five required criteria + mean/persistence, emotions, failure drafts, animation labels, focus/Escape/restore, 8 theme/width layouts and select contrast, schema vs transient retry. Screenshots:', shots);
  await context.close();
} finally {
  for (const id of ids) { await db.query('delete from mg_ratings where movie_id=$1', [id]); await db.query('delete from mg_movies where id=$1', [id]); }
  for (const id of userIds) await db.query('delete from mg_users where id=$1', [id]);
  await browser.close(); await db.end();
}
