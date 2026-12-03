#!/usr/bin/env node
// Read-only bulk discovery. No SQL UPDATE, remote script evaluation or video downloads.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ORIGIN = 'https://www.kino-teatr.ru';
export function safeUrl(value, base = ORIGIN) {
  const u = new URL(value, base);
  if (u.origin !== ORIGIN || u.username || u.password || /\/robot\//i.test(u.pathname)) throw Error('unsafe_url');
  u.hash = '';
  return u;
}
export function text(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ').replace(/&#(x[\da-f]+|\d+);/gi, (_, n) => {
      const code = n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    }).replace(/&(?:nbsp|quot|amp|laquo|raquo|ndash|mdash|apos);/gi, ' ').replace(/\s+/g, ' ').trim();
}
export function normalize(value) {
  return String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ё/g, 'е')
    .replace(/\bthe\b/g, '').replace(/[^\p{L}\p{N}]/gu, '');
}
export function links(html) {
  return [...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>[\s\S]*?<\/a>/gi)].flatMap(m => {
    try { return [{ url: safeUrl(m[1].replace(/&amp;/g, '&')).href, label: text(m[0]) + ' ' + (m[0].match(/title\s*=\s*["']([^"']*)["']/i)?.[1] || '') }]; }
    catch { return []; }
  });
}
export function identity(html, movie) {
  const h1 = text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
  const plain = text(html);
  const year = Number(h1.match(/\((\d{4})(?:\s*[-–—]\s*\d{4})?\)/)?.[1] || plain.match(/Год\s+(\d{4})/u)?.[1]);
  const original = plain.match(/Оригинальное название\s+(.+?)\s+(?:Год|Страна|Другие названия)(?:\s|$)/u)?.[1] || '';
  const title = h1.replace(/\s*\(\d{4}[^)]*\).*$/, '').trim();
  // Series/season matches are never promoted by a film-level match alone.
  const film = ['Фильм', 'Мультфильм', 'Аниме-фильм'].includes(movie.category);
  return { title, original, year: year || null, matches: film && year === movie.year &&
    (!!normalize(title) && normalize(title) === normalize(movie.title) || !!normalize(original) && normalize(original) === normalize(movie.original_title)) };
}
export function mp4Paths(html, videoId) {
  return [...new Set(html.replaceAll('\\/', '/').match(/\/video\/(?:\d+\/)*video_\d+_[a-zA-Z0-9]+\.mp4/g) || [])]
    .filter(p => p.includes('/video_' + videoId + '_')).slice(0, 2);
}
export function trailerKind(label) {
  if (!/трейлер/iu.test(label) || /отрывок|создател|актеры о|актёры о|фичурет|тв[ -]?ролик|тизер|съ[её]м|фанат|неофициальн/iu.test(label)) return null;
  if (/на (?:английском|французском|японском|корейском|немецком|китайском)|оригинальн/iu.test(label)) return 'original';
  if (/дублирован|русск(?:ий|ая|ая версия|ом языке)|русская озвучка/iu.test(label) && !/субтитр/iu.test(label)) return 'russian_label';
  if (/русск.*субтитр/iu.test(label)) return 'russian_subtitles';
  return 'unknown';
}
export function encodeSearch(value) {
  // The site's public search form uses Windows-1251. No third-party search API.
  const decoder = new TextDecoder('windows-1251');
  const map = new Map(Array.from({ length: 256 }, (_, i) => [decoder.decode(Uint8Array.of(i)), i]));
  return Array.from(value.normalize('NFC')).map(c => {
    // Preserve representable Cyrillic (including й/ё); simplify only unsupported
    // accented letters, e.g. Inséparables -> Inseparables in the search query.
    const chars = map.has(c) ? c : c.normalize('NFKD').replace(/\p{M}/gu, '');
    return Array.from(chars).map(ch => {
      const b = map.get(ch);
      if (b === undefined) throw Error('search_encoding_unsupported');
      return '%' + b.toString(16).padStart(2, '0');
    }).join('');
  }).join('');
}

export function searchForm(movie) {
  try { return 'text=' + encodeSearch(`${movie.original_title || movie.title} ${movie.year}`); }
  catch { return 'text=' + encodeSearch(`${movie.title} ${movie.year}`); }
}

export function requireSourceAccess(report, confirmed) {
  if (/^STOP_(?:captcha|source_403|source_429)$/.test(report.stopped || '') && confirmed !== '1') {
    throw Error('source_access_confirmation_required');
  }
}

export function resumePlan(pending, previousSnapshot = [], report = {}) {
  const terminal = new Set(['candidates_found', 'no_exact_title_year_match', 'ambiguous_identity', 'no_confirmed_mp4', 'season_or_series_needs_mapping']);
  const oldRows = new Map(previousSnapshot.map(x => [x.id, x]));
  const oldResults = new Map((report.results || []).map(x => [x.id, x]));
  const retained = [], toCheck = [];
  for (const movie of pending) {
    const old = oldRows.get(movie.id), result = oldResults.get(movie.id);
    const same = old && ['title', 'original_title', 'year', 'category'].every(k => old[k] === movie[k]);
    if (same && result && terminal.has(result.status)) retained.push(result);
    else toCheck.push(movie);
  }
  return { retained, toCheck };
}

export function createReader({ fetchImpl = fetch, pause = ms => new Promise(r => setTimeout(r, ms)), maxRequests = 1000 } = {}) {
  let count = 0;
  return async function read(value, { form, prefix = false } = {}) {
    let u = safeUrl(value);
    for (let redirects = 0; redirects <= 3; redirects++) {
      if (++count > maxRequests) throw Error('STOP_request_budget');
      await pause(3000);
      const r = await fetchImpl(u, { method: form ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(15000), headers: {
        'User-Agent': 'MovieMovie-Trailer-Review/1.0',
        ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...(prefix ? { Range: 'bytes=0-1023' } : {}),
      }, ...(form ? { body: form } : {}) });
      if ([403, 429].includes(r.status)) { await r.body?.cancel(); throw Error('STOP_source_' + r.status); }
      if ([301, 302, 303, 307, 308].includes(r.status)) {
        const location = r.headers.get('location'); await r.body?.cancel();
        if (!location) throw Error('redirect_without_location');
        if (/\/robot\//i.test(location)) throw Error('STOP_captcha');
        u = safeUrl(location, u.href);
        if ([301, 302, 303].includes(r.status)) form = undefined;
        continue;
      }
      if (![200, 206].includes(r.status)) { await r.body?.cancel(); throw Error('http_' + r.status); }
      const limit = prefix ? 64 : 1048576;
      const reader = r.body?.getReader(); let b = Buffer.alloc(0);
      if (reader) try {
        while (b.length < limit) { const v = await reader.read(); if (v.done) break; b = Buffer.concat([b, Buffer.from(v.value).subarray(0, limit - b.length)]); }
      } finally { await reader.cancel(); }
      const mime = r.headers.get('content-type') || '';
      if (prefix) return { http: r.status, mime, ok: /^video\/mp4(?:;|$)/i.test(mime) && b.length >= 12 && b.toString('ascii', 4, 8) === 'ftyp' };
      if (b.length >= limit) throw Error('page_size_limit');
      if (!/text\/html/i.test(mime)) throw Error('not_html');
      const charset = mime.match(/charset\s*=\s*["']?([\w-]+)/i)?.[1] || b.toString('ascii').match(/charset\s*=\s*["']?([\w-]+)/i)?.[1] || 'windows-1251';
      const html = new TextDecoder(charset).decode(b);
      if (/\/robot\/|captcha|проверку.*робот/iu.test(html)) throw Error('STOP_captcha');
      return { html, url: u.href };
    }
    throw Error('redirect_limit');
  };
}

export async function discover(movie, read) {
  const result = { id: movie.id, title: movie.title, year: movie.year, status: 'no_confirmed_match', candidates: [] };
  if (!['Фильм', 'Мультфильм', 'Аниме-фильм'].includes(movie.category)) return { ...result, status: 'season_or_series_needs_mapping' };
  const search = await read(ORIGIN + '/search/', { form: searchForm(movie) });
  const pages = [...new Set(links(search.html).map(x => x.url).filter(u => /\/kino\/movie\/[^/]+\/\d+\/(?:annot|video)\//.test(u)))].slice(0, 3);
  const matched = [];
  for (const url of pages) {
    const canonical = url.replace(/\/(annot|video)\/$/, '/annot/');
    if (matched.some(x => x.url === canonical)) continue;
    const info = await read(canonical);
    const match = identity(info.html, movie);
    if (match.matches) matched.push({ url: canonical, identity: match });
  }
  if (matched.length !== 1) return { ...result, status: matched.length ? 'ambiguous_identity' : 'no_exact_title_year_match' };
  const match = matched[0]; result.sourceFilm = match;
  const filmId = match.url.match(/\/(\d+)\/annot\//)[1];
  const videos = await read(match.url.replace('/annot/', '/video/'));
  const targets = links(videos.html).filter(x => /\/video\/\d+\/$/.test(x.url) && trailerKind(x.label));
  const unique = [...new Map(targets.map(x => [x.url, x])).values()].sort((a, b) => {
    const rank = { russian_label: 0, unknown: 1, russian_subtitles: 2, original: 3 };
    return rank[trailerKind(a.label)] - rank[trailerKind(b.label)];
  }).slice(0, 3);
  for (const video of unique) {
    const page = await read(video.url);
    const heading = text(page.html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
    // Ignore recommendation blocks and unrelated trailers on film pages.
    if (!normalize(heading).includes(normalize(match.identity.title))) continue;
    if (!links(page.html).some(x => new RegExp('/kino/movie/[^/]+/' + filmId + '/').test(x.url))) continue;
    const videoId = video.url.match(/\/video\/(\d+)\//)[1];
    for (const source of mp4Paths(page.html, videoId)) {
      const url = safeUrl(source).href;
      const check = await read(url, { prefix: true });
      if (check.ok) {
        result.candidates.push({ url, sourcePage: video.url, label: heading, language: trailerKind(heading) || trailerKind(video.label), prefix: check, playbackVerified: false });
        break;
      }
    }
  }
  result.status = result.candidates.length ? 'candidates_found' : 'no_confirmed_mp4';
  return result;
}

async function main() {
  const resumeDir = process.env.MM_TRAILER_RESUME ? path.resolve(process.env.MM_TRAILER_RESUME) : null;
  const priorReport = resumeDir ? JSON.parse(fs.readFileSync(path.join(resumeDir, 'report.json'), 'utf8')) : {};
  const priorSnapshot = resumeDir ? JSON.parse(fs.readFileSync(path.join(resumeDir, 'source-snapshot.json'), 'utf8')) : [];
  // No automatic restart after a challenge. A human must confirm ordinary
  // source access has recovered; this does not solve or bypass a CAPTCHA.
  requireSourceAccess(priorReport, process.env.MM_SOURCE_ACCESS_RESTORED);
  const require = createRequire(path.join(process.cwd(), 'package.json'));
  const { Pool } = require('pg');
  const configFile = process.env.MM_DATABASE_CONFIG || path.resolve('src/lib/database-config.ts');
  const { databasePoolConfig } = await import(pathToFileURL(configFile).href);
  const connectionString = process.env.AUDIT_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) throw Error('missing_database_url');
  const pool = new Pool({ ...databasePoolConfig(connectionString), max: 1 });
  let client, snapshot;
  try {
    client = await pool.connect(); await client.query('BEGIN READ ONLY');
    snapshot = (await client.query('SELECT id,title,original_title,year,category,trailer_url FROM public.mg_movies ORDER BY id')).rows;
    await client.query('ROLLBACK');
  } finally { client?.release(); await pool.end(); }
  const dir = fs.mkdtempSync(path.resolve('reports') + '/kino-trailers-');
  fs.chmodSync(dir, 0o700);
  const save = (name, value) => fs.writeFileSync(path.join(dir, name), JSON.stringify(value, null, 2), { mode: 0o600 });
  save('source-snapshot.json', snapshot);
  const pending = snapshot.filter(x => !String(x.trailer_url || '').trim());
  const { retained, toCheck } = resumePlan(pending, priorSnapshot, priorReport);
  const results = [...retained], read = createReader(); let stopped = null;
  const checkpoint = () => save('report.json', { databaseWrites: 0, total: snapshot.length, pending: pending.length, stopped, resumedFrom: resumeDir, retained: retained.length, results });
  checkpoint();
  console.log('Pending:', pending.length, 'Retained:', retained.length, 'To check:', toCheck.length);
  for (const movie of toCheck) {
    try { results.push(await discover(movie, read)); }
    catch (e) {
      const reason = String(e.message || 'request_failed');
      // Do not echo connection strings or third-party response bodies.
      const status = /^(STOP_\w+|http_\d+|\w{1,60})$/.test(reason) ? reason : 'request_failed';
      results.push({ id: movie.id, title: movie.title, status, candidates: [] });
      if (status.startsWith('STOP_')) stopped = status;
    }
    checkpoint();
    console.log('Checked', results.length, '/', pending.length, 'ID', movie.id, results.at(-1).status);
    if (stopped) break;
  }
  console.log('BULK_CANDIDATES:', JSON.stringify(results.filter(r => r.candidates.length)));
  console.log('SUMMARY:', JSON.stringify({ total: snapshot.length, previouslyFilled: snapshot.length - pending.length, checked: results.length, candidatesFoundFor: results.filter(r => r.candidates.length).length, unprocessed: pending.length - results.length, stopped }));
  console.log('REPORT:', dir); console.log('DATABASE_WRITES: 0');
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  fs.mkdirSync('reports', { recursive: true });
  main().catch(e => {
    console.error(e.message === 'source_access_confirmation_required'
      ? 'Stopped: prior source challenge. Resume only after ordinary source access is restored; see docs. No catalog writes.'
      : 'Bulk discovery failed; no catalog writes. Do not share database credentials.');
    process.exitCode = 1;
  });
}
