// Production React components + real CSS, fictional in-memory data. No DB or provider requests.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const deps = createRequire(process.env.UI_TEST_DEPS ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium } = deps('playwright-core');
const executable = deps('@sparticuz/chromium').default;
const server = spawn(process.execPath, ['scripts/dev/cinema-interactions-demo.mjs'], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, reducedMotion: 'no-preference' });
  const errors = [], outside = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (route.request().url().startsWith(base) || route.request().url().startsWith('data:')) return route.continue();
    outside.push(route.request().url()); return route.abort();
  });
  const active = '.interactions-demo > .film-grid > [data-spotlight]';
  const cards = page.locator('.interactions-demo > .film-grid > .film-card');
  const opacity = locator => locator.evaluate(el => Number(getComputedStyle(el).opacity));
  const waitClear = () => page.waitForFunction(() => !document.querySelector('.film-grid[data-spotlight-active]'));
  await page.goto(base);
  await cards.first().waitFor();
  await page.waitForTimeout(700); // Let existing card entrance animations complete.
  const before = await cards.evaluateAll(nodes => nodes.map(el => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]));
  await cards.first().hover();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(220);
  assert.equal(await page.locator(active).count(), 0, 'Leaving before dwell cancels activation');
  await cards.first().hover();
  assert.equal(await page.locator(active).count(), 0, 'Brief pointer pass does not dim the grid');
  await page.locator(active).waitFor();
  await page.waitForTimeout(750);
  const neighbourOpacity = await opacity(cards.nth(1));
  assert(neighbourOpacity >= .81 && neighbourOpacity <= .83, 'Neighbours dim noticeably to 82% opacity without the old harsh blackout');
  const motion = await cards.first().evaluate(el => ({ duration: getComputedStyle(el).transitionDuration, scale: new DOMMatrixReadOnly(getComputedStyle(el).transform).a }));
  assert(motion.scale <= 1.009, 'Hover enlargement stays subtle');
  assert(motion.duration.includes('0.65s'), 'Enter and return use a slow easing, not a snap');
  assert.equal(await opacity(page.locator('.demo-other-grid .film-card').first()), 1, 'Only the local group dims');
  assert.notEqual(await cards.first().evaluate(el => getComputedStyle(el).transform), 'none');
  assert.deepEqual(await cards.evaluateAll(nodes => nodes.map(el => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight])), before, 'No grid reflow');
  await cards.first().locator('.card-favorite-btn').hover();
  assert.equal(await page.locator(active).count(), 1, 'Moving to a nested button retains spotlight');
  await cards.first().click();
  assert.match(await page.getByRole('status').first().innerText(), /Выбран материал/);
  await page.mouse.move(0, 0); await waitClear();
  // Keyboard has immediate focus without dwell and Escape restores the group.
  await page.keyboard.press('Tab');
  await cards.nth(1).focus();
  await page.waitForFunction(() => document.querySelector('.film-card[data-movie-id="2"]')?.hasAttribute('data-spotlight'));
  await page.keyboard.press('Escape'); await waitClear();
  await page.locator('h1').click();
  await cards.nth(1).hover(); await page.locator(active).waitFor();
  await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await waitClear();
  await page.mouse.move(0, 0); await cards.nth(2).hover(); await page.locator(active).waitFor();
  await page.evaluate(() => document.dispatchEvent(new Event('scroll'))); await waitClear();
  await page.getByRole('button', { name: 'Изменить подборку' }).click();
  assert.equal(await cards.count(), 2); await waitClear();
  await cards.first().hover(); await page.locator(active).waitFor();
  await page.getByRole('button', { name: 'Показать / скрыть сетку' }).click(); await waitClear();
  await page.getByRole('button', { name: 'Показать / скрыть сетку' }).click();
  await page.getByRole('button', { name: 'Изменить подборку' }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await cards.first().hover(); await page.locator(active).waitFor();
  assert.equal(await cards.first().evaluate(el => getComputedStyle(el).transform), 'none');
  await page.mouse.move(0, 0); await waitClear();

  for (const label of ['Список', 'Больше постеров', 'Карточки']) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await cards.first().hover(); await page.locator(active).waitFor();
    assert.equal(await cards.first().evaluate(el => getComputedStyle(el).transform), 'none');
    await page.mouse.move(0, 0); await waitClear();
  }
  await page.emulateMedia({ forcedColors: 'active' });
  await cards.first().hover(); await page.locator(active).waitFor();
  assert.equal(await opacity(cards.nth(1)), 1);
  assert.equal(await cards.first().evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
  await page.mouse.move(0, 0); await waitClear();
  await page.emulateMedia({ forcedColors: 'none' });
  await page.getByRole('button', { name: 'Открыть рулетку' }).click();
  const dialog = page.locator('dialog.cinema-roulette');
  assert.equal(await dialog.locator('.rr-styles button').count(), 5);
  const cylinder = () => dialog.locator('[data-style="cylinder"]');
  const winner = async () => {
    const result = dialog.locator('.rr-result'); await result.waitFor();
    const id = Number(await result.getAttribute('data-winner-id'));
    assert.equal(await dialog.locator('.rr-cylinder-shot').getAttribute('data-film-id'), String(id));
    assert.equal(await dialog.locator('.rr-cylinder-chamber.is-selected').getAttribute('data-film-id'), String(id));
    const delta = await dialog.locator('.rr-cylinder-disc').evaluate(el => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      const angle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
      const chamber = Number(el.querySelector('.is-selected').dataset.index) * 60;
      const value = ((angle + chamber) % 360 + 360) % 360;
      return Math.min(value, 360 - value);
    });
    assert(delta < .02, `Winner aligned with firing sight: ${delta}`);
    return id;
  };
  for (const [source, allowed] of Object.entries({ surprise: [1,2,3,4,5,6,7,8], unwatched: [1,3,4,5,6,7,8], watchlist: [1,3,5], evening: [1,3,4,5,6,7] })) {
    await dialog.locator(`.rr-modes [data-mode="${source}"]`).click();
    await cylinder().click();
    assert.equal(await dialog.locator('.rr-cylinder-chamber').count(), 6);
    await dialog.locator('.rr-spin').click();
    assert(allowed.includes(await winner()), `Cylinder respects source ${source}`);
  }
  // Geometry in compact mobile, tablet and desktop. Skip must resolve the same draw.
  await dialog.locator('.rr-modes [data-mode="surprise"]').click();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await dialog.locator('.rr-spin').click(); await winner();
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${width}: no horizontal dialog overflow`);
  }
  // No repeats until this source's eligible pool is exhausted, across repeated shots.
  await dialog.getByRole('button', { name: 'Закрыть рулетку' }).click();
  await page.getByRole('button', { name: 'Открыть рулетку' }).click(); await cylinder().click();
  const seen = new Set();
  for (let i = 0; i < 8; i++) {
    await dialog.locator('.rr-spin').click();
    seen.add(await winner());
  }
  assert.equal(seen.size, 8);
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await dialog.locator('.rr-spin').click();
  await dialog.locator('.rr-machine[data-phase="spinning"]').waitFor();
  assert(await dialog.locator('.rr-spin').isDisabled());
  await dialog.locator('.rr-machine[data-phase="done"]').waitFor({ timeout: 7000 });
  await winner();
  await dialog.locator('.rr-spin').click();
  await dialog.getByRole('button', { name: 'Пропустить анимацию' }).click(); await winner();
  await dialog.locator('.rr-spin').click();
  await page.emulateMedia({ reducedMotion: 'reduce' }); await winner();
  const save = dialog.getByRole('button', { name: 'Буду смотреть', exact: true });
  if (await save.count()) await save.click();
  assert(await dialog.getByRole('button', { name: 'В списке', exact: true }).isVisible());
  await dialog.getByRole('button', { name: 'Закрыть рулетку' }).click();
  await page.getByRole('button', { name: 'Изменить подборку' }).click();
  await page.getByRole('button', { name: 'Открыть рулетку' }).click(); await cylinder().click();
  await dialog.locator('.rr-filters summary').click();
  await dialog.getByLabel('Формат', { exact: true }).selectOption('Сериал');
  await dialog.locator('.rr-spin').click();
  assert.equal(await winner(), 2, 'One eligible title still works with five empty chambers');
  assert.equal(await dialog.locator('.rr-cylinder-empty').count(), 5);
  await dialog.getByLabel('Рейтинг от').selectOption('9');
  assert.equal(await dialog.locator('.rr-spin').count(), 0, 'Empty pool cannot spin');
  await dialog.getByRole('button', { name: 'Закрыть рулетку' }).click();
  await page.getByRole('button', { name: 'Режим гостя' }).click();
  await page.getByRole('button', { name: 'Открыть рулетку' }).click();
  for (const source of ['unwatched', 'watchlist']) {
    await dialog.locator(`.rr-modes [data-mode="${source}"]`).click(); await cylinder().click();
    assert.equal(await dialog.locator('.rr-spin').count(), 0);
    assert(await dialog.getByRole('button', { name: 'Войти', exact: true }).isVisible());
  }
  await page.keyboard.press('Escape');
  assert.equal(await dialog.count(), 0);
  const inline = page.locator('.catalog-roulette');
  await inline.getByRole('button', { name: 'Барабан', exact: true }).click();
  for (let i = 0; i < 3; i++) {
    await inline.locator('.rr-spin').click();
    await inline.locator('.rr-result').waitFor();
    assert([1, 2].includes(Number(await inline.locator('.rr-result').getAttribute('data-winner-id'))), 'Inline draw only uses its own filtered pool');
    assert.equal(await inline.locator('.rr-cylinder-shot').evaluate(el => getComputedStyle(el).animationName), 'none');
  }
  // A real touch context must never activate pointer-only spotlight.
  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mobile = await touch.newPage(); await mobile.goto(base);
  await mobile.locator('.film-card').first().tap();
  assert.equal(await mobile.locator('[data-spotlight]').count(), 0);
  await touch.close();
  assert.deepEqual(errors, []); assert.deepEqual(outside, []);
  console.log('PASS cinema interactions: spotlight dwell/local scope/no reflow/nested actions/keyboard/cleanup/touch/reduced motion; cylinder four sources/exact alignment/no repeats/3200ms completion/skip/reduced motion/one title/empty/guest guards/mobile geometry. In-memory fixtures, no DB.');
} finally { await browser?.close(); server.kill(); }
