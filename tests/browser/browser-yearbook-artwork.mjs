// No database: real canvas, locally bundled fonts, synthetic poster files and PNG pixels.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import sharp from 'sharp';
const deps = createRequire(process.env.UI_TEST_DEPS ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium: pw } = deps('playwright-core'), chromium = deps('@sparticuz/chromium').default;
const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: chromium.args.filter(a => !['--single-process', '--disable-web-security'].includes(a)), headless: true });
const out = '/tmp/mm-yearbook-artwork';
await mkdir(out, { recursive: true });
try {
  const page = await browser.newPage();
  const font = await readFile('node_modules/@fontsource-variable/unbounded/files/unbounded-cyrillic-wght-normal.woff2');
  const latin = await readFile('node_modules/@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2');
  const colors = ['#ef3848', '#149971', '#2285ce', '#cf741e', '#bc339e'];
  const posters = await Promise.all(colors.map(background => sharp({ create: { width: 200, height: 300, channels: 3, background } }).png().toBuffer()));
  const scenery = Object.fromEntries(await Promise.all(['film-orbit','portal'].map(async name => [name,await readFile(`public/yearbook/${name}.webp`)])));
  await page.route('http://yearbook.test/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/yearbook/')) return route.fulfill({contentType:'image/webp',body:scenery[path.split('/').pop().replace('.webp','')]});
    if (path.startsWith('/poster')) return route.fulfill({ contentType: 'image/png', body: posters[Number(path.slice(7))] });
    return route.fulfill({ contentType: 'text/html', body: `<style>@font-face{font-family:"Unbounded Variable";font-weight:200 900;src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2');unicode-range:U+0400-052F}@font-face{font-family:"Unbounded Variable";font-weight:200 900;src:url(data:font/woff2;base64,${latin.toString('base64')}) format('woff2');unicode-range:U+0000-00FF}</style>` });
  });
  await page.goto('http://yearbook.test');
  const bundle = await build({ stdin: { contents: "import * as art from './src/lib/yearbook-artwork'; window.art = art;", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, platform: 'browser', format: 'iife' });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    window.drawn = [];
    CanvasRenderingContext2D.prototype.fillText = function(value, x, y, ...rest) {
      const m = this.measureText(value);
      window.drawn.push({ value, left: x, right: x + m.width, top: y - m.actualBoundingBoxAscent, bottom: y + m.actualBoundingBoxDescent });
      return original.call(this, value, x, y, ...rest);
    };
  });
  let count = 0;
  for (const format of ['story', 'post', 'square']) for (const theme of ['premiere', 'afterglow', 'matinee']) for (const card of ['summary', 'time', 'genre', 'movie', 'achievements']) {
    const result = await page.evaluate(async ({ format, theme, card }) => {
      const data = { year: 2026, username: 'НевероятноДлинноеИмя'.repeat(5), watches: 12345, uniqueMovies: 120, minutes: 74400, hours: 1240, days: 51.7, topGenres: [{name:'Научная фантастика и приключения',count:50},{name:'Драма',count:30},{name:'Комедия',count:20},{name:'Детектив',count:12},{name:'Триллер',count:8}], months: Array(12).fill(1), bestMonth: {name:'Март',count:12}, averageRating: 8.4, ratingsCount:120, bestMovie:{id:1,title:'Невероятные приключения очень длинного названия фильма на краю вселенной '.repeat(3),poster:'/poster0',rating:9.5}, challengesCompleted:12, challengeXP:3600, posters:Array.from({length:5},(_,i)=>({id:i+1,title:`Фильм ${i+1}`,poster:`/poster${i}`})), hasData:true };
      window.drawn = [];
      const missing = [], blob = await window.art.renderYearbookArtwork(data, format, card, theme, true, missing);
      const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
      const drawn = window.drawn;
      window.drawn = [];
      await window.art.renderYearbookArtwork(data, format, card, theme, false, []);
      return {bytes, drawn, privateDrawn: window.drawn, missing, safe:window.art.yearbookSafeArea(format)};
    }, { format, theme, card });
    assert.deepEqual(result.missing, []);
    assert(result.drawn.some(row => row.value.startsWith('@')), `${format}/${card}: name visible`);
    assert(!result.privateDrawn.some(row => row.value.startsWith('@')), `${format}/${card}: name hidden`);
    for (const row of result.drawn) {
      assert(row.left >= result.safe.left - 6 && row.right <= result.safe.right + 1, `${format}/${card} horizontal text overflow: ${row.value}`);
      assert(row.top >= result.safe.top - 1 && row.bottom <= result.safe.bottom + 8, `${format}/${card} unsafe vertical text: ${row.value}`);
    }
    const png = Buffer.from(result.bytes), metadata = await sharp(png).metadata();
    assert.equal(metadata.width, 1080); assert.equal(metadata.height, result.safe.height);
    if (theme === 'premiere' && card === 'summary') {
      const {data: pixels, info} = await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true});
      for (const hex of colors) {
        const rgb = hex.match(/[a-f0-9]{2}/g).map(v=>parseInt(v,16));
        let seen = 0;
        for(let i=0;i<pixels.length;i+=info.channels) if(rgb.every((value,c)=>pixels[i+c]===value)) seen++;
        assert(seen > 10000, `${format}: each of five actual poster colours survives PNG export`);
      }
    }
    await writeFile(`${out}/${format}-${theme}-${card}.png`, png);
    count++;
  }
  // Sparse data and missing images still produce a usable, honest card.
  const sparse = await page.evaluate(async () => {
    const data = {year:2026,username:'User',watches:1,uniqueMovies:1,minutes:0,hours:0,days:0,topGenres:[],months:Array(12).fill(0),bestMonth:null,averageRating:null,ratingsCount:0,bestMovie:null,challengesCompleted:0,challengeXP:0,posters:[{id:0,title:'Без постера',poster:''}],hasData:true};
    const missing = [];
    for (const card of ['summary','movie','genre','achievements']) await window.art.renderYearbookArtwork(data,'story',card,'premiere',false,missing);
    return missing;
  });
  assert.deepEqual(sparse, ['Без постера']);
  // Abstract sets are optional: blocking both must still leave a downloadable PNG.
  await page.route('**/yearbook/**', route => route.abort());
  await page.reload();
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const withoutScenery = await page.evaluate(async () => {
    const data={year:2026,username:'User',watches:1,uniqueMovies:1,minutes:90,hours:1.5,days:.1,topGenres:[],months:Array(12).fill(0),bestMonth:null,averageRating:null,ratingsCount:0,bestMovie:null,challengesCompleted:0,challengeXP:0,posters:[],hasData:true};
    const missing=[];
    const blob=await window.art.renderYearbookArtwork(data,'story','summary','premiere',false,missing);
    return {size:blob.size,missing};
  });
  assert(withoutScenery.size > 0);
  assert.deepEqual(withoutScenery.missing,[],'Missing decoration is not reported as a failed film poster');
  console.log(`PASS ${count} PNG compositions: dimensions, five poster colours, name privacy, long text and story safe areas; sparse data. Outputs: ${out}`);
} finally { await browser.close(); }
