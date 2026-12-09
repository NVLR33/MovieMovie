// Production UI + SQL service, two isolated browser sessions and disposable PGlite.
// Demo identity headers replace getUser ONLY in the fixture. No production DB/auth/streaming claims.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const deps = createRequire(process.env.UI_TEST_DEPS ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium } = deps('playwright-core');
const executable = deps('@sparticuz/chromium').default;
const server = spawn(process.execPath, ['--import', 'tsx', 'scripts/dev/shared-choice-demo.ts'], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
let browser;
try {
  const port = await new Promise((resolve, reject) => {
    let logs = '';
    const timer = setTimeout(() => reject(new Error(`Fixture startup timeout: ${logs}`)), 25000);
    server.stderr.on('data', chunk => { logs += chunk; });
    server.once('error', reject);
    server.once('exit', code => { clearTimeout(timer); reject(new Error(`Fixture exited ${code}: ${logs}`)); });
    server.stdout.on('data', chunk => { const match = String(chunk).match(/0\.0\.0\.0:(\d+)/); if (match) { clearTimeout(timer); resolve(match[1]); } });
  });
  const base = `http://127.0.0.1:${port}`;
  browser = await chromium.launch({ executablePath: await executable.executablePath(), args: executable.args.filter(arg => !['--single-process', '--disable-web-security'].includes(arg)), headless: true });
  const contexts = await Promise.all([browser.newContext({ viewport: { width: 1280, height: 1000 } }), browser.newContext({ viewport: { width: 390, height: 844 } })]);
  const [host, guest] = await Promise.all(contexts.map(context => context.newPage()));
  const errors = [];
  for (const page of [host, guest]) page.on('pageerror', error => errors.push(error.message));
  await host.goto(base);
  await host.getByText('Создать общий выбор', { exact: true }).click();
  await host.getByRole('checkbox').nth(0).check();
  await host.getByRole('checkbox').nth(1).check();
  await host.getByRole('button', { name: 'Сохранить подборку', exact: true }).click();
  await host.getByRole('heading', { name: 'История для всех.' }).waitFor();
  await host.getByRole('heading', { name: '01 / Подготовка' }).waitFor();
  const invite = host.url(), roomId = new URL(invite).pathname.split('/').at(-1);
  assert.match(roomId, /^[a-f0-9]{32}$/);
  assert(await host.getByRole('button', { name: 'Зафиксировать состав и начать' }).isDisabled());
  await guest.goto(invite);
  await guest.getByLabel('Участник стенда').selectOption('2');
  await guest.getByRole('button', { name: 'Присоединиться к общему выбору' }).click();
  await guest.getByRole('heading', { name: '01 / Подготовка' }).waitFor();
  await host.getByRole('button', { name: 'Обновить', exact: true }).click();
  await host.waitForFunction(() => document.querySelector('.shared-choice-summary')?.textContent.includes('Участников 2/8'));
  let privateReads = 0;
  guest.on('request', request => { if (request.method() === 'POST' && request.url().endsWith('/api/rooms/choice') && request.postDataJSON()?.action === 'watchlist') privateReads++; });
  const proposals = guest.locator('.shared-choice-proposals');
  await proposals.getByText('Предложить из «Буду смотреть»', { exact: true }).click();
  assert.equal(privateReads, 0, 'Opening the section does not fetch the private list');
  await proposals.getByRole('button', { name: 'Показать мой список', exact: true }).click();
  await proposals.getByRole('checkbox').nth(1).waitFor();
  assert(await proposals.getByRole('checkbox').first().isDisabled(), 'Already included titles cannot be proposed twice');
  assert.equal(await host.locator('.shared-choice-ballots article').count(), 2, 'Loading the private preview publishes nothing');
  await proposals.getByRole('checkbox').nth(1).check();
  for (const width of [320, 390, 768]) {
    await guest.setViewportSize({ width, height: 900 });
    assert(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}: private proposal picker fits`);
  }
  await guest.setViewportSize({ width: 390, height: 844 });
  await proposals.getByRole('button', { name: 'Добавить выбранное в общую подборку (1)', exact: true }).click();
  await guest.getByText('Выбранные тайтлы добавлены в общую подборку. Это ещё не голос — ответить нужно будет в раунде.', { exact: true }).waitFor();
  await host.getByRole('button', { name: 'Обновить', exact: true }).click();
  await host.waitForFunction(() => document.querySelectorAll('.shared-choice-ballots article').length === 3);
  const editor = host.locator('.shared-choice-host-editor');
  await editor.getByText('Изменить тайтлы', { exact: true }).click();
  assert(await editor.getByRole('button', { name: 'Сохранить подборку', exact: true }).isDisabled(), 'A stale host draft cannot erase new participant proposals');
  await editor.getByRole('button', { name: 'Загрузить актуальную подборку', exact: true }).click();
  await editor.getByRole('checkbox').nth(2).uncheck();
  // Reload must also discard unsaved edits when the version has not changed.
  await editor.getByRole('button', { name: 'Загрузить актуальную подборку', exact: true }).click();
  await host.waitForFunction(() => document.querySelectorAll('.shared-choice-host-editor input[type=checkbox]')[2]?.checked === true);
  await editor.getByRole('checkbox').nth(2).uncheck();
  await editor.getByRole('button', { name: 'Сохранить подборку', exact: true }).click();
  await host.waitForFunction(() => document.querySelectorAll('.shared-choice-ballots article').length === 2);
  await guest.getByRole('button', { name: 'Обновить', exact: true }).click();
  await guest.waitForFunction(() => document.querySelector('.shared-choice-proposals')?.textContent.includes('Общий состав изменился'));
  assert(await proposals.getByRole('button', { name: 'Добавить выбранное в общую подборку (1)', exact: true }).isDisabled(), 'An old private preview cannot publish against the refreshed room version');
  const ruleEditor = host.getByRole('region', { name: 'Условия комнаты', exact: true });
  await ruleEditor.getByText('Изменить общие условия', { exact: true }).click();
  assert(await ruleEditor.getByRole('button', { name: 'Сохранить общие условия', exact: true }).isDisabled(), 'Old rule draft cannot overwrite a newer room version');
  await ruleEditor.getByRole('button', { name: 'Загрузить актуальные условия', exact: true }).click();
  await ruleEditor.getByLabel('Формат комнаты').selectOption('feature');
  await ruleEditor.getByLabel('Лимит минут на весь тайтл', { exact: true }).fill('90');
  await ruleEditor.getByRole('button', { name: 'Сохранить общие условия', exact: true }).click();
  await ruleEditor.getByText('Нужно обновить подборку (1)', { exact: true }).waitFor();
  assert.equal(await host.locator('.shared-choice-ballots article').count(), 2, 'Rules do not silently remove titles');
  assert(await host.getByRole('button', { name: 'Зафиксировать состав и начать' }).isDisabled());
  await ruleEditor.getByRole('button', { name: 'Загрузить актуальные условия', exact: true }).click();
  await ruleEditor.getByLabel('Лимит минут на весь тайтл', { exact: true }).fill('105');
  for (const width of [320, 390, 768]) {
    await host.setViewportSize({ width, height: 900 });
    assert(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}: rule editor fits`);
  }
  await ruleEditor.getByRole('button', { name: 'Сохранить общие условия', exact: true }).click();
  await host.waitForFunction(() => !document.querySelector('.shared-choice-rule-blockers'));
  await guest.getByRole('button', { name: 'Обновить', exact: true }).click();
  await guest.getByText('Полнометражное кино · не больше 105 мин на весь тайтл', { exact: true }).waitFor();
  await proposals.getByRole('button', { name: 'Обновить личный список и сбросить выбор', exact: true }).click();
  await proposals.getByText('Дольше лимита 105 мин', { exact: false }).waitFor();
  assert(await proposals.getByRole('checkbox').nth(1).isDisabled(), 'Private nomination picker enforces public conditions');
  await host.getByRole('button', { name: 'Зафиксировать состав и начать' }).click();
  await host.getByRole('heading', { name: '02 / Личные ответы' }).waitFor();
  await host.getByText('Условия зафиксированы.', { exact: false }).waitFor();
  assert.equal(await host.getByText('Изменить общие условия', { exact: true }).count(), 0);
  // Polling transports the phase to another real session without a reload.
  await guest.getByRole('heading', { name: '02 / Личные ответы' }).waitFor({ timeout: 8000 });
  const outside = await contexts[1].request.get(`${base}/api/rooms/choice?roomId=${roomId}`, { headers: { 'x-demo-viewer': '3' } });
  assert.equal(outside.status(), 403);
  assert(!JSON.stringify(await outside.json()).includes('memberIds'));
  const late = await contexts[1].request.post(`${base}/api/rooms/choice`, { headers: { 'x-demo-viewer': '3' }, data: { action: 'join', roomId } });
  assert.equal(late.status(), 409);
  for (const width of [320, 390, 768, 1280]) {
    await host.setViewportSize({ width, height: 900 });
    assert(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}: voting fits`);
  }
  const articles = page => page.locator('.shared-choice-ballots article');
  assert.equal(await host.locator('.shared-choice-watched').count(), 0, 'Other people watch markers are private');
  assert.equal(await guest.locator('.shared-choice-watched').count(), 1);
  assert.equal(await articles(guest).nth(0).getByRole('button', { name: 'Подходит', exact: true }).count(), 0);
  const forged = await contexts[1].request.post(`${base}/api/rooms/choice`, { headers: { 'x-demo-viewer': '2' }, data: { action: 'vote', roomId, round: 1, movieId: 1, accept: true, userId: 1 } });
  assert.equal(forged.status(), 409, 'A plain yes and forged body identity cannot bypass own watched history');

  for (let index = 0; index < 2; index++) await articles(host).nth(index).getByRole('button', { name: 'Подходит', exact: true }).click();
  assert(await host.getByRole('button', { name: 'Выбрать из общего пересечения' }).isDisabled());
  await articles(guest).nth(0).getByRole('button', { name: 'Не подходит', exact: true }).click();
  await articles(guest).nth(1).getByRole('button', { name: 'Не подходит', exact: true }).click();
  await guest.getByText(/Общего пересечения нет/).waitFor();
  await guest.getByRole('complementary', { name: 'Помощь с общим выбором', exact: true }).getByRole('heading', { name: 'Пока нет общего варианта', exact: true }).waitFor();
  await host.getByRole('button', { name: 'Обновить', exact: true }).click();
  await host.getByText(/Общего пересечения нет/).waitFor();
  assert(await host.getByRole('button', { name: 'Выбрать из общего пересечения' }).isDisabled());
  await articles(guest).nth(0).getByRole('button', { name: 'Согласен пересмотреть', exact: true }).click();
  await guest.getByText('Подходит всем: 1. Каждый из них имеет равный шанс.').waitFor();
  await guest.reload();
  await articles(guest).nth(0).getByRole('button', { name: 'Согласен пересмотреть', exact: true }).waitFor();
  assert.equal(await articles(guest).nth(0).getByRole('button', { name: 'Согласен пересмотреть', exact: true }).getAttribute('aria-pressed'), 'true');
  const hostPrivacy = await contexts[0].request.get(`${base}/api/rooms/choice?roomId=${roomId}`, { headers: { 'x-demo-viewer': '1' } });
  const hostView = await hostPrivacy.json();
  assert.deepEqual(hostView.watchedIds, []); assert.deepEqual(hostView.rewatchIds, []);
  await articles(guest).nth(0).getByRole('button', { name: 'Не подходит', exact: true }).click();
  await guest.getByText(/Общего пересечения нет/).waitFor();
  await guest.route('**/api/rooms/choice?roomId=*', route => route.abort());
  await guest.getByRole('button', { name: 'Обновить', exact: true }).click();
  await guest.getByRole('alert').filter({ hasText: 'Связь прервалась' }).waitFor();
  assert.equal(await articles(guest).count(), 2, 'A transient read failure preserves the last successful snapshot');
  assert(await articles(guest).nth(1).getByRole('button', { name: 'Подходит', exact: true }).isDisabled());
  await guest.unroute('**/api/rooms/choice?roomId=*');
  await guest.getByRole('button', { name: 'Обновить', exact: true }).click();
  await guest.waitForFunction(() => !document.querySelector('.shared-choice [role="alert"]'));
  await articles(guest).nth(1).getByRole('button', { name: 'Подходит', exact: true }).click();
  await guest.getByText('Подходит всем: 1. Каждый из них имеет равный шанс.').waitFor();
  const privateView = await contexts[1].request.get(`${base}/api/rooms/choice?roomId=${roomId}`, { headers: { 'x-demo-viewer': '2' } });
  const own = await privateView.json();
  assert.deepEqual(own.mine, { 1: false, 2: true }); assert(!('ballots' in own));
  assert.deepEqual(own.watchedIds, [1]); assert.deepEqual(own.rewatchIds, []);
  await host.getByRole('button', { name: 'Обновить', exact: true }).click();
  await host.getByRole('button', { name: 'Выбрать из общего пересечения' }).click();
  await host.locator('.shared-choice-result').waitFor();
  assert.match(await host.locator('.shared-choice-result').innerText(), /Тихая орбита/);
  await guest.reload();
  await guest.locator('.shared-choice-result').waitFor();
  assert.match(await guest.locator('.shared-choice-result').innerText(), /Тихая орбита/);
  // Transfer, reconnect and stale ballot rejection against the real SQL service.
  host.once('dialog', dialog => dialog.accept());
  await host.getByLabel('Передать роль ведущего').selectOption('2');
  await guest.getByRole('button', { name: 'Обновить', exact: true }).click();
  await guest.getByLabel('Передать роль ведущего').waitFor();
  guest.once('dialog', dialog => dialog.accept());
  await guest.getByRole('button', { name: 'Новая подготовка · сбросить ответы' }).click();
  await guest.getByRole('heading', { name: '01 / Подготовка' }).waitFor();
  const stale = await contexts[0].request.post(`${base}/api/rooms/choice`, { headers: { 'x-demo-viewer': '1' }, data: { action: 'vote', roomId, round: 1, movieId: 1, accept: true } });
  assert.equal(stale.status(), 409);
  // New host can close; everybody sees the same terminal state.
  guest.once('dialog', dialog => dialog.accept());
  await guest.getByRole('button', { name: 'Закрыть общий выбор', exact: true }).click();
  await guest.getByRole('heading', { name: 'Общий выбор закрыт' }).waitFor();
  await host.getByRole('button', { name: 'Обновить', exact: true }).click();
  await host.getByRole('heading', { name: 'Общий выбор закрыт' }).waitFor();
  for (const width of [320, 390, 768, 1280]) {
    await host.setViewportSize({ width, height: 900 });
    assert(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}: page fits`);
  }
  // Programme and real room transport; provider API is deliberately mocked, not a live playback claim.
  let providerLoads = 0;
  const mockAPI = `window.__cinemaPlayers=[];window.YT={Player:class{
    constructor(element, options){this.position=0;this.state=2;this.anchor=Date.now();this.options=options;this.destroyed=false;
      this.frame=document.createElement('iframe');this.frame.title='Test YouTube adapter';element.replaceWith(this.frame);window.__cinemaPlayers.push(this);queueMicrotask(()=>options.events.onReady());}
    getCurrentTime(){return this.position+(this.state===1?(Date.now()-this.anchor)/1000:0)}
    getDuration(){return 3600}
    getPlayerState(){return this.state}
    seekTo(seconds){this.position=seconds;this.anchor=Date.now();this.seeks=(this.seeks||0)+1}
    playVideo(){if(this.state!==1){this.anchor=Date.now();this.state=1;}}
    pauseVideo(){this.position=this.getCurrentTime();this.state=2;this.anchor=Date.now();}
    destroy(){this.destroyed=true;this.frame.remove();}
  }};window.onYouTubeIframeAPIReady?.();`;
  for (const context of contexts) await context.route('https://www.youtube.com/iframe_api', route => { providerLoads++; return route.fulfill({ contentType: 'application/javascript', body: mockAPI }); });
  const post = async (user, data) => {
    const response = await contexts[0].request.post(`${base}/api/rooms/choice`, { headers: { 'x-demo-viewer': String(user) }, data });
    assert.equal(response.status(), 200, JSON.stringify(await response.json())); return response.json();
  };
  let programme = await post(1, { action: 'create', movieIds: [1, 2, 3] });
  const programmeId = programme.id;
  const write = (user, action, extra = {}) => post(user, { action, roomId: programmeId, version: programme.version, round: programme.round, ...extra });
  programme = await write(2, 'join'); programme = await write(1, 'start');
  for (const user of [1, 2]) for (const movieId of [1, 2, 3]) programme = await write(user, 'vote', { movieId, accept: true, ...(user === 2 && movieId === 1 ? { allowRewatch: true } : {}) });
  const programmeURL = `${base}/room/${programmeId}?shared=1`;
  await host.goto(programmeURL); await guest.goto(programmeURL);
  await host.getByText('Составить программу вечера', { exact: true }).click();
  await host.getByRole('button', { name: 'Выше: Письма к морю', exact: true }).click();
  await host.getByRole('button', { name: 'Утвердить программу (3)', exact: true }).click();
  const cinema = page => page.getByRole('region', { name: 'Общий просмотр', exact: true });
  await cinema(host).getByRole('heading', { name: 'Программа вечера', exact: true }).waitFor();
  await guest.getByRole('button', { name: 'Обновить', exact: true }).click();
  await cinema(guest).getByRole('heading', { name: 'Программа вечера', exact: true }).waitFor();
  assert.deepEqual(await cinema(host).locator('ol li>span').allTextContents(), ['Ночной маршрут · сейчас', 'Письма к морю ', 'Тихая орбита ']);
  assert.equal(await cinema(guest).getByRole('button', { name: 'Играть для всех', exact: true }).count(), 0);
  await cinema(host).getByRole('button', { name: 'Ниже в очереди: Письма к морю', exact: true }).click();
  await host.waitForFunction(() => document.querySelector('.shared-cinema-session ol li:nth-child(2)')?.textContent.includes('Тихая орбита'));
  await cinema(host).getByLabel('Ссылка YouTube для текущего тайтла').fill('https://youtu.be/abcdefghijk');
  await cinema(host).getByRole('button', { name: 'Подключить источник для всех', exact: true }).click();
  await cinema(host).getByRole('button', { name: 'Подключить мой плеер', exact: true }).waitFor();
  await guest.getByRole('button', { name: 'Обновить', exact: true }).click();
  await cinema(guest).getByRole('button', { name: 'Подключить мой плеер', exact: true }).waitFor();
  assert.equal(providerLoads, 0, 'Publishing a source never contacts provider without viewer consent');
  for (const page of [host, guest]) {
    await cinema(page).getByRole('button', { name: 'Подключить мой плеер', exact: true }).click();
    await cinema(page).getByText('Плеер подключён к общему времени.', { exact: false }).waitFor();
  }
  assert.equal(providerLoads, 2);
  await cinema(host).getByLabel('Общая позиция, секунд').fill('120');
  await cinema(host).getByRole('button', { name: 'Перемотать для всех', exact: true }).click();
  await cinema(host).getByRole('button', { name: 'Играть для всех', exact: true }).click();
  await guest.waitForFunction(() => window.__cinemaPlayers?.at(-1)?.state === 1 && window.__cinemaPlayers.at(-1).getCurrentTime() >= 120, { timeout: 8000 });
  // Local drift and local controls do not write back or create a command echo loop.
  await guest.evaluate(() => { const player = window.__cinemaPlayers.at(-1); player.seekTo(0); player.pauseVideo(); });
  await guest.waitForFunction(() => window.__cinemaPlayers.at(-1).state === 1 && window.__cinemaPlayers.at(-1).getCurrentTime() >= 120);
  await cinema(host).getByRole('button', { name: 'Пауза для всех', exact: true }).click();
  await guest.waitForFunction(() => window.__cinemaPlayers.at(-1).state === 2, { timeout: 8000 });
  await guest.reload(); await cinema(guest).getByRole('button', { name: 'Подключить мой плеер', exact: true }).waitFor();
  assert.equal(await cinema(guest).locator('iframe').count(), 0, 'Reload restores programme/anchor but not external-player consent');
  await cinema(guest).getByRole('button', { name: 'Подключить мой плеер', exact: true }).click();
  await guest.waitForFunction(() => window.__cinemaPlayers?.at(-1)?.getCurrentTime() >= 120);
  await guest.evaluate(() => window.__cinemaPlayers.at(-1).options.events.onAutoplayBlocked());
  await cinema(guest).getByText('Браузер запретил запуск.', { exact: false }).waitFor();
  await cinema(guest).getByRole('button', { name: 'Продолжить в моём плеере', exact: true }).click();
  await guest.evaluate(() => window.__cinemaPlayers.at(-1).options.events.onError({ data: 150 }));
  await cinema(guest).getByRole('alert').filter({ hasText: 'ошибка 150' }).waitFor();
  await cinema(guest).getByRole('button', { name: 'Отключить мой плеер', exact: true }).click();
  await cinema(guest).getByRole('button', { name: 'Подключить мой плеер', exact: true }).click();
  await cinema(guest).getByText('Плеер подключён к общему времени.', { exact: false }).waitFor();
  await guest.route('**/api/rooms/choice?roomId=*', route => route.abort());
  await guest.getByRole('button', { name: 'Обновить', exact: true }).click();
  await cinema(guest).getByText('Связь с комнатой потеряна.', { exact: false }).waitFor();
  assert(await guest.evaluate(() => window.__cinemaPlayers.at(-1).destroyed), 'Network failure destroys local player rather than continuing a stale session');
  await guest.unroute('**/api/rooms/choice?roomId=*');
  await guest.getByRole('button', { name: 'Обновить', exact: true }).click();
  await cinema(guest).getByRole('button', { name: 'Подключить мой плеер', exact: true }).waitFor();
  for (const width of [320, 390, 768, 1280]) {
    await host.setViewportSize({ width, height: 900 });
    assert(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}: programme and playback fit`);
  }
  host.once('dialog', dialog => dialog.accept());
  await cinema(host).getByRole('button', { name: 'Следующий тайтл', exact: true }).click();
  await cinema(host).getByRole('heading', { name: 'Сейчас: Тихая орбита', exact: true }).waitFor();
  assert.equal(await cinema(host).locator('iframe').count(), 0);
  await host.getByRole('button', { name: 'Обновить', exact: true }).click();
  await cinema(host).getByText('Общее состояние: пауза · позиция снимка 0 с.', { exact: false }).waitFor();
  host.once('dialog', dialog => dialog.accept());
  await host.getByLabel('Передать роль ведущего').selectOption('2');
  await guest.getByRole('button', { name: 'Обновить', exact: true }).click();
  await cinema(guest).getByRole('button', { name: 'Играть для всех', exact: true }).waitFor();
  guest.once('dialog', dialog => dialog.accept());
  await guest.getByRole('button', { name: 'Новая подготовка · сбросить ответы', exact: true }).click();
  await guest.getByRole('heading', { name: '01 / Подготовка', exact: true }).waitFor();
  assert.equal(await cinema(guest).count(), 0);
  // Missing schema and network failures are errors, never fabricated empty successful rounds.
  await host.route('**/api/rooms/choice?roomId=*', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Нужно применить миграцию shared-choice' }) }));
  await host.reload(); await host.getByRole('alert').filter({ hasText: 'Нужно применить миграцию' }).waitFor();
  assert.equal(await host.locator('.shared-choice-ballots article').count(), 0);
  assert.deepEqual(errors, []);
  await Promise.all(contexts.map(context => context.close()));
  console.log('PASS shared choice: server programme/unanimous queue, host playback/seek/pause, two mock-API adapters, drift/reload/consent/network/next/reset; two sessions, shared rule editing/blockers/frozen state/nomination guards, explicit private watchlist preview/nomination and stale-editor guards, private watched markers/explicit rewatch consent/withdrawal/reload, persisted private ballots, frozen roster, no-overlap refusal, exact unanimous winner, reload, transfer, stale ballots, close, responsive bounds and schema error. Real SQL service; fixture identity, not production auth.');
} finally { await browser?.close(); server.kill(); }
