// Real route handlers + isolated in-memory PostgreSQL. Never reads DATABASE_URL.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import { resolve, dirname } from 'node:path';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { NextRequest } from 'next/server.js';
const root = process.cwd();
const pg = new PGlite();
try {
  await pg.exec(fs.readFileSync('tests/integration/fixtures/pre-economy-schema.sql', 'utf8'));
  await pg.exec(fs.readFileSync('scripts/supabase/01-upgrade.sql', 'utf8'));
  await pg.exec(fs.readFileSync('scripts/supabase/01-upgrade.sql', 'utf8'));
  const audit = await pg.query(fs.readFileSync('scripts/supabase/03-schema-audit.sql', 'utf8'));
  assert.deepEqual(audit.rows.filter(r => r.result !== 'OK'), []);
  await pg.exec(`INSERT INTO mg_users(id,email,username,role,xp) VALUES(1,'one@test','One','visitor',0),(2,'two@test','Two','visitor',0); INSERT INTO mg_movies(id,title,description,category,genre,year,duration,poster) VALUES(1,'Film','Story','Фильм','Драма',2020,90,''),(2,'Old film','Old','Фильм','Драма',2000,90,'');INSERT INTO mg_ratings(user_id,movie_id,value) VALUES(1,2,7.5);`);
  global.__impressionsDb = drizzle(pg); global.__impressionsUser = null;
  const bundled = await build({ stdin: { contents: `export { POST as action } from './src/app/api/action/route';export { GET as get, POST as post } from './src/app/api/impressions/route';export { getOverview, getFilmOverview, invalidateCatalogue } from './src/lib/data';`, resolveDir: root, loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external', plugins: [{ name: 'isolated', setup(b) {
    b.onResolve({ filter: /^@\/db$/ }, () => ({ path: 'db', namespace: 'fixture' }));
    b.onResolve({ filter: /^@\/lib\/auth$/ }, () => ({ path: 'auth', namespace: 'fixture' }));
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path === 'db' ? 'export const db=globalThis.__impressionsDb;' : 'export const getUser=async()=>globalThis.__impressionsUser;export const publicUser=u=>u;', loader: 'js' }));
  } }] });
  const filename = resolve('tests/integration/impressions-isolated.cjs'), compiled = new Module(filename);
  compiled.paths = Module._nodeModulePaths(dirname(filename)); compiled._compile(bundled.outputFiles[0].text, filename);
  const api = compiled.exports;
  const req = (url, body, origin) => new NextRequest('https://test.local' + url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(body) } : undefined);
  async function call(fn, url, body, status = 200, origin) { const r = await fn(req(url, body, origin)); const data = await r.json(); assert.equal(r.status, status, JSON.stringify(data)); return data; }
  const get = (id = 1) => call(api.get, '/api/impressions?movieId=' + id);
  const rate = (criteria, value = 10, status = 200) => call(api.action, '/api/action', { action: 'rate', movieId: 1, criteria, value }, status);
  const mood = (emotions, status = 200) => call(api.post, '/api/impressions', { movieId: 1, emotions }, status);
  const scores = { story: 8, visuals: 9, sound: 7.5, acting: 9, atmosphere: 7 };
  let s = await get(); assert.equal(s.mine, null); assert.equal(s.detailedCount, 0);
  await rate(scores, 10, 401); await mood(['joy'], 401);
  global.__impressionsUser = { id: 1, username: 'One', role: 'visitor' };
  s = await get(2); assert.equal(s.mine, null); // old score unchanged, no inferred breakdown
  assert.equal((await pg.query('select value from mg_ratings where movie_id=2')).rows[0].value, 7.5);
  await rate({ story: 8 }, 10, 400); await rate({ ...scores, visuals: 11 }, 10, 400);
  await rate(scores); s = await get(); assert.equal(s.detailedCount, 1); assert.deepEqual(s.mine, scores);
  assert(Math.abs((await pg.query('select value from mg_ratings where movie_id=1')).rows[0].value - 8.1) < 0.0001); // ignores forged overall=10
  const xp = (await pg.query('select xp from mg_users where id=1')).rows[0].xp;
  assert.equal(xp, 10);
  await Promise.all([rate({ ...scores, story: 7 }), rate({ ...scores, story: 6 })]);
  assert.equal((await pg.query('select count(*)::int n from mg_ratings where movie_id=1')).rows[0].n, 1);
  assert.equal((await pg.query('select count(*)::int n from mg_rating_details where movie_id=1')).rows[0].n, 1);
  assert.equal((await pg.query('select xp from mg_users where id=1')).rows[0].xp, xp);
  await mood(['joy', 'joy'], 400); await mood(['joy','moved','scared','calm'], 400); await mood(['unknown'], 400);
  await call(api.post, '/api/impressions', { movieId: 1, emotions: ['joy'] }, 403, 'https://evil.test');
  await mood(['joy', 'moved']); await mood(['joy', 'scared']); s = await get();
  assert.equal(s.emotionCount, 1); assert.deepEqual(s.emotions, ['joy', 'scared']); assert.deepEqual(s.emotionVotes, { joy: 1, scared: 1 });
  assert.deepEqual((await api.getOverview()).find(f => f.id === 1).emotionVotes, { joy: 1, scared: 1 });
  assert.deepEqual((await api.getFilmOverview(1)).emotionVotes, { joy: 1, scared: 1 });
  assert.equal((await pg.query('select xp from mg_users where id=1')).rows[0].xp, xp);
  global.__impressionsUser = { id: 2, username: 'Two', role: 'visitor' };
  s = await get(); assert.equal(s.mine, null); assert.deepEqual(s.emotions, []); // no private answer leakage
  await mood(['joy']); await rate({ story: 10, visuals: 10, sound: 10, acting: 10, atmosphere: 10 });
  s = await get(); assert.equal(s.detailedCount, 2); assert.equal(s.emotionCount, 2); assert.equal(s.emotionVotes.joy, 2); assert.equal(s.emotionVotes.scared, 1);
  assert.deepEqual((await api.getOverview()).find(f => f.id === 1).emotionVotes, { joy: 2, scared: 1 });
  await mood([]); s = await get(); assert.equal(s.emotionCount, 1); assert.deepEqual(s.emotions, []);
  global.__impressionsUser = null;
  s = await get(); assert.equal(s.mine, null); assert.deepEqual(s.emotions, []); assert.equal(s.detailedCount, 2);
  // Request failure cannot partially change the overall score.
  global.__impressionsUser = { id: 1, username: 'One', role: 'visitor' };
  const before = (await pg.query('select value from mg_ratings where user_id=1 and movie_id=1')).rows[0].value;
  await pg.exec('ALTER TABLE mg_rating_details RENAME TO mg_rating_details_hidden');
  api.invalidateCatalogue();
  assert.deepEqual((await api.getOverview()).find(f => f.id === 1).emotionVotes, {});
  await rate(scores, 10, 503);
  assert.equal((await call(api.get, '/api/impressions?movieId=1', undefined, 503)).code, 'IMPRESSIONS_SCHEMA_NOT_READY');
  assert.equal((await pg.query('select value from mg_ratings where user_id=1 and movie_id=1')).rows[0].value, before);
  await pg.exec('ALTER TABLE mg_rating_details_hidden RENAME TO mg_rating_details');
  // FK cascade removes details when admin deletes material; no orphan votes remain.
  await pg.exec('DELETE FROM mg_ratings WHERE movie_id=1; DELETE FROM mg_movies WHERE id=1;');
  assert.equal((await pg.query('select count(*)::int n from mg_rating_details')).rows[0].n, 0);
  assert.equal((await pg.query('select count(*)::int n from mg_movie_emotions')).rows[0].n, 0);
  console.log('PASS: schema/idempotence, actual API, server mean, legacy preservation, auth/CSRF, privacy, concurrent upsert, XP once, emotions replacement/removal, missing-schema rollback, cascade.');
} finally { await pg.close(); delete global.__impressionsDb; delete global.__impressionsUser; }
