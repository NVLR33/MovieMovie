// Run with a real production Next server, ideally CATALOG_CACHE_TTL_MS=15000.
// Marker guarded; all accounts/materials are disposable and cleaned through app actions.
import assert from 'node:assert/strict';
import { Client } from 'pg';
const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';
assert(['127.0.0.1', 'localhost'].includes(new URL(base).hostname));
const url = process.env.AUDIT_DATABASE_URL;
assert(url && new URL(url).searchParams.get('host') === '/tmp/mm-audit-pg');
const db = new Client({ connectionString: url });
await db.connect();
let actor, other, movieId;
const accounts = [];
async function json(path, cookie, body) {
  const response = await fetch(base + path, {
    headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  assert.equal(response.status, 200, path + ': ' + JSON.stringify(data));
  if (path === '/api/data') assert.match(response.headers.get('cache-control'), /private.*no-store/);
  return { data, response };
}
try {
  assert.equal((await db.query("select value from mm_audit_fixture where key='isolated'")).rows[0]?.value, 'yes');
  for (const suffix of ['actor', 'other']) {
    const stamp = Date.now() + suffix;
    const { data, response } = await json('/api/auth', null, { action: 'register', username: 'Perf' + stamp, email: `perf-${stamp}@example.test`, password: 'isolated-performance-password' });
    accounts.push({ id: data.user.id, cookie: response.headers.getSetCookie().map(s => s.split(';')[0]).join('; ') });
  }
  [actor, other] = accounts;
  await db.query("update mg_users set role='admin' where id=$1", [actor.id]);
  const material = { title: 'Cache performance ' + Date.now(), description: 'Disposable cache invalidation regression', category: 'Фильм', genre: 'Драма', year: 2024, duration: 90, poster: '/brand/moviemovie-logo.png' };
  movieId = (await json('/api/action', actor.cookie, { action: 'movieSave', ...material })).data.movieId;
  const pulseFilm = async () => (await json('/api/pulse')).data.films.find(f => f.id === movieId);
  assert.equal((await pulseFilm()).title, material.title);
  await json('/api/action', actor.cookie, { action: 'favorite', movieId });
  assert.equal((await pulseFilm()).favoriteCount, 1, 'Favorite write invalidates warm public catalogue');
  await json('/api/action', actor.cookie, { action: 'rate', movieId, value: 8 });
  assert.equal((await pulseFilm()).rating, 8, 'Rating write invalidates warm public catalogue');
  await json('/api/action', actor.cookie, { action: 'bookmark', movieId, saved: true });
  const [mine, theirs, guest] = await Promise.all([
    json('/api/data', actor.cookie), json('/api/data', other.cookie), json('/api/data'),
  ]);
  assert(mine.data.favoriteIds.includes(movieId));
  assert(mine.data.bookmarks.some(b => b.movieId === movieId));
  assert(!theirs.data.favoriteIds.includes(movieId));
  assert(!theirs.data.bookmarks.some(b => b.movieId === movieId));
  assert.equal(theirs.data.user.id, other.id);
  assert.equal(guest.data.user, null);
  for (const key of ['favorites', 'bookmarks', 'notifications', 'friends', 'ratings', 'watches']) assert.deepEqual(guest.data[key], [], key);
  await json('/api/action', actor.cookie, { action: 'movieSave', ...material, id: movieId, title: material.title + ' edited' });
  assert.equal((await pulseFilm()).title, material.title + ' edited', 'Material edit invalidates warm public catalogue');
  const html = await (await fetch(base + '/movie/' + movieId)).text();
  assert(html.includes(material.title + ' edited'), 'Fresh detail SSR and metadata');
  await json('/api/action', actor.cookie, { action: 'movieDelete', id: movieId });
  assert.equal(await pulseFilm(), undefined);
  assert.equal((await fetch(base + '/movie/' + movieId)).status, 404);
  movieId = undefined;
  console.log('PASS HTTP performance: warm catalogue invalidated after create/favorite/rate/edit/delete; fresh detail SSR and 404; concurrent actor/other/guest snapshots isolated and private/no-store.');
} finally {
  if (movieId && actor) await json('/api/action', actor.cookie, { action: 'movieDelete', id: movieId });
  for (const account of accounts) {
    // Audit rows have foreign keys to the disposable administrator.
    await db.query('delete from mg_admin_audit where actor_id=$1', [account.id]);
    await db.query('delete from mg_notifications where user_id=$1 or actor_id=$1', [account.id]);
    await db.query('delete from mg_users where id=$1', [account.id]);
  }
  await db.end();
}
