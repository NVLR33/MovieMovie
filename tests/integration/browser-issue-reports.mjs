// Actual app + explicitly marker-guarded isolated DB. Never production.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { Client } from 'pg';
const deps = createRequire(process.env.UI_TEST_DEPS ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium: pw } = deps('playwright-core'), chromium = deps('@sparticuz/chromium').default;
const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000', connectionString = process.env.AUDIT_DATABASE_URL;
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
assert.equal(new URL(connectionString).searchParams.get('host'), '/tmp/mm-audit-pg');
const db = new Client({ connectionString }); await db.connect();
assert.equal((await db.query("select value from mm_audit_fixture where key='isolated'")).rows[0]?.value, 'yes');
const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: chromium.args.filter(a => !['--single-process', '--disable-web-security'].includes(a)), headless: true });
const stamp = Date.now(), shots = '/tmp/mm-reports-screenshots'; await mkdir(shots, { recursive: true });
let userId, movieId;
try {
  movieId = (await db.query("insert into mg_movies(title,description,category,genre,year,duration,poster) values($1,'Описание для проверки обратной связи.','Фильм','Драма',2020,95,'/brand/moviemovie-logo.png') returning id", ['Баги ' + stamp])).rows[0].id;
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(30000);
  await page.goto(base + '/movie/' + movieId);
  const titleButton = page.getByRole('button', { name: 'Нашли ошибку?', exact: true });
  await titleButton.click(); await page.locator('.auth-modal').waitFor();
  await page.keyboard.press('Escape');
  const registration = await context.request.post(base + '/api/auth', { data: { action: 'register', email: `report-${stamp}@example.test`, username: 'Report' + stamp, password: 'isolated-reports-password' } });
  assert.equal(registration.status(), 200); userId = (await registration.json()).user.id;
  await page.reload(); await page.locator('.impression-criteria select:not(:disabled)').first().waitFor(); await titleButton.click();
  const dialog = page.getByRole('dialog', { name: 'Ошибка в тайтле' }); await dialog.waitFor();
  await page.getByLabel('Описание ошибки', { exact: true }).fill('На телефоне трейлер не открывается. Нажимаю кнопку, но ничего не происходит.');
  assert((await dialog.innerText()).includes('Баги ' + stamp));
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); assert(await dialog.evaluate(el => el.contains(document.activeElement))); }
  for (const theme of ['dark', 'light']) {
    await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
    for (const width of [320, 390, 760, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `page overflow ${theme}/${width}`);
      assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `dialog overflow ${theme}/${width}`);
      await page.screenshot({ path: `${shots}/form-${theme}-${width}.png` });
    }
  }
  await page.route('**/api/reports', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Тестовый отказ' }) }));
  await page.getByRole('button', { name: 'Отправить заявку', exact: true }).click();
  await dialog.getByRole('alert').waitFor(); assert((await page.getByLabel('Описание ошибки', { exact: true }).inputValue()).includes('На телефоне'));
  await page.unroute('**/api/reports'); await page.getByRole('button', { name: 'Отправить заявку', exact: true }).click();
  await page.getByRole('heading', { name: 'Спасибо, что помогаете!' }).waitFor();
  const report = (await db.query('select * from mg_issue_reports where user_id=$1', [userId])).rows[0];
  assert.equal(report.movie_id, movieId); assert.equal(report.movie_title, 'Баги ' + stamp); assert.equal(report.status, 'new');
  await page.getByRole('button', { name: 'Готово', exact: true }).click();
  assert(await titleButton.evaluate(el => el === document.activeElement));
  assert.equal((await context.request.get(base + '/api/reports')).status(), 403);
  // General form in footer attaches pathname only, with no movie association or query leakage.
  await page.goto(base + '/catalog?q=private-value');
  await page.locator('.user-trigger', { hasText: 'Report' + stamp }).waitFor();
  await page.locator('.shell-footer').getByRole('button', { name: 'Сообщить о баге', exact: true }).click();
  await page.getByLabel('Описание ошибки', { exact: true }).fill('После нажатия на фильтр список не меняется. Ожидаю увидеть другой список.');
  await page.getByRole('button', { name: 'Отправить заявку', exact: true }).click();
  await page.getByRole('heading', { name: 'Спасибо, что помогаете!' }).waitFor();
  const general = (await db.query('select * from mg_issue_reports where user_id=$1 and movie_id is null', [userId])).rows[0];
  assert.equal(general.page_path, '/catalog');
  await page.getByRole('button', { name: 'Готово', exact: true }).click();
  await page.locator('.topbar').getByRole('button', { name: 'Сообщить о баге', exact: true }).click();
  await page.getByRole('dialog', { name: 'Сообщить о баге', exact: true }).waitFor(); await page.keyboard.press('Escape');
  // Moderator sees the queue and can process both types without admin account access.
  await db.query("update mg_users set role='moderator' where id=$1", [userId]);
  await page.goto(base + '/admin?tab=reports');
  const queue = page.getByRole('region', { name: 'Заявки об ошибках' }); await queue.waitFor();
  const search = page.getByLabel('Поиск заявок', { exact: true }); await search.fill("Баги " + stamp); await queue.getByRole('button', { name: 'Найти', exact: true }).click();
  await page.waitForFunction(id => document.querySelectorAll('.issue-report-card').length === 1 && document.querySelector('.issue-report-card h3')?.textContent.startsWith('#' + id + ' '), report.id);
  const card = page.locator('.issue-report-card');
  for (const theme of ['dark', 'light']) {
    await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
    for (const width of [320, 390, 760, 1440]) {
      await page.setViewportSize({ width, height: 1000 }); await card.scrollIntoViewIfNeeded();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `queue overflow ${theme}/${width}`);
      await page.screenshot({ path: `${shots}/queue-${theme}-${width}.png` });
    }
  }
  await page.getByLabel(`Статус заявки #${report.id}`, { exact: true }).selectOption('resolved');
  await page.getByLabel(`Результат обработки #${report.id}`, { exact: true }).fill('Исправили ссылку на трейлер, проверили запуск.');
  await card.getByRole('button', { name: 'Сохранить обработку', exact: true }).click();
  await page.getByText('В этом разделе заявок пока нет.', { exact: true }).waitFor();
  await page.getByLabel('Фильтр статуса', { exact: true }).selectOption('resolved');
  await page.getByText('Последняя обработка:', { exact: false }).waitFor();
  assert.equal((await db.query('select status from mg_issue_reports where id=$1', [report.id])).rows[0].status, 'resolved');
  assert.equal((await db.query("select count(*)::int n from mg_admin_audit where target_type='issue_report' and target_id=$1", [report.id])).rows[0].n, 1);
  // Stale-version failure preserves moderator's draft for reconciliation.
  await db.query('update mg_issue_reports set version=version+1 where id=$1', [report.id]);
  await page.getByLabel(`Результат обработки #${report.id}`, { exact: true }).fill('Черновик повторной проверки');
  await card.getByRole('button', { name: 'Сохранить обработку', exact: true }).click();
  await card.getByRole('alert').waitFor(); assert.equal(await page.getByLabel(`Результат обработки #${report.id}`, { exact: true }).inputValue(), 'Черновик повторной проверки');
  assert.deepEqual(errors, []);
  console.log('PASS browser reports: guest boundary, title/general/header forms, focus trap/Escape/restore, failed-submit draft and retry, real persistence/path privacy, moderator queue/search/status/result/audit, conflict draft, dark/light × 4 widths. Screenshots:', shots);
  await context.close();
} finally {
  if (userId) { await db.query("delete from mg_admin_audit where actor_id=$1 and action='report.review'", [userId]); await db.query('delete from mg_issue_reports where user_id=$1', [userId]); await db.query('delete from mg_users where id=$1', [userId]); }
  if (movieId) await db.query('delete from mg_movies where id=$1', [movieId]);
  await browser.close(); await db.end();
}
