import test from 'node:test';
import assert from 'node:assert/strict';
import { safeUrl, identity, mp4Paths, trailerKind, encodeSearch, searchForm, resumePlan, requireSourceAccess, createReader, discover } from '../../scripts/catalog/discover-kino-trailers.mjs';
const movie = { id: 12, title: 'Драйв', original_title: 'Drive', year: 2011, category: 'Фильм' };
const info = '<h1>Драйв (2011)</h1><div>Оригинальное название</div><b>Drive</b><div>Год</div><b>2011</b>';
test('strict source origin and CAPTCHA URL rejection', () => {
  for (const u of ['http://www.kino-teatr.ru/video/1/', 'https://evil.test/', 'https://www.kino-teatr.ru.evil.test/', 'https://x@www.kino-teatr.ru/', 'https://www.kino-teatr.ru:8080/', '/robot/captcha/']) assert.throws(() => safeUrl(u));
  assert.equal(safeUrl('/video/1/').origin, 'https://www.kino-teatr.ru');
});
test('exact normalized title/original and exact year, never season promotion', () => {
  assert.equal(identity(info, movie).matches, true);
  assert.equal(identity(info, { ...movie, title: 'Иное', original_title: 'Drive' }).matches, true);
  assert.equal(identity(info, { ...movie, year: 2012 }).matches, false);
  assert.equal(identity(info, { ...movie, title: 'Drive 2', original_title: 'Drive II' }).matches, false);
  assert.equal(identity(info, { ...movie, category: 'Сериал' }).matches, false);
});
test('only actual matching filenames, capped two paths', () => {
  assert.deepEqual(mp4Paths('/video/9/video_9_ab.mp4 /video/12/video_12_ff.mp4 /video/2/1/12/video_12_ff.mp4', 12), ['/video/12/video_12_ff.mp4', '/video/2/1/12/video_12_ff.mp4']);
});
test('language labels are evidence, not guessed from site language', () => {
  assert.equal(trailerKind('Драйв. Трейлер'), 'unknown');
  assert.equal(trailerKind('Драйв. Дублированный трейлер'), 'russian_label');
  assert.equal(trailerKind('Драйв. Трейлер с русскими субтитрами'), 'russian_subtitles');
  assert.equal(trailerKind('Драйв. Трейлер на английском языке'), 'original');
  assert.equal(trailerKind('Драйв. Создатели о фильме. трейлер'), null);
  assert.equal(trailerKind('Драйв. ТВ-ролик'), null);
});
test('search form CP1251, nonrepresentable text fails closed', () => {
  assert.equal(encodeSearch('Я 2011'), '%df%20%32%30%31%31');
  assert.throws(() => encodeSearch('映画'));
});
function response(body, status = 200, mime = 'text/html; charset=utf-8', location) {
  return new Response(body, { status, headers: { 'content-type': mime, ...(location ? { location } : {}) } });
}
test('reader follows same-origin search redirect, blocks offsite and CAPTCHA', async () => {
  let n = 0;
  const read = createReader({ pause: async () => {}, fetchImpl: async (_u, opts) => {
    n++; assert.equal(opts.redirect, 'manual');
    if (n === 1) { assert.equal(opts.method, 'POST'); return response('', 302, 'text/html', '/search/123/'); }
    assert.equal(opts.method, 'GET'); return response('<h1>Results</h1>');
  } });
  assert.match((await read('https://www.kino-teatr.ru/search/', { form: 'text=x' })).html, /Results/);
  for (const location of ['https://evil.test/', '/robot/captcha/']) {
    let calls = 0;
    const blocked = createReader({ pause: async () => {}, fetchImpl: async () => { calls++; return response('', 302, 'text/html', location); } });
    await assert.rejects(blocked('https://www.kino-teatr.ru/search/')); assert.equal(calls, 1);
  }
});
test('403, 429 and CAPTCHA stop; no retries to bypass protection', async () => {
  for (const status of [403, 429]) {
    const read = createReader({ pause: async () => {}, fetchImpl: async () => response('', status) });
    await assert.rejects(read('https://www.kino-teatr.ru/'), /STOP_source_/);
  }
  const read = createReader({ pause: async () => {}, fetchImpl: async () => response('<h1>captcha</h1>') });
  await assert.rejects(read('https://www.kino-teatr.ru/'), /STOP_captcha/);
});
test('bounded MP4 prefix requires signature AND video mime, cancels stream', async () => {
  let cancelled = false;
  const read = createReader({ pause: async () => {}, fetchImpl: async (_u, o) => {
    assert.equal(o.headers.Range, 'bytes=0-1023');
    return { status: 206, headers: new Headers({ 'content-type': 'video/mp4' }), body: new ReadableStream({ start(c) { const b = Buffer.alloc(2000000); b.write('ftyp', 4); c.enqueue(b); }, cancel() { cancelled = true; } }) };
  } });
  assert.equal((await read('https://www.kino-teatr.ru/video/1/video_1_a.mp4', { prefix: true })).ok, true);
  assert.equal(cancelled, true);
  const wrong = createReader({ pause: async () => {}, fetchImpl: async () => response('0000ftyp0000', 206, 'text/html') });
  assert.equal((await wrong('https://www.kino-teatr.ru/video/a.mp4', { prefix: true })).ok, false);
});
test('discovery ignores related trailers, requires backlink, never marks playback verified', async () => {
  const pages = {
    '/search/': '<a href="/kino/movie/hollywood/93909/annot/">Драйв</a>',
    '/kino/movie/hollywood/93909/annot/': info,
    '/kino/movie/hollywood/93909/video/': '<a href="/video/12/" title="Драйв. Трейлер">Драйв. Трейлер</a><a href="/video/13/">Другое. Трейлер</a>',
    '/video/12/': '<h1>Драйв. Трейлер</h1><a href="/kino/movie/hollywood/93909/annot/">Драйв</a>/video/12/video_12_ab.mp4',
    '/video/13/': '<h1>Другое. Трейлер</h1>/video/13/video_13_ff.mp4',
  };
  const read = async (u, options) => options?.prefix ? { ok: true, http: 206, mime: 'video/mp4' } : { html: pages[new URL(u).pathname] || '' };
  const r = await discover(movie, read);
  assert.equal(r.candidates.length, 1); assert.equal(r.candidates[0].language, 'unknown');
  assert.equal(r.candidates[0].playbackVerified, false);
  assert.match(r.candidates[0].url, /video_12_ab/);
  const skipped = await discover({ ...movie, category: 'Сериал' }, () => { throw Error('should not fetch'); });
  assert.equal(skipped.status, 'season_or_series_needs_mapping');
});
test('accented Latin search works, Cyrillic is preserved; unrepresentable original falls back to Russian', () => {
  assert.equal(encodeSearch('Inséparables'), encodeSearch('Inseparables'));
  assert.equal(encodeSearch('йё'), '%e9%b8');
  assert.equal(searchForm({ title: 'Фильм', original_title: '映画', year: 2020 }), 'text=' + encodeSearch('Фильм 2020'));
});
test('resume retains only unchanged terminal findings and retries interrupted/encoding failures', () => {
  const rows = Array.from({ length: 6 }, (_, n) => ({ ...movie, id: n + 1 }));
  const old = rows.map(x => ({ ...x })); old[4].year = 2000;
  const report = { results: ['candidates_found', 'no_exact_title_year_match', 'search_encoding_unsupported', 'STOP_captcha', 'candidates_found', 'request_failed'].map((status, i) => ({ id: i + 1, status })) };
  const r = resumePlan(rows, old, report);
  assert.deepEqual(r.retained.map(x => x.id), [1, 2]);
  assert.deepEqual(r.toCheck.map(x => x.id), [3, 4, 5, 6]);
  assert.deepEqual(resumePlan(rows.filter(x => x.id !== 1), old, report).retained.map(x => x.id), [2]);
});
test('resume after source protection requires explicit restoration confirmation, no network retry', () => {
  for (const stopped of ['STOP_captcha', 'STOP_source_403', 'STOP_source_429']) {
    assert.throws(() => requireSourceAccess({ stopped }), /source_access_confirmation_required/);
    assert.doesNotThrow(() => requireSourceAccess({ stopped }, '1'));
  }
  assert.doesNotThrow(() => requireSourceAccess({}));
});
