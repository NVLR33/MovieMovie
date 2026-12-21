import { waitForAppReady } from '../support/browser-audit-support.mjs';
import { assertMaterialCovers } from '../support/material-cover-contract.mjs';
// Browser smoke against a real production Next server, not the React/network fixture.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');process.chdir(root);
const deps=createRequire(process.env.UI_TEST_DEPS?resolve(process.env.UI_TEST_DEPS,'package.json'):import.meta.url);
const {chromium:pw}=deps('playwright-core'),chromium=deps('@sparticuz/chromium').default;
const base=process.env.AUDIT_BASE_URL||'http://127.0.0.1:3000';
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
assert(process.env.AUDIT_DATABASE_URL&&new URL(process.env.AUDIT_DATABASE_URL).searchParams.get('host')==='/tmp/mm-audit-pg');
const db=new Client({connectionString:process.env.AUDIT_DATABASE_URL});await db.connect();
assert.equal((await db.query("SELECT value FROM mm_audit_fixture WHERE key='isolated'")).rows[0]?.value,'yes');
const gameFixtureIds=[];
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args.filter(arg=>arg!=='--single-process'),headless:true});
try{
 const context=await browser.newContext({viewport:{width:1280,height:1000},reducedMotion:'reduce'});
 const api=context.request;
 const signup=await api.post(base+'/api/auth',{data:{action:'register',email:`browser-${Date.now()}@example.test`,username:`Browser${Date.now()}`,password:'audit-browser-password'}});assert.equal(signup.status(),200);
 const me=(await signup.json()).user;
 for(const body of [{action:'watch',movieId:1},{action:'bookmark',movieId:2,saved:true},{action:'favorite',movieId:2}])assert.equal((await api.post(base+'/api/action',{data:body})).status(),200);
 const snapshot=await(await api.get(base+'/api/data')).json();assert.equal(snapshot.user.id,me.id);
 const page=await context.newPage();const errors=[];const failures=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error'&&/hydration|Minified React error|TypeError|ReferenceError/i.test(message.text()))errors.push(message.text())});
 page.on('response',response=>{if(response.url().startsWith(base)&&response.status()>=500)failures.push(`${response.status()} ${response.url()}`)});
 const open=async path=>{const response=await page.goto(base+path);assert.equal(response.status(),200,path);await waitForAppReady(page);if(await page.locator('[data-material-cover]').count())await assertMaterialCovers(page)};
 const pages=['/','/welcome','/discover','/catalog','/world','/top','/profile','/watchlist','/favorites','/leaderboard','/achievements','/challenges','/games','/friends','/wrapped','/collab','/watchroom','/chat','/admin','/about-admin','/movie/1','/movie/2',`/user/${me.id}`,`/compare/${me.id}`,'/room/ABC123?movie=2'];
 for(const path of pages){await open(path);assert((await page.locator('main').innerText()).trim().length>0,'Empty route '+path);
  if(path==='/') {
   // Prove the new ownership rule still rejects both double borders and a missing selection frame.
   const reelCover=page.locator('.poster-reel [data-reel-slot="0"] [data-material-cover]').first();
   await reelCover.evaluate(el=>el.style.border='2px solid currentColor');
   await assert.rejects(()=>assertMaterialCovers(page),/wrong border ownership/);
   await reelCover.evaluate(el=>el.style.removeProperty('border'));
   const target=page.locator('.poster-reel-target').first();
   await target.evaluate(el=>el.style.borderWidth='0px');
   await assert.rejects(()=>assertMaterialCovers(page),/selection frame/);
   await target.evaluate(el=>el.style.removeProperty('border-width'));
   await assertMaterialCovers(page);
  }
 }
 assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
 const cards=async()=>page.locator('.film-grid > .film-card h3').allTextContents();
 const find=predicate=>snapshot.films.filter(predicate).map(f=>f.title).sort();
 const check=async expected=>assert.deepEqual((await cards()).sort(),expected.slice().sort());
 const cases=[
  ['Жанр','Драма',find(f=>f.genre.split(',').map(s=>s.trim()).includes('Драма'))],
  ['Студия','Studio B',find(f=>(f.studio||'').split(',').map(s=>s.trim()).includes('Studio B'))],
  ['Год','before1960',find(f=>f.year<1960)],
  ['Год','2020',find(f=>f.year===2020)],
  ['Минимальный рейтинг','8',find(f=>f.rating>=8)],
  ['Минимальный рейтинг','9',find(f=>f.rating>=9)],
  ['Статус просмотра','watched',find(f=>f.id===1)],
  ['Статус просмотра','unwatched',find(f=>f.id!==1)],
 ];
 for(const[label,value,expected]of cases){await open('/catalog');await page.getByRole('button',{name:'Все фильтры',exact:true}).click();await page.getByRole('combobox',{name:label,exact:true}).selectOption(value);await check(expected)}
 for(const sort of ['popular','rating','new','old']){
  const current=await(await api.get(base+'/api/data')).json();
  await open('/catalog');await page.getByRole('button',{name:'Все фильтры',exact:true}).click();await page.getByRole('combobox',{name:'Сортировка',exact:true}).selectOption(sort);
  const expected=[...current.films].sort((a,b)=>(sort==='rating'?b.rating-a.rating:sort==='new'?b.year-a.year:sort==='old'?a.year-b.year:(b.views||0)-(a.views||0))||a.id-b.id).map(f=>f.title);assert.deepEqual(await cards(),expected);
 }
 await open('/catalog?studio=Studio%20B&year=2020');assert(await page.locator('#catalog-precise-filters').isVisible());await check(find(f=>f.year===2020&&(f.studio||'').includes('Studio B')));
 await open('/catalog');for(const mood of ['Порадовал','Растрогал','Встревожил','Удивил','Вдохновил','Успокоил','Напугал','Оставил равнодушным']){const button=page.getByRole('button',{name:mood,exact:true});await button.click();assert.equal(await button.getAttribute('aria-pressed'),'true')}
 for(const metric of ['rating','views','favorites']){await open(`/top?metric=${metric}&limit=100`);assert.equal(await page.locator('.material-metrics button[aria-pressed=true]').count(),1)}
 await open('/top');for(const label of ['Все','Фильм','Сериал','Мультфильм','Мультсериал','Аниме-сериал','Аниме-фильм']){const button=page.locator('.material-categories').getByRole('button',{name:label,exact:true});await button.click();await page.locator('.material-categories').getByRole('button',{name:label,exact:true,pressed:true}).waitFor();assert.equal(await button.getAttribute('aria-pressed'),'true')}
 await open('/leaderboard');assert.equal(await page.locator('.leader-controls,.leader-filters').count(),0);assert.equal(await page.locator('.leaderboard-rank-list .rank-row').count(),Math.min(100,snapshot.leaderboard.length));assert.deepEqual(await page.locator('.leaderboard-rank-list .rank-row').evaluateAll(rows=>rows.map(row=>Number(row.dataset.rank))),Array.from({length:Math.min(100,snapshot.leaderboard.length)},(_,i)=>i+1))
 await open('/world');
 // Address the current atlas controls, not another/transitioning map section.
 const atlas=page.getByRole('region',{name:'Исследовать киноатлас',exact:true});
 const country=atlas.getByRole('combobox',{name:'Выбранная страна',exact:true});
 await country.waitFor();
 assert.equal(await country.count(),1,'one country picker in the active atlas');
 await country.selectOption('RU');assert.equal(await page.locator('.world-film').count(),1);
 await atlas.getByRole('button',{name:'Мои открытия',exact:true}).click();assert.equal(await page.locator('.world-film').count(),1);
 await atlas.getByRole('button',{name:'Карта каталога',exact:true}).click();
 await country.selectOption('');await atlas.getByLabel('Ещё не смотрел',{exact:true}).check();assert.equal(await page.locator('.world-film').count(),snapshot.films.length-1);
 await open('/movie/1');await page.getByRole('button',{name:/(?:Открыть|Написать) комментарий|Открыть комментарии/}).click();await page.getByRole('dialog').waitFor();await page.keyboard.press('Escape');assert.equal(await page.locator('dialog').count(),0);
 // Only this final game needs four distinct source titles; keep earlier catalog/map fixtures unchanged.
 for(let i=0;i<2;i++)gameFixtureIds.push((await db.query("insert into mg_movies(title,description,category,genre,year,duration,poster)values($1,$2,'Фильм','Драма',2005,100,'/brand/moviemovie-logo.png')returning id",['Route practice '+i+' '+Date.now(),'A unique route story '+i])).rows[0].id);
 await open('/games');const modes=page.locator('.game-card');assert.equal(await modes.count(),16);await modes.first().click();for(let round=0;round<5;round++){await page.locator('.game-options button').first().click();await page.locator('.game-next button').click();if(await page.locator('.game-result').count())break}await page.locator('.game-result').waitFor();
 assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
 console.log(`Passed real-browser navigation across ${pages.length} pages; all catalog control types/sorts/moods, deep links, top metrics/categories, one top-100 leaderboard with continuous ranks and no filter controls, map filters, review drawer and a five-round game; no runtime/hydration errors or local HTTP 5xx.`);
}finally{await browser.close();if(gameFixtureIds.length)await db.query('delete from mg_movies where id=any($1::int[])',[gameFixtureIds]);await db.end()}
