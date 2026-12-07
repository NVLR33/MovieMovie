// Isolated real React component/CSS. Provider documents are mocked, not live
// playback verification. No database, accounts or production requests.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { build } from 'esbuild';
const deps = createRequire(process.env.UI_TEST_DEPS
  ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium } = deps('playwright-core');
const executable = deps('@sparticuz/chromium').default;
const { outputFiles } = await build({
  stdin: {
    contents: `import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { TrailerSurface } from './src/components/movie/trailer-preview';
function Fixture() {
  const [url, setUrl] = useState('https://youtu.be/dQw4w9WgXcQ');
  window.setTrailer = setUrl;
  return <TrailerSurface trailerUrl={url} className="fixture-cover">
    <span className="fixture-poster">Poster remains here</span>
  </TrailerSurface>;
}
createRoot(document.getElementById('root')).render(<Fixture />);`,
    resolveDir: process.cwd(), loader: 'tsx',
  },
  bundle: true, write: false, platform: 'browser', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const css = await readFile('src/styles/material-cards.css', 'utf8');
const server = createServer((req, res) => {
  if (req.url === '/bundle.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    return res.end(outputFiles[0].text);
  }
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(`<!doctype html><style>${css}
.fixture-cover{position:relative;display:block;width:150px;height:220px;margin:40px;background:#456}
.fixture-poster{display:block;height:100%;color:white}
</style><div id="root"></div><script src="/bundle.js"></script>`);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ executablePath: await executable.executablePath(),
    args: executable.args.filter(arg => !['--single-process', '--disable-web-security'].includes(arg)), headless: true });
  const page = await browser.newPage({ viewport: { width: 900, height: 700 }, reducedMotion: 'no-preference' });
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  let mode = 'blocked';
  await page.route('**/*', async route => {
    if (route.request().url().startsWith(base)) return route.continue();
    requests.push(route.request().url());
    if (!route.request().url().startsWith('https://rutube.ru/play/embed/')) return route.abort();
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><p>Provider play button</p><script>
window.commands=[]; let muted=false;
const params=new URL(location.href).searchParams;
const sized=innerWidth>=320 && innerHeight>=180;
const native=params.get('autoplay')==='true' && params.get('autostartmute')==='true';
if ('${mode}'==='native' && native && sized) {
  setTimeout(()=>parent.postMessage(JSON.stringify({type:'player:currentTime',data:{time:0}}),'${base}'),100);
  setTimeout(()=>parent.postMessage(JSON.stringify({type:'player:currentTime',data:{time:1}}),'${base}'),250);
}
addEventListener('message', event => {
  let data; try {data=JSON.parse(event.data)} catch {return}
  if(data.type==='fixture:state') {parent.postMessage(JSON.stringify({type:'player:changeState',data:{state:data.state}}),'${base}');return}
  commands.push(data.type);
  if(data.type==='player:mute') muted=true;
  if(data.type==='player:play' && muted && '${mode}'==='playing')
    parent.postMessage(JSON.stringify({type:'player:changeState',data:{state:'playing'}}),'${base}');
});
parent.postMessage(JSON.stringify({type:'player:ready'}),'${base}');
</script>` });
  });
  await page.goto(base);
  const cover = page.locator('.fixture-cover');
  await cover.waitFor();
  await cover.hover();
  await page.waitForTimeout(850);
  assert.equal(await page.locator('iframe').count(), 0);
  assert.equal(requests.length, 0, 'YouTube must not be requested even on hover');
  const change = async url => {
    await page.mouse.move(0, 0);
    await page.evaluate(url => window.setTrailer(url), url);
    await page.waitForTimeout(50);
  };
  const rutube = 'https://rutube.ru/video/abcdef/';
  await change(rutube);
  assert.equal(requests.length, 0, 'Rutube stays lazy');
  await cover.hover();
  await page.locator('.trailer-preview iframe').waitFor({ state: 'attached' });
  assert.equal(await page.locator('.trailer-preview').evaluate(el => getComputedStyle(el).opacity), '0');
  assert.equal(await page.locator('.trailer-preview small').count(), 0, 'No false playing label');
  await page.locator('.trailer-preview').waitFor({ state: 'detached', timeout: 15000 });
  assert(await page.locator('.fixture-poster').isVisible());

  mode = 'native';
  await change(rutube);
  await cover.hover();
  await page.locator('.trailer-preview[data-playing="true"]').waitFor();
  const bounds = await page.locator('iframe').boundingBox();
  assert(bounds.width >= 320 && bounds.height >= 180, 'Supported viewport despite 150px cover');
  assert.equal(await cover.evaluate(el => el.getBoundingClientRect().width), 150, 'Cover size is unchanged');

  mode = 'playing';
  await change(rutube);
  await cover.hover();
  await page.locator('.trailer-preview[data-playing="true"]').waitFor();
  assert.equal(await page.locator('.trailer-preview').evaluate(el => getComputedStyle(el).opacity), '1');
  const frame = page.frames().find(frame => frame.url().startsWith('https://rutube.ru/'));
  const commands = await frame.evaluate(() => window.commands);
  assert.equal(commands[0], 'player:mute');
  assert.equal(commands[1], 'player:play');
  await page.locator('iframe').evaluate(el => el.contentWindow.postMessage(JSON.stringify({type:'fixture:state',state:'paused'}),'https://rutube.ru'));
  await page.locator('.trailer-preview').waitFor({ state: 'detached' });
  assert(await page.locator('.fixture-poster').isVisible());

  await change(rutube);
  await cover.hover();
  await page.locator('.trailer-preview[data-playing="true"]').waitFor();
  await page.evaluate(() => window.setTrailer('https://youtu.be/dQw4w9WgXcQ'));
  await page.locator('.trailer-preview').waitFor({ state: 'detached' });
  await page.waitForTimeout(800);
  assert.equal(await page.locator('iframe').count(), 0, 'Changing source cannot reuse an active session');

  await change(rutube);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const before = requests.length;
  await cover.hover();
  await page.waitForTimeout(850);
  assert.equal(requests.length, before, 'Reduced motion disables preview requests');
  assert.equal(await page.locator('iframe').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS trailer preview: no YouTube hover requests; lazy Rutube; muted API handshake; poster retained during blocked startup; timeout; confirmed playback; pause fallback; source changes; reduced motion; native muted autoplay; narrow-cover minimum player viewport; currentTime progress without changeState. Mocked providers, no live availability claim.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
