// Actual report handlers against isolated PGlite. Never uses DATABASE_URL.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import { resolve, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { NextRequest } from 'next/server.js';
const pg = new PGlite();
try {
  await pg.exec(fs.readFileSync('tests/integration/fixtures/pre-economy-schema.sql', 'utf8'));
  const upgrade = fs.readFileSync('scripts/supabase/01-upgrade.sql', 'utf8');
  await pg.exec(upgrade); await pg.exec(upgrade);
  assert.deepEqual((await pg.query(fs.readFileSync('scripts/supabase/03-schema-audit.sql', 'utf8'))).rows.filter(r => r.result !== 'OK'), []);
  await pg.exec(`insert into mg_users(id,email,username,role,is_editor) values(1,'one@test','One','visitor',false),(2,'mod@test','Mod','moderator',false),(3,'admin@test','Admin','admin',false),(4,'editor@test','Editor','visitor',true); insert into mg_movies(id,title,description,category,genre,year,duration,poster) values(1,'Film','Story','Фильм','Драма',2020,90,'');`);
  global.__reportsDb = drizzle(pg); global.__reportsUser = null;
  const bundled = await build({ stdin: { contents: "export { GET, POST, PATCH } from './src/app/api/reports/route';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external', plugins: [{ name: 'isolated', setup(b) {
    b.onResolve({ filter: /^@\/db$/ }, () => ({ path: 'db', namespace: 'fixture' }));
    b.onResolve({ filter: /^@\/lib\/auth$/ }, () => ({ path: 'auth', namespace: 'fixture' }));
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path === 'db' ? 'export const db=globalThis.__reportsDb;' : 'export const getUser=async()=>globalThis.__reportsUser;', loader: 'js' }));
  } }] });
  const filename = resolve('tests/integration/reports-isolated.cjs'), compiled = new Module(filename); compiled.paths = Module._nodeModulePaths(dirname(filename)); compiled._compile(bundled.outputFiles[0].text, filename);
  const api = compiled.exports;
  const user = async id => { global.__reportsUser = id ? (await pg.query('select id,username,role,is_editor as "isEditor",is_suspended as "isSuspended" from mg_users where id=$1', [id])).rows[0] : null; };
  async function call(method, body, expected = 200, search = '', origin) {
    const r = await api[method](new NextRequest('https://test.local/api/reports' + search, { method, ...(body ? { headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(body) } : {}) }));
    const data = await r.json(); assert.equal(r.status, expected, JSON.stringify(data)); assert.equal(r.headers.get('cache-control'), 'private, no-store'); return data;
  }
  const report = (overrides = {}) => ({ submissionId: randomUUID(), kind: 'playback', movieId: 1, pagePath: '/movie/1', description: 'Трейлер не запускается после нажатия на кнопку.', ...overrides });
  await call('POST', report(), 401); await call('GET', null, 401); await call('PATCH', {}, 401);
  await user(1);
  await call('GET', null, 403); await call('PATCH', {}, 403);
  for (const bad of [{ description: 'short' }, { description: 'x'.repeat(3001) }, { kind: 'fake' }, { movieId: -1 }, { movieId: 999 }, { pagePath: '//evil.test' }, { pagePath: '/oauth?token=secret' }, { pagePath: 'https://evil.test' }, { submissionId: 'bad' }]) await call('POST', report(bad), bad.movieId === 999 ? 404 : 400);
  await call('POST', report(), 403, '', 'https://evil.test');
  const payload = report(), saved = await call('POST', payload);
  assert.equal(saved.duplicate, false); assert.equal((await call('POST', payload)).id, saved.id);
  await call('POST', { ...payload, description: 'Другой текст этой отправки' }, 409);
  assert.equal((await pg.query('select count(*)::int n from mg_issue_reports')).rows[0].n, 1);
  assert.equal((await pg.query('select xp from mg_users where id=1')).rows[0].xp, 0);
  // Five/hour applies persistently, including concurrent writers.
  await Promise.all(Array.from({ length: 4 }, () => call('POST', report())));
  await call('POST', report(), 429); await call('POST', payload); // retry still works at limit
  await user(4); await call('GET', null, 403); await call('PATCH', { id: saved.id, version: 1, status: 'in_progress', note: '' }, 403);
  await user(2);
  let queue = await call('GET'); assert.equal(queue.total, 5); assert.equal(queue.items[0].author, 'One'); assert.equal(queue.items[0].movieTitle, 'Film');
  assert(!JSON.stringify(queue).includes('one@test')); assert(!JSON.stringify(queue).includes('submissionId'));
  await call('GET', null, 400, '?status=invalid'); await call('GET', null, 400, '?page=0');
  assert.equal((await call('GET', null, 200, '?q=%25')).total, 0); // wildcard is literal
  assert.equal((await call('GET', null, 200, '?q=Film')).total, 5);
  await call('PATCH', { id: saved.id, version: 1, status: 'resolved', note: '' }, 400);
  await call('PATCH', { id: saved.id, version: 1, status: 'in_progress', note: 'Проверяю' }, 403, '', 'https://evil.test');
  await call('PATCH', { id: saved.id, version: 1, status: 'in_progress', note: 'Проверяю' });
  await user(3);
  await call('PATCH', { id: saved.id, version: 1, status: 'resolved', note: 'Исправили' }, 409);
  await call('PATCH', { id: saved.id, version: 2, status: 'resolved', note: 'Исправили ссылку' });
  queue = await call('GET', null, 200, '?status=resolved'); assert.equal(queue.items[0].version, 3); assert.equal(queue.items[0].reviewer, 'Admin');
  assert.equal((await pg.query("select count(*)::int n from mg_admin_audit where action='report.review'")).rows[0].n, 2);
  // Force an audit failure: neither status nor version can be partially committed.
  await pg.exec('alter table mg_admin_audit rename to mg_admin_audit_hidden');
  const oldError = console.error; console.error = () => {};
  try { await call('PATCH', { id: saved.id, version: 3, status: 'new', note: 'Повторная проверка' }, 500); } finally { console.error = oldError; }
  await pg.exec('alter table mg_admin_audit_hidden rename to mg_admin_audit');
  assert.equal((await pg.query('select version from mg_issue_reports where id=$1', [saved.id])).rows[0].version, 3);
  await call('PATCH', { id: saved.id, version: 3, status: 'new', note: 'Повторная проверка' }); // reopening supported
  await pg.exec('update mg_users set is_suspended=true where id=2'); await user(2); await call('GET', null, 403);
  await pg.exec('delete from mg_movies where id=1');
  const preserved = (await pg.query('select movie_id,movie_title from mg_issue_reports where id=$1', [saved.id])).rows[0]; assert.equal(preserved.movie_id, null); assert.equal(preserved.movie_title, 'Film');
  await user(3); await pg.exec('alter table mg_issue_reports rename to mg_issue_reports_hidden'); await call('GET', null, 503); await call('POST', report({ movieId: null }), 503);
  console.log('PASS reports: migrations/audit/idempotence, validation, auth and editor/moderator/admin permissions, CSRF, private queue, persistent rate limit, retries, review versions/history/reopen, rollback, deleted title preservation, schema readiness.');
} finally { await pg.close(); }
