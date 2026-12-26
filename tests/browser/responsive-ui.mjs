import { continueMoviePreview } from '../integration/movie-preview-controls.mjs';
import { assertMaterialCovers } from '../support/material-cover-contract.mjs';
// Linux Chromium fixture smoke test: real React shell/CSS, mocked network + Next navigation.
// Optional browser dependencies live outside the repo; see docs/live-ui-storage.md.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { build } from 'esbuild';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
process.chdir(root);
const browserRequire = createRequire(process.env.UI_TEST_DEPS ? resolve(process.env.UI_TEST_DEPS, 'package.json') : import.meta.url);
const { chromium: pw } = browserRequire('playwright-core');
const chromium = browserRequire('@sparticuz/chromium').default;
const artifacts = fs.mkdtempSync(join(tmpdir(), 'moviemovie-ui-'));
console.log('Browser screenshots:', artifacts);
(async()=>{
const result=await build({stdin:{contents:`
import React from'react';import{createRoot}from'react-dom/client';import App,{blank}from'./src/components/app/movie-go-app';import{useJsonResource}from'./src/hooks/use-json-resource';
const now=new Date().toISOString();const films=[1,2,3].map((id)=>({id,title:'Фильм '+id,description:'Описание истории для проверки',category:'Фильм',genre:id===2?'Триллер':'Драма',mood:id===3?'night':null,emotionVotes:id===1?{moved:1}:id===3?{inspired:1}:{},studio:'',year:2000+id,duration:90,episodes:null,poster:'https://fixture.test/poster.png',backdrop:'https://fixture.test/poster.png',favoriteCount:id===3?0:id*10,rating:8,ratingCount:2,ratingDist:{8:2},views:10,createdAt:now,ageRating:'12+',cast:''}));
let data={...blank,films,achievementProgress:{watch:1},comments:[{id:1,movieId:1,parentId:null,body:'Секретный поворот сюжета',spoiler:true,likes:2,createdAt:now,author:{id:2,username:'Зритель',role:'visitor',avatar:null}}],user:{id:1,username:'Киноман',role:'visitor',xp:500,bio:'Кино — это больше, чем история.',createdAt:now},watches:[],ratings:[],bookmarks:[],favoriteIds:[],favorites:[],weeklyPulse:{since:'2026-11-15T00:00:00Z',until:'2026-11-22T00:00:00Z',entries:[{movieId:1,viewers:3},{movieId:2,viewers:2},{movieId:3,viewers:1}]},weeklyLeaders:[{id:1,username:'Киноман',avatar:null,level:2,watches:5}],dailyGame:{id:'daily',date:'2026-11-22',movieId:1,title:'Фильм 1',options:['2001','2002','2003','2004'],correct:'2001'}};
if(new URLSearchParams(location.search).has('guest'))data.user=null;
if(new URLSearchParams(location.search).has('memory')){data.watches=[{id:1,movieId:999999,watchedAt:'2026-11-01T00:00:00Z'},{id:2,movieId:1,watchedAt:'2026-11-01T00:00:00Z'}];data.ratings=[{id:1,movieId:1,value:7.5}];}
let details=null;
window.__fetches=[];window.__posts=[];window.__pending=[];window.__sources=[];window.__analyticsGoals=[];window.addEventListener('moviemovie:analytics-goal',event=>window.__analyticsGoals.push(event.detail));
class Source{
 constructor(url){this.url=url;this.readyState=0;this.listeners={};window.__sources.push(this);setTimeout(()=>{if(this.readyState===2)return;this.readyState=1;this.onopen?.();},10)}
 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn)}close(){this.readyState=2}emit(k,data){for(const fn of this.listeners[k]||[])fn({data:JSON.stringify(data)})}
}window.EventSource=Source;
window.fetch=async(url,init)=>{
 window.__fetches.push(String(url));
 if(String(url).startsWith('/api/impressions'))return{ok:true,json:async()=>({mine:details,emotions:[],averages:details||{},detailedCount:details?1:0,emotionCount:0,emotionVotes:{}})};
 if(String(url).startsWith('/api/pulse'))return{ok:true,json:async()=>({films:structuredClone(data.films),weeklyLeaders:structuredClone(data.weeklyLeaders),weeklyPulse:structuredClone(data.weeklyPulse)})};
 if(String(url).startsWith('/api/data'))return{ok:true,json:async()=>structuredClone(data)};
 if(String(url).startsWith('/api/action')){
 const b=JSON.parse(init.body);window.__posts.push(b);const ok=await new Promise(resolve=>window.__pending.push(resolve));
 if(ok){if(b.action==='react')data.comments.find(c=>c.id===b.commentId).likes++;if(b.action==='comment')data.comments.push({id:2,movieId:b.movieId,parentId:b.parentId,body:b.text,spoiler:b.spoiler,likes:0,createdAt:now,author:{id:1,username:'Киноман',role:'visitor',avatar:null}});if(b.action==='bookmark')data.bookmarks=b.saved?[{movieId:b.movieId}]:[];if(b.action==='rate'){details=b.criteria;data.ratings=[{id:1,movieId:b.movieId,value:Math.round(Object.values(details).reduce((a,b)=>a+b,0)/5*10)/10}];}if(b.action==='favorite'){data.favoriteIds=[b.movieId];data.favorites=[{movieId:b.movieId}];}}
 return{ok,status:ok?200:500,json:async()=>ok?{ok:true}:{error:'Тестовая ошибка сервера'}};
 }
 if(String(url).startsWith('/api/site-premiere'))return{ok:false,json:async()=>({error:'Тест: премьера не подключена'})};
 if(String(url).startsWith('/api/birthdays'))return{ok:false,json:async()=>({error:'Тест: календарь не подключён'})};
 if(String(url).startsWith('/api/chat'))return{ok:true,json:async()=>({messages:[],conversations:[]})};
 if(String(url).startsWith('/api/pet'))return{ok:false,json:async()=>({error:'Тест: питомец не подключён'})};
 return{ok:true,json:async()=>({})};
};
function ChatFixture(){const[d]=useJsonResource('/api/chat?with=2');return <div>Messages: {d?.messages?.length??'loading'}</div>}
createRoot(document.getElementById('root')).render(location.pathname==='/chat-test'?<ChatFixture/>:<App initialFilms={films}/>);
`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',loader:{'.png':'dataurl','.css':'empty'},define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_TELEGRAM_BOT_NAME':'""'},plugins:[{name:'fixture',setup(b){
b.onResolve({filter:/^next\/(navigation|image|link)$/},a=>({path:a.path,namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path.endsWith('link')?`import React from'react';export default({href,prefetch,children,...props})=>React.createElement('a',{...props,href},children);`:a.path.endsWith('navigation')?`import{useSyncExternalStore}from'react';const router={push:url=>{history.pushState(null,'',url);window.dispatchEvent(new Event('fixture:navigate'))},replace:url=>{history.replaceState(null,'',url);window.dispatchEvent(new Event('fixture:navigate'))},refresh:()=>{}};export const useRouter=()=>router;export const usePathname=()=>useSyncExternalStore(fn=>{window.addEventListener('fixture:navigate',fn);return()=>window.removeEventListener('fixture:navigate',fn)},()=>location.pathname);const search=new URLSearchParams(location.search);export const useSearchParams=()=>search;`:`import React from'react';export default({src,priority,fill,unoptimized,...props})=>React.createElement('img',{...props,src:typeof src==='string'?src:src.src});`,loader:'jsx',resolveDir:process.cwd()}));
b.onLoad({filter:/movie-go-app\.tsx$/},a=>({contents:fs.readFileSync(a.path,'utf8')+'\nexport{blank};',loader:'tsx',resolveDir:dirname(a.path)}));
}}]});
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args.filter(arg=>arg!=='--single-process'),headless:true});try{
const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('BROWSER FIXTURE ERROR:',e.stack)});
const css=fs.readFileSync('src/app/globals.css','utf8').replace('@import "tailwindcss";','')+'\n'+fs.readFileSync('src/components/admin/admin-workspace.css','utf8')+'\n'+fs.readFileSync('src/components/shell/mobile-experience.css','utf8')+'\n'+fs.readFileSync('src/components/shell/ambient-canvas.css','utf8')+'\n'+fs.readFileSync('src/components/shell/cinema-hud.css','utf8')+'\n'+fs.readFileSync('src/components/profile/cinema-passport.css','utf8')+'\n'+fs.readFileSync('src/components/profile/memory-orbit.css','utf8')+'\n'+fs.readFileSync('src/components/profile/collection-showcase.css','utf8')+'\n'+fs.readFileSync('src/components/community/weekly-cinema-pulse.css','utf8')+'\n'+fs.readFileSync('src/components/shell/site-settings.css','utf8')+'\n'+fs.readFileSync('src/components/movie/series-navigation.css','utf8')+'\n'+fs.readFileSync('src/components/catalog/catalog-discovery.css','utf8')+'\n'+fs.readFileSync('src/styles/material-cards.css','utf8')+'\n'+fs.readFileSync('src/styles/responsive-repairs.css','utf8')+'\n'+fs.readFileSync('src/components/catalog/cinema-roulette.css','utf8')+'\n'+fs.readFileSync('src/components/movie/material-cover.css','utf8')+'\n'+fs.readFileSync('src/components/movie/material-player.css','utf8')+'\n'+fs.readFileSync('src/components/movie/material-detail.css','utf8')+'\n'+fs.readFileSync('src/components/world/location-showtimes.css','utf8')+'\n'+fs.readFileSync('src/components/community/community-section.css','utf8')+'\n'+fs.readFileSync('src/components/shell/header-account.css','utf8')+'\n'+fs.readFileSync('src/components/shell/shell-navigation.css','utf8')+'\n'+fs.readFileSync('src/styles/visual-system.css','utf8')+'\n'+fs.readFileSync('src/styles/cinema-experience.css','utf8')+'\n'+fs.readFileSync('src/styles/cinema-pages.css','utf8')+'\n'+fs.readFileSync('src/components/profile/personal-cinema.css','utf8')+'\n'+fs.readFileSync('src/components/community/community-cinema.css','utf8')+'\n'+fs.readFileSync('src/components/community/cinema-conversations.css','utf8')+'\n'+fs.readFileSync('src/components/community/cinema-together.css','utf8')+'\n'+fs.readFileSync('src/components/catalog/catalog-explorer.css','utf8')+'\n'+fs.readFileSync('src/styles/cinema-finishing.css','utf8')+'\n'+fs.readFileSync('src/components/movie/movie-impressions.css','utf8')+'\n'+fs.readFileSync('src/components/admin/issue-reports.css','utf8')+'\n'+fs.readFileSync('src/components/movie/title-header-facts.css','utf8')+'\n'+fs.readFileSync('src/components/movie/movie-comments.css','utf8')+'\n'+fs.readFileSync('src/components/shell/cinema-cursor.css','utf8');
await page.route('https://fixture.test/**',r=>r.request().url().endsWith('.png')?r.fulfill({contentType:'image/png',body:fs.readFileSync('public/brand/moviemovie-logo.png')}):r.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style><div id="root"></div>'}));
const open=async path=>{await page.goto('https://fixture.test'+path);await page.addScriptTag({content:result.outputFiles[0].text});await page.waitForTimeout(500)};
const widths=[320,360,390,600,760,1024,1280,1920];
async function noOverflow(label){await page.waitForTimeout(350);const bad=await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.right>innerWidth+1&&r.width>0&&getComputedStyle(el).position!=='fixed'}).slice(0,12).map(el=>({c:el.className,w:el.getBoundingClientRect().width,r:el.getBoundingClientRect().right})));if(bad.length)console.log(label,bad);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' horizontal overflow at '+(await page.evaluate(()=>innerWidth)))}
await open('/');for(const width of widths){await page.setViewportSize({width,height:1000});await noOverflow('home');}
await page.setViewportSize({width:1280,height:1000});const sizes=await page.locator('.community-card').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().height));assert(sizes[1]<600,JSON.stringify(sizes));assert(Math.max(...sizes)-Math.min(...sizes)<2,JSON.stringify(sizes));
assert.equal(await page.locator('.material-top').count(),0,'Full rankings live only on their own tab');
const homeFive=page.getByRole('region',{name:'Топ-5 сообщества',exact:true});assert.equal(await homeFive.locator('.home-five-card').count(),3);await homeFive.getByRole('button',{name:'По любимому',exact:true}).click();assert.equal(await homeFive.locator('.home-five-card').count(),2);assert.equal(await homeFive.locator('.home-five-caption strong').first().innerText(),'Фильм 2');assert.equal(await homeFive.locator('.home-five-full').getAttribute('href'),'/top?metric=favorites&limit=10');
assert.equal(await page.locator('.time-capsule-banner').count(), 0, 'empty history has no capsule');
await open('/?memory=1');
const capsuleBanner = page.locator('.time-capsule-banner');
const capsule = page.getByRole('dialog', { name: 'Капсула времени', exact: true });
assert.equal(await capsule.count(), 0, 'capsule starts closed');
await capsuleBanner.click();
await capsule.waitFor();
assert.equal(await capsule.locator('h3').innerText(), 'Фильм 1', 'missing catalogue entries are excluded from random memories');
assert.match(await capsule.locator('.capsule-rating').innerText(), /7.5\/10/);
assert.match(await capsule.locator('.capsule-date').innerText(), /2026/);
await capsule.getByRole('button', { name: 'Другое воспоминание', exact: true }).click();
assert.equal(await capsule.locator('h3').innerText(), 'Фильм 1');
for (const width of [320, 390, 1280]) { await page.setViewportSize({ width, height: 1000 }); await noOverflow('time capsule'); }
await capsule.getByRole('heading', { name: 'Капсула времени', exact: true }).click();
assert.equal(await capsule.count(), 1, 'clicks inside the memory do not dismiss it');
await page.locator('.capsule-overlay').click({ position: { x: 2, y: 2 } });
assert.equal(await capsule.count(), 0, 'backdrop dismisses the memory');
await capsuleBanner.click();
await capsule.getByRole('button', { name: 'Закрыть', exact: true }).click();
assert.equal(await capsule.count(), 0);
await capsuleBanner.click();
assert.equal(await page.evaluate(() => window.__posts.length), 0, 'memory controls never mutate watch history or ratings');
await capsule.getByRole('button', { name: 'Открыть фильм', exact: true }).click();
await page.locator('dialog.movie-quick-view').waitFor();
assert.equal(await capsule.count(), 0, 'memory closes before the shared quick view opens');
await continueMoviePreview(page, '/movie/1');
assert.equal(await capsule.count(), 0);
await page.evaluate(() => { history.pushState(null, '', '/'); window.dispatchEvent(new Event('fixture:navigate')); });
await capsuleBanner.waitFor();
assert.equal(await capsule.count(), 0, 'leaving home resets its local capsule');
await open('/?guest=1&memory=1');
assert.equal(await page.locator('.time-capsule-banner').count(), 0, 'guest never sees personal memories');
await open('/top');assert.equal(await page.locator('.ranking-library-row').count(),9);assert.equal(await page.locator('.ranking-library-row').first().locator('.ranking-list-progress').innerText(),'0 из 3\n0%');for(const width of widths){await page.setViewportSize({width,height:1000});await noOverflow('ranking library')}
await open('/top?metric=favorites&limit=50&category='+encodeURIComponent('Фильм'));assert.equal(await page.getByRole('button',{name:'По любимому',exact:true}).getAttribute('aria-pressed'),'true');assert.equal(await page.getByRole('button',{name:'ТОП-50',exact:true}).getAttribute('aria-pressed'),'true');assert.equal(await page.locator('.material-rank-item').count(),2);assert.equal(await page.locator('.material-score-primary').first().innerText(),'20');for(const width of widths){await page.setViewportSize({width,height:1000});await noOverflow('top favorites')}
await open('/');
await page.locator('.community-section').screenshot({path:join(artifacts, 'home-compact.png')});
await page.locator('.daily-game-option').first().click();assert.equal(await page.locator('.daily-game-option:not(:disabled)').count(),0);
await open('/catalog');
assert.equal(await page.locator('#catalog-precise-filters').isVisible(), false);
const moods = page.getByRole('group', { name: 'Настроение зрителей', exact: true });
await moods.getByRole('button', { name: 'Растрогал', exact: true }).click();
assert.equal(await page.locator('.film-grid .film-card').count(), 1);
assert.equal(await page.locator('.film-grid h3').innerText(), 'Фильм 1');
await moods.getByRole('button', { name: 'Вдохновил', exact: true }).click();
assert.equal(await page.locator('.film-grid .film-card').count(), 1);
assert.equal(await page.locator('.film-grid h3').innerText(), 'Фильм 3');
await page.getByRole('button', { name: 'Все фильтры', exact: true }).click();
await page.getByRole('combobox', { name: 'Год', exact: true }).selectOption('2001');
assert.equal(await page.locator('.empty-state').count(), 1);
await page.getByRole('button', { name: 'Сбросить фильтры', exact: true }).click();
assert.equal(await page.locator('.film-grid .film-card').count(), 3);
for (const width of widths) { await page.setViewportSize({ width, height: 1000 }); await noOverflow('catalog moods'); }

await open('/achievements');const reveal=page.getByRole('button',{name:'Открыть награду: Первый кадр · Бронза',exact:true});await reveal.click();assert.equal(await page.evaluate(()=>window.__posts.length),0);assert.equal(await page.evaluate(()=>localStorage.getItem('mg_achievement_reveal:1:watch:1')),'1');await open('/achievements');assert.equal(await page.getByRole('button',{name:'Первый кадр · Бронза: оформление открыто',exact:true}).count(),1);
await open('/collab');assert.equal(await page.locator('.collection-shelf').count(),2);for(const width of widths){await page.setViewportSize({width,height:1000});await noOverflow('collection showcases')}await page.getByRole('textbox',{name:'Поиск подборок',exact:true}).fill('Драма');assert.equal(await page.locator('.collection-shelf').count(),1);await open('/collab?view=personal');await page.getByRole('textbox',{name:'Название совместной подборки',exact:true}).waitFor();for(const width of [320,390,1280]){await page.setViewportSize({width,height:1000});await noOverflow('collaborative collections')}
await open('/profile');assert.equal(await page.locator('.cinema-pet-studio').count(),0);assert.equal(await page.locator('.cinema-studio').count(),0);assert.equal(await page.locator('.profile-tiles').count(),1);
for(const width of widths){await page.setViewportSize({width,height:1000});await noOverflow('profile')}
await page.setViewportSize({width:390,height:1000});await page.screenshot({animations:'disabled',path:join(artifacts, 'profile-mobile.png'),fullPage:true});
const animeStats = page.getByRole('group', { name: 'Категория статистики', exact: true }).getByRole('button', { name: 'Аниме', exact: true });
await animeStats.click();
assert.equal(await animeStats.getAttribute('aria-pressed'), 'true');
await page.getByRole('button',{name:'Кинопитомец и попкорн',exact:true}).click();await page.locator('.cinema-pet-studio').waitFor();assert.equal(await page.locator('.cinema-pet-studio').count(),1);assert.equal(await page.locator('.profile-tiles').count(),0);
await page.getByRole('button',{name:'Кинодневник',exact:true}).click();assert.equal(await page.locator('.cinema-pet-studio').count(),0);assert.equal(await page.locator('.profile-tiles').count(),1);
assert.equal(await animeStats.getAttribute('aria-pressed'), 'true', 'statistics selection survives section unmount/remount');
await page.getByRole('button', { name: 'Титулы', exact: true }).click();
assert.equal(await page.locator('.profile-tiles').count(), 0);
await page.getByRole('button', { name: 'Кинодневник', exact: true }).click();
assert.equal(await animeStats.getAttribute('aria-pressed'), 'true');
await page.evaluate(() => { history.pushState(null, '', '/catalog'); window.dispatchEvent(new Event('fixture:navigate')); });
await page.locator('.catalog-workspace').waitFor();
await page.evaluate(() => { history.pushState(null, '', '/profile'); window.dispatchEvent(new Event('fixture:navigate')); });
await page.locator('.profile-tiles').waitFor();
assert.equal(await page.getByRole('group', { name: 'Категория статистики', exact: true }).getByRole('button', { name: 'Общая', exact: true }).getAttribute('aria-pressed'), 'true', 'leaving profile resets local statistics selection');
await open('/movie/1');assert.equal(await page.locator('.cinema-atmosphere').count(),1);assert.equal(await page.locator('.cinema-atmosphere').getAttribute('aria-hidden'),'true');
for(const width of widths){await page.setViewportSize({width,height:1000});await noOverflow('movie')}
const reviews=page.getByRole('button',{name:'Открыть комментарии',exact:true});await reviews.click();await page.getByRole('dialog',{name:'Комментарии',exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');assert.equal(await page.getByText('Секретный поворот сюжета',{exact:true}).count(),0);await page.locator('.comment-spoiler-cover').click();assert.equal(await page.getByText('Секретный поворот сюжета',{exact:true}).count(),1);await page.getByRole('textbox',{name:'Текст отзыва',exact:true}).fill('Мой черновик');for(let i=0;i<12;i++){await page.keyboard.press('Tab');assert(await page.evaluate(()=>document.querySelector('dialog').contains(document.activeElement)))}await page.keyboard.press('Escape');assert.equal(await page.locator('dialog').count(),0);assert.equal(await page.evaluate(()=>document.activeElement?.textContent?.includes('комментарии')),true);await reviews.click();assert.equal(await page.getByRole('textbox',{name:'Текст отзыва',exact:true}).inputValue(),'Мой черновик');
for(const width of [320,390,1280]){await page.setViewportSize({width,height:1000});await noOverflow('review drawer');assert(await page.locator('.review-drawer').evaluate(el=>el.scrollWidth<=el.clientWidth))}
await page.locator('.comment-buttons').first().getByRole('button',{name:'Нравится · 2',exact:true}).click();await page.waitForTimeout(50);assert.equal(await page.evaluate(()=>window.__posts.at(-1).action),'react');await page.evaluate(()=>window.__pending.shift()(true));await page.waitForTimeout(150);assert.equal(await page.locator('.comment-buttons').first().getByRole('button',{name:'Нравится · 3',exact:true}).count(),1);
await page.getByRole('button',{name:'Ответить',exact:true}).click();
const spoilerToggle = page.getByLabel('Содержит спойлер — скрыть текст до нажатия', { exact: true });
await spoilerToggle.check();
const commentPostsBefore = await page.evaluate(() => window.__posts.filter(post => post.action === 'comment').length);
const publish = page.getByRole('button', { name: 'Опубликовать', exact: true });
await publish.click();
assert.equal(await page.locator('.comment-compose-fields button[type=submit]').isDisabled(), true);
await page.locator('.comment-compose-fields').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
await page.waitForFunction(expected => window.__posts.filter(post => post.action === 'comment').length === expected, commentPostsBefore + 1);
assert.equal(await page.evaluate(() => window.__posts.at(-1).parentId), 1);
assert.equal(await page.evaluate(() => window.__posts.at(-1).spoiler), true);
assert.equal(await page.evaluate(() => window.__posts.filter(post => post.action === 'comment').length), commentPostsBefore + 1, 'one submit while in flight');
await page.evaluate(() => window.__pending.shift()(false));
await page.waitForFunction(() => document.body.textContent.includes('Тестовая ошибка сервера'));
await page.keyboard.press('Escape'); await reviews.click();
assert.equal(await page.getByRole('textbox', { name: 'Текст отзыва', exact: true }).inputValue(), 'Мой черновик');
assert(await spoilerToggle.isChecked());
await page.locator('.comment-reply-context').filter({ hasText: 'Ответ зрителю: Зритель' }).waitFor();
await publish.click();
await page.waitForFunction(expected => window.__posts.filter(post => post.action === 'comment').length === expected, commentPostsBefore + 2);
await page.evaluate(() => window.__pending.shift()(true));
await page.locator('.comment-reply').waitFor();
assert.equal(await page.getByRole('textbox',{name:'Текст отзыва',exact:true}).inputValue(),'');
assert.equal(await spoilerToggle.isChecked(), false);
await page.evaluate(()=>{window.__posts=[]});
await page.setViewportSize({width:1280,height:1000});await page.screenshot({animations:'disabled',path:join(artifacts,'reviews-drawer.png')});await page.mouse.click(10,500);assert.equal(await page.locator('dialog').count(),0);await page.evaluate(()=>window.scrollTo(0,1500));await page.locator('.movie-context-bar').waitFor();for(const width of [320,390,1280]){await page.setViewportSize({width,height:1000});await noOverflow('context header')}assert.equal(await page.locator('.movie-context-bar').getByRole('button',{name:'Буду смотреть',exact:true}).count(),1);await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(500);assert.equal(await page.locator('.movie-context-bar').count(),0);
const watchGoals=await page.evaluate(()=>window.__analyticsGoals.filter(goal=>goal==='watchlist_add').length);
await page.getByRole('button',{name:'В желаемое',exact:true}).click();await page.waitForTimeout(100);assert.equal(await page.getByRole('button',{name:'В желаемом',exact:true}).count(),1);assert.equal(await page.evaluate(()=>window.__posts.length),1);
// Navigate before the server responds: the card already appears in Watch later.
await page.evaluate(()=>{history.pushState(null,'','/watchlist');window.dispatchEvent(new Event('fixture:navigate'))});await page.waitForTimeout(100);assert.equal(await page.locator('.film-card').count(),1);
await page.evaluate(()=>window.__pending.shift()(false));await page.waitForTimeout(200);assert.equal(await page.locator('.film-card').count(),0);assert((await page.locator('body').innerText()).includes('Тестовая ошибка'));assert.equal(await page.evaluate(()=>window.__analyticsGoals.filter(goal=>goal==='watchlist_add').length),watchGoals);
await open('/movie/1');await page.getByRole('button',{name:'В желаемое',exact:true}).click();await page.waitForTimeout(100);await page.evaluate(()=>window.__pending.shift()(true));await page.waitForTimeout(200);assert.equal(await page.getByRole('button',{name:'В желаемом',exact:true}).count(),1);
assert.equal(await page.evaluate(()=>window.__analyticsGoals.filter(goal=>goal==='watchlist_add').length),watchGoals+1);
const ratingGoals=await page.evaluate(()=>window.__analyticsGoals.filter(goal=>goal==='rating_save').length);
await page.locator('.impression-edit-button').click();
const ratingSave=page.getByRole('button',{name:'Сохранить оценку',exact:true});
const setCriteria=async value=>{for(const select of await page.locator('.impression-criteria select').all())await select.selectOption(String(value))};
await setCriteria(8);await ratingSave.click();await page.waitForTimeout(100);await page.evaluate(()=>window.__pending.shift()(false));await page.waitForTimeout(150);assert.equal(await page.locator('.impression-criteria select').first().inputValue(),'8');assert((await page.locator('.impression-dialog').innerText()).includes('Сохранение оценки не подтверждено'));assert.equal(await page.evaluate(()=>window.__analyticsGoals.filter(goal=>goal==='rating_save').length),ratingGoals);
await setCriteria(9);await ratingSave.click();await page.waitForTimeout(100);assert.deepEqual(await page.evaluate(()=>window.__posts.at(-1).criteria),{story:9,visuals:9,sound:9,acting:9,atmosphere:9});await page.evaluate(()=>window.__pending.shift()(true));await page.waitForTimeout(200);assert((await page.locator('.movie-impressions').innerText()).includes('Оценка сохранена'));assert.equal(await page.locator('.impression-personal strong').innerText(),'9.0 / 10');assert.equal(await page.evaluate(()=>window.__analyticsGoals.filter(goal=>goal==='rating_save').length),ratingGoals+1);assert(await page.evaluate(()=>window.__analyticsGoals.every(goal=>typeof goal==='string')));
// SSE events coalesce; only one shell connection is active.
await page.waitForTimeout(300);const count=await page.evaluate(()=>window.__fetches.filter(s=>s==='/api/data').length);await page.evaluate(()=>{const source=window.__sources.findLast(s=>s.readyState===1);for(let i=0;i<4;i++)source.emit('sync',{channels:['pulse','social']})});await page.waitForTimeout(1200);assert.equal(await page.evaluate(()=>window.__fetches.filter(s=>s==='/api/data').length),count+1);assert.equal(await page.evaluate(()=>window.__sources.filter(s=>s.readyState===1).length),1);
const fullReads=await page.evaluate(()=>window.__fetches.filter(s=>s==='/api/data').length);const pulseReads=await page.evaluate(()=>window.__fetches.filter(s=>s==='/api/pulse').length);await page.evaluate(()=>window.__sources.findLast(s=>s.readyState===1).emit('sync',{channels:['pulse']}));await page.waitForTimeout(1200);assert.equal(await page.evaluate(()=>window.__fetches.filter(s=>s==='/api/data').length),fullReads);assert.equal(await page.evaluate(()=>window.__fetches.filter(s=>s==='/api/pulse').length),pulseReads+1);
assert.equal(await page.locator('.fancy-stars,.rating-celebration').count(),0);
await page.emulateMedia({reducedMotion:'no-preference'});await open('/catalog');await page.screenshot({animations:'disabled',path:join(artifacts,'catalog-moods.png'),fullPage:true});await page.setViewportSize({width:1280,height:1000});
const poster=page.locator('.film-card .material-cover').first();
// Position instantly before hovering: native smooth focus/scroll can otherwise
// move the card away from the pointer while its halo is being measured.
await poster.evaluate(el => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
await poster.hover();
await assertMaterialCovers(page, '.film-grid');
assert.equal(await page.locator('.tilt-poster,.poster-gloss').count(),0);
assert.equal(await poster.evaluate(el=>el.style.getPropertyValue('--tilt-x')),'');
assert(await poster.evaluate(el=>[el,el.querySelector('img')].every(node=>new DOMMatrix(getComputedStyle(node).transform).isIdentity)));
// Geometry/visibility checks can let a scroll-triggered spotlight return transition
// run. Re-enter the exact card, then assert its halo as a bounded visual condition.
await page.mouse.move(0,0);
await poster.hover();
await page.waitForFunction(cover => getComputedStyle(cover.closest('.film-card')).boxShadow.includes('24px'), await poster.elementHandle());
await page.emulateMedia({reducedMotion:'reduce'});assert(await poster.evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration)<=0.001));
await page.mouse.move(0,0);await poster.dispatchEvent('pointermove',{pointerType:'touch',clientX:20,clientY:20});assert.equal(await poster.evaluate(el=>el.style.getPropertyValue('--tilt-x')),'');

await open('/movie/1?guest=1');await page.getByRole('button',{name:'Открыть комментарии',exact:true}).click();await page.getByRole('textbox',{name:'Текст отзыва',exact:true}).fill('Отзыв гостя');await page.getByRole('button',{name:'Опубликовать',exact:true}).click();assert.equal(await page.locator('.review-drawer').count(),0);assert.equal(await page.locator('.auth-modal').count(),1);
await open('/chat-test');const chats=await page.evaluate(()=>window.__fetches.length);await page.waitForTimeout(4400);assert.equal(await page.evaluate(()=>window.__fetches.length),chats);await page.evaluate(()=>window.dispatchEvent(new CustomEvent('moviemovie:live',{detail:{channels:['chat']}})));await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.__fetches.length),chats+1);
assert.deepEqual(errors,[]);console.log('Passed responsive actual-app UI: compact quiz/community, time capsule history/rating/close/navigation/guest isolation, profile category mounting and statistics state persistence/reset, atmosphere, optimistic instant Watch later across navigation + rollback/success, coalesced single SSE and chat invalidation; mood filters + drawer focus/spoilers/replies/reactions/auth, failed comment draft/reply/spoiler persistence and duplicate-submit guard; contextual header; achievement reveal persistence; unified covers/criteria save failure draft + success/reduced-motion; 8 widths 320–1920.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
