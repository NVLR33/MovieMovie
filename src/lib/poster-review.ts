export interface PosterReviewCandidate {
  id: number;
  title: string;
  year: number | null;
  category: string;
  currentPoster?: string;
  candidatePoster: string;
  provenance: string;
}

function publicImageUrl(value: unknown): string {
  if (typeof value !== "string") throw new Error("Expected image URL");
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.hostname.includes(":") ||
    !url.hostname.includes(".") ||
    /^[\d.]+$/.test(url.hostname) ||
    /(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(url.hostname) ||
    /[\u0000-\u0020\u007f]/.test(value)
  )
    throw new Error("Expected public HTTPS image URL");
  return url.href;
}

/** Only projects display fields. Input approval flags are deliberately ignored. */
export function parsePosterReviewCandidates(
  input: unknown,
): PosterReviewCandidate[] {
  if (!Array.isArray(input) || input.length > 500)
    throw new Error("Expected candidate array");
  const ids = new Set<number>();
  return input.map((item) => {
    if (!item || typeof item !== "object") throw new Error("Invalid candidate");
    const row = item as Record<string, unknown>;
    if (
      !Number.isSafeInteger(row.id) ||
      (row.id as number) < 1 ||
      ids.has(row.id as number)
    )
      throw new Error("Invalid or duplicate ID");
    ids.add(row.id as number);
    if (
      typeof row.title !== "string" ||
      !row.title.trim() ||
      typeof row.category !== "string" ||
      typeof row.provenance !== "string"
    )
      throw new Error("Invalid metadata");
    if (
      row.year !== null &&
      (!Number.isInteger(row.year) ||
        (row.year as number) < 1800 ||
        (row.year as number) > 2200)
    )
      throw new Error("Invalid year");
    return {
      id: row.id as number,
      title: row.title,
      year: row.year as number | null,
      category: row.category,
      provenance: row.provenance,
      candidatePoster: publicImageUrl(row.candidatePoster),
      ...(row.currentPoster
        ? { currentPoster: publicImageUrl(row.currentPoster) }
        : {}),
    };
  });
}

export function posterReviewHtml(input: unknown): string {
  const rows = parsePosterReviewCandidates(input);
  const data = JSON.stringify(rows)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Сверка обложек MovieMovie</title>
<style>
*{box-sizing:border-box}h1,h2,h3{overflow-wrap:anywhere}select{max-width:100%}body{margin:0;background:#10121a;color:#eee;font:16px/1.5 system-ui,sans-serif}header,main{max-width:1120px;margin:auto;padding:24px}header{position:relative}h1{line-height:1.2}p{max-width:85ch;color:#c5cad7}button,select,a{font:inherit}button,select{padding:10px 14px;border:1px solid #66718a;border-radius:8px;background:#252c40;color:white}button{cursor:pointer}button:disabled{opacity:.5;cursor:default}button:focus-visible,select:focus-visible,a:focus-visible{outline:3px solid #b9a1ff;outline-offset:3px}a{color:#c9b6ff;overflow-wrap:anywhere}article{background:#191e2b;border:1px solid #394056;border-radius:16px;padding:20px;margin-bottom:24px}.images{display:flex;flex-wrap:wrap;gap:20px}.image{flex:1 1 200px;min-width:0;max-width:460px}.frame{height:360px;background:#0d1017;display:flex;align-items:center;justify-content:center;margin:12px 0}.frame img{max-height:100%;max-width:100%;object-fit:contain}.status{font-size:14px;overflow-wrap:anywhere;min-height:3em}.controls{display:flex;flex-wrap:wrap;gap:12px;align-items:center}.badge{color:#e8c28b}.note{font-size:14px;color:#b6bfd2}footer{padding:20px 0}label{display:block;margin:10px 0}#progress{font-weight:700}noscript{display:block;padding:24px} @media(max-width:500px){header,main{padding:16px}.frame{height:300px}}
</style></head><body><header><h1>Сверка обложек</h1>
<p>Кандидаты не проверены и не одобрены. Страница не подключается к базе и ничего в ней не меняет. Изображения запрашиваются у внешних источников <strong>только после нажатия «Загрузить»</strong>. Источник увидит сетевой запрос вашего браузера. Не загружайте страницу на публичный хостинг, если адреса непубличные.</p>
<p>У 9 записей есть текущая миниатюра для сравнения. У остальных текущий прокси-адрес здесь не сохранён: сравните с карточкой на сайте. Успешная загрузка не подтверждает правильный фильм, год или сезон. Ошибка в браузере также не доказывает постоянную поломку.</p>
<p>Решения хранятся только до закрытия страницы. Перед закрытием скачайте JSON. Кнопка одобрения доступна после загрузки кандидата и ручного подтверждения сверки.</p>
<div class="controls"><button id="export" type="button">Скачать решения JSON</button><span id="progress" role="status"></span></div>
</header><noscript>Для сверки включите JavaScript. Без него внешние изображения не загружаются.</noscript><main id="cards"></main>
<script id="data" type="application/json">${data}</script>
<script>
'use strict';
const rows=JSON.parse(document.getElementById('data').textContent);
const states=new Map(rows.map(row=>[row.id,{decision:'pending',identityConfirmed:false,images:{}}]));
function element(tag,text,parent){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(parent)parent.append(node);return node;}
function progress(){const values=[...states.values()];document.getElementById('progress').textContent=values.filter(s=>s.decision!=='pending').length+' / '+rows.length+' решений';}
for(const row of rows){
 const state=states.get(row.id);const card=element('article',undefined,document.getElementById('cards'));
 element('h2','#'+row.id+' · '+row.title+' · '+(row.year||'год не указан'),card);
 element('p',row.category,card).className='badge';
 element('p',row.currentPoster?'Кандидат: предполагаемый вариант того же изображения /600x900. Не проверен.':'Кандидат: адрес, извлечённый из исходной прокси-ссылки. Не проверен.',card).className='note';
 const images=element('div',undefined,card);images.className='images';
 const identityLabel=element('label');const identity=element('input',undefined,identityLabel);identity.type='checkbox';identityLabel.append(document.createTextNode(' Вручную сверены произведение, год/сезон, качество и отсутствие товарной рамки'));
 const decisionLabel=element('label');decisionLabel.append(document.createTextNode('Решение: '));const select=element('select',undefined,decisionLabel);
 for(const [value,text] of [['pending','Не решено'],['approve','Подходит для подготовки замены'],['reject','Не подходит'],['review','Нужна дополнительная проверка']]){const option=element('option',text,select);option.value=value;}
 const approve=select.options[1];approve.disabled=true;
 function sync(){state.identityConfirmed=identity.checked;approve.disabled=!(identity.checked&&state.images.candidate?.loaded===true);if(approve.disabled&&select.value==='approve')select.value='pending';state.decision=select.value;progress();}
 for(const [key,title,url] of [['current','Текущая миниатюра',row.currentPoster],['candidate','Кандидат',row.candidatePoster]]){
  if(!url)continue;
  const box=element('section',undefined,images);box.className='image';element('h3',title,box);
  const link=element('a','Открыть источник отдельно',box);link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  const frame=element('div','Изображение ещё не запрашивалось',box);frame.className='frame';
  const status=element('p','Не проверено',box);status.className='status';status.setAttribute('role','status');
  const load=element('button','Загрузить',box);load.type='button';
  load.addEventListener('click',()=>{
   load.disabled=true;state.images[key]={loaded:false};sync();status.textContent='Загрузка…';frame.replaceChildren();
   const img=document.createElement('img');img.alt=title+': '+row.title;img.referrerPolicy='no-referrer';let finished=false;
   const timer=setTimeout(()=>finish(false),20000);
   function finish(ok){if(finished)return;finished=true;clearTimeout(timer);img.onload=null;img.onerror=null;load.disabled=false;load.textContent='Повторить загрузку';
    state.images[key]={loaded:ok,checkedAt:new Date().toISOString(),...(ok?{width:img.naturalWidth,height:img.naturalHeight}:{})};
    status.textContent=ok?('Загружено: '+img.naturalWidth+' × '+img.naturalHeight+' px. Соответствие нужно подтвердить вручную.'):'Не удалось загрузить за 20 секунд или источник вернул ошибку. Причина не установлена.';
    if(!ok){img.removeAttribute('src');frame.replaceChildren(document.createTextNode('Загрузка не подтверждена'));}sync();}
   img.onload=()=>finish(img.naturalWidth>0&&img.naturalHeight>0);img.onerror=()=>finish(false);frame.append(img);img.src=url;
  });
 }
 card.append(identityLabel,decisionLabel);identity.addEventListener('change',sync);select.addEventListener('change',sync);
}
progress();
document.getElementById('export').addEventListener('click',()=>{
 const result={version:1,generatedAt:new Date().toISOString(),databaseWrites:0,autoApply:false,scope:rows.length+' prepared candidates, not the full catalog audit',note:'Browser observations and manual decisions only. Not a server audit or database update authorization.',decisions:rows.map(row=>({...row,...states.get(row.id)}))};
 const blob=new Blob([JSON.stringify(result,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='poster-review-decisions.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
</script></body></html>`;
}
