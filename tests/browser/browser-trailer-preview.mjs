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
import MaterialCover from './src/components/movie/material-cover';
import { TrailerDialog } from './src/components/movie/trailer-preview';
import { useTrailerAutoplayPreference, setTrailerAutoplay } from './src/lib/trailer-autoplay-preference';
function Fixture() {
  const [url, setUrl] = useState('https://youtu.be/dQw4w9WgXcQ');
  const [manual, setManual] = useState(false);
  window.setTrailer = setUrl; window.setAutoplay = setTrailerAutoplay;
  const [autoplay, setAutoplay] = useTrailerAutoplayPreference();
  return <><button role="switch" aria-label="Autoplay trailers" aria-checked={autoplay} onClick={()=>setAutoplay(!autoplay)}>Autoplay</button><MaterialCover film={{trailerUrl:url}} className="fixture-cover">
    <span className="fixture-poster">Poster remains here</span>
  </MaterialCover><button onClick={()=>setManual(true)}>Manual trailer</button>{manual && <TrailerDialog url={url} title="Fixture" close={()=>setManual(false)} />}</>;
}
createRoot(document.getElementById('root')).render(<Fixture />);`,
    resolveDir: process.cwd(), loader: 'tsx',
  },
  bundle: true, write: false, platform: 'browser', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const css = await readFile('src/styles/material-cards.css', 'utf8') + await readFile('src/components/movie/material-cover.css', 'utf8');
// Generated FFmpeg testsrc2: 96x144/10fps/4s, H.264 baseline, yuv420p, faststart + AAC test tone (always muted).
// Real encoded frames, not a play() stub or synthetic playing event. No external network.
const motionMP4 = await readFile('tests/browser/fixtures/hover-motion.mp4');
const server = createServer((req, res) => {
  if (req.url === '/bundle.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    return res.end(outputFiles[0].text);
  }
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(`<!doctype html><style>${css}
.fixture-cover{box-sizing:border-box;position:relative;display:block;width:150px;height:220px;margin:40px;background:#456}
.fixture-poster{display:block;height:100%;color:white}
</style><div id="root"></div><script src="/bundle.js"></script>`);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ executablePath: await executable.executablePath(),
    args: executable.args.filter(arg => !['--single-process', '--disable-web-security'].includes(arg)), headless: true });
  const context = await browser.newContext({ viewport: { width: 900, height: 700 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const errors = [], requests = [], kinoReferrers = [];
  page.on('pageerror', error => errors.push(error.message));
  let mode = 'blocked';
  await page.route('**/*', async route => {
    if (route.request().url().startsWith(base)) return route.continue();
    requests.push(route.request().url());
    if (new URL(route.request().url()).hostname === 'www.kino-teatr.ru') {
      const referer = route.request().headers().referer ?? '';
      kinoReferrers.push(referer);
      // Simulated anti-hotlink behavior; actual host availability is NOT mocked as proof.
      return referer ? route.fulfill({status:403,body:'External referrer refused'}) : route.fulfill({contentType:'video/mp4',body:motionMP4});
    }
    if (route.request().url() === 'https://media.example.test/hover-motion.mp4') return route.fulfill({ contentType: 'video/mp4', body: motionMP4 });
    if (route.request().url().startsWith('https://www.youtube-nocookie.com/')) return route.fulfill({ contentType: 'text/html', body: `<!doctype html><script>
      window.commands=[];let muted=false;
      addEventListener('message',event=>{let data;try{data=JSON.parse(event.data)}catch{return}
        if(data.event==='listening') parent.postMessage(JSON.stringify({event:'onReady'}),'${base}');
        if(data.event==='command'){commands.push(data.func);if(data.func==='mute')muted=true;
          if(data.func==='playVideo'&&muted)parent.postMessage(JSON.stringify({event:'onStateChange',info:1}),'${base}');}
      });</script>` });
    if (route.request().url() === 'https://vk.com/js/api/videoplayer.js') return route.fulfill({ contentType:'application/javascript',body:`window.vkCommands=[];window.VK={VideoPlayer(frame){const handlers={};let disposed=false;return {
      on(name,fn){handlers[name]=fn},off(name){delete handlers[name]},getState(){return 'unstarted'},mute(){vkCommands.push('mute')},
      play(){vkCommands.push('play');if(!disposed)handlers.started?.()},pause(){vkCommands.push('pause')},destroy(){disposed=true;vkCommands.push('destroy')}
    }}};` });
    if (route.request().url().startsWith('https://vk.com/video_ext.php')) return route.fulfill({ contentType:'text/html',body:'<!doctype html><p>VK fixture</p>' });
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
  assert.equal(requests.length, 0, 'No provider loads before deliberate hover');
  await cover.hover();
  await page.locator('.trailer-preview[data-playing="true"]').waitFor();
  const youtubeURL = new URL(await page.locator('iframe').getAttribute('src'));
  assert.equal(youtubeURL.searchParams.get('enablejsapi'), '1');
  assert.equal(youtubeURL.searchParams.get('origin'), base);
  const yt = page.frames().find(frame=>frame.url().startsWith('https://www.youtube-nocookie.com/'));
  const ytCommands = await yt.evaluate(()=>window.commands);
  assert(ytCommands.indexOf('mute') < ytCommands.indexOf('playVideo'), 'YouTube mutes before play');
  await page.evaluate(()=>window.setAutoplay(false));
  await page.locator('.trailer-preview').waitFor({state:'detached'});
  await page.mouse.move(0,0);const disabledRequests=requests.length;
  await cover.hover();await page.waitForTimeout(800);
  assert.equal(requests.length,disabledRequests,'Disabled preference prevents all provider requests');
  await page.reload();await cover.waitFor();
  assert.equal(await page.getByRole('switch',{name:'Autoplay trailers'}).getAttribute('aria-checked'),'false','Off survives reload');
  await page.evaluate(()=>window.setAutoplay(true));
  const change = async url => {
    await page.mouse.move(0, 0);
    await page.evaluate(url => window.setTrailer(url), url);
    await page.waitForTimeout(50);
  };
  const rutube = 'https://rutube.ru/video/abcdef/';
  await change(rutube);
  const beforeRutube = requests.length;
  await page.waitForTimeout(100);
  assert.equal(requests.length, beforeRutube, 'Rutube stays lazy');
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
  await page.waitForFunction(()=>document.querySelector('.trailer-preview') && getComputedStyle(document.querySelector('.trailer-preview')).opacity==='1');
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

  await change('https://vkvideo.ru/video-10_15');
  await cover.hover(); await page.locator('.trailer-preview[data-playing="true"]').waitFor();
  assert.equal(new URL(await page.locator('iframe').getAttribute('src')).searchParams.get('js_api'),'1');
  assert.deepEqual(await page.evaluate(()=>window.vkCommands.slice(0,2)),['mute','play']);
  await page.evaluate(()=>window.setAutoplay(false));
  await page.locator('.trailer-preview').waitFor({state:'detached'});
  assert((await page.evaluate(()=>window.vkCommands)).includes('destroy'),'Disabling autoplay releases VK API listeners/player');
  await page.evaluate(()=>window.setAutoplay(true));
  const peer = await page.context().newPage(); await peer.goto(base);
  await peer.evaluate(()=>window.setAutoplay(false));
  await page.waitForFunction(()=>document.querySelector('[role=switch]').getAttribute('aria-checked')==='false');
  await peer.evaluate(()=>window.setAutoplay(true));
  await page.waitForFunction(()=>document.querySelector('[role=switch]').getAttribute('aria-checked')==='true');
  await peer.close(); await page.bringToFront();

  // Actual native decoding/autoplay inside the production MaterialCover, without a click.
  const direct = 'https://media.example.test/hover-motion.mp4';
  await change(direct);
  const beforeMP4 = requests.length;
  assert.equal(await page.locator('video').count(), 0, 'MP4 is not preloaded before hover');
  await cover.hover();
  await page.locator('.trailer-preview[data-playing="true"] video').waitFor();
  const video = page.locator('.trailer-preview video');
  const firstTime = await video.evaluate(video => video.currentTime);
  await page.waitForFunction(start => {
    const video = document.querySelector('.trailer-preview video');
    return video && !video.paused && video.muted && video.currentTime > start + 0.4 && video.getVideoPlaybackQuality().totalVideoFrames > 2;
  }, firstTime);
  await page.waitForFunction(()=>document.querySelector('.trailer-preview') && getComputedStyle(document.querySelector('.trailer-preview')).opacity==='1');
  assert.equal(await video.evaluate(video => video.error), null);
  assert(requests.length > beforeMP4, 'Hover actually requests encoded MP4 bytes');
  await page.mouse.move(0, 0);
  await page.locator('.trailer-preview video').waitFor({ state: 'detached' });
  await cover.hover();
  await page.locator('.trailer-preview[data-playing="true"] video').waitFor();
  await page.locator('.trailer-preview').waitFor({ state: 'detached', timeout: 8000 });
  assert(await page.locator('.fixture-poster').isVisible(), 'Native ended restores the poster');

  // The user's exact source URL, but deterministic bytes/header rule locally.
  const kino = 'https://www.kino-teatr.ru/video/59138/video_59138_4df8.mp4';
  await page.evaluate(src => {
    const v = document.createElement('video'); v.id = 'referrer-baseline'; v.src = src; v.preload = 'auto'; document.body.append(v);
  }, kino);
  await page.waitForFunction(() => document.querySelector('#referrer-baseline')?.error);
  assert(kinoReferrers.some(Boolean), 'Baseline native request actually carries the page referrer');
  await page.evaluate(() => document.querySelector('#referrer-baseline').remove());
  const kinoBefore = kinoReferrers.length;
  await change(kino);
  assert.equal(await cover.locator('iframe').count(), 0, 'Compatibility document is still lazy');
  await cover.hover();
  await cover.locator('.trailer-preview[data-playing="true"]').waitFor();
  await page.waitForFunction(() => {
    const video = document.querySelector('.trailer-direct-frame')?.contentDocument?.querySelector('video');
    return video && !video.paused && video.muted && video.currentTime > .2 && video.getVideoPlaybackQuality().totalVideoFrames > 1;
  });
  assert(kinoReferrers.length > kinoBefore);
  assert(kinoReferrers.slice(kinoBefore).every(value => value === ''), 'Isolated hover MP4 sends no referrer');
  assert.equal(await cover.locator('iframe').getAttribute('sandbox'), 'allow-same-origin', 'Media document cannot execute scripts');
  await page.mouse.move(0,0); await cover.locator('iframe').waitFor({state:'detached'});
  await page.getByRole('button',{name:'Manual trailer',exact:true}).click();
  const dialog = page.locator('.trailer-dialog');
  const manualVideo = dialog.frameLocator('.trailer-direct-frame').locator('video');
  await manualVideo.waitFor();
  await page.evaluate(() => {
    const video = document.querySelector('.trailer-dialog .trailer-direct-frame').contentDocument.querySelector('video');
    video.muted = true; void video.play();
  });
  await page.waitForFunction(() => {
    const video = document.querySelector('.trailer-dialog .trailer-direct-frame')?.contentDocument?.querySelector('video');
    return video && video.currentTime > .2 && !video.paused;
  });
  assert(kinoReferrers.slice(kinoBefore).every(value => value === ''), 'Manual MP4 also sends no referrer');
  await dialog.getByRole('button',{name:'Закрыть трейлер'}).click();
  await dialog.waitFor({state:'detached'});

  await change(rutube);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const before = requests.length;
  await cover.hover();
  await page.waitForTimeout(850);
  assert.equal(requests.length, before, 'Reduced motion disables preview requests');
  assert.equal(await page.locator('iframe').count(), 0);
  const restricted = await context.newPage();
  await restricted.addInitScript(() => { Storage.prototype.getItem = () => { throw new Error('blocked'); }; Storage.prototype.setItem = () => { throw new Error('blocked'); }; });
  await restricted.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  await restricted.goto(base);
  assert.equal(await restricted.getByRole('switch', { name:'Autoplay trailers' }).getAttribute('aria-checked'), 'true');
  await restricted.evaluate(()=>window.setAutoplay(false));
  assert.equal(await restricted.getByRole('switch', { name:'Autoplay trailers' }).getAttribute('aria-checked'), 'false', 'Blocked storage still permits an in-memory off switch');
  await restricted.locator('.fixture-cover').hover(); await restricted.waitForTimeout(800);
  assert.equal(await restricted.locator('iframe,video').count(),0);
  await restricted.close();
  assert.deepEqual(errors, []);
  console.log('PASS trailer preview: real H.264/AAC MP4 decoding/muted hover autoplay/advancing time and decoded frames/leave/re-entry/ended in MaterialCover; YouTube/VK muted API launch and cleanup; default-on persistent/cross-tab autoplay toggle; lazy Rutube; muted API handshake; poster retained during blocked startup; timeout; confirmed playback; pause fallback; source changes; reduced motion; native muted autoplay; narrow-cover minimum player viewport; currentTime progress without changeState. Isolated no-referrer MP4 hover/manual playback and script-denying sandbox; mocked providers/header policy, no live availability claim.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
