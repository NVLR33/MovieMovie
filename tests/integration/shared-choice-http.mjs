// Real production HTTP handlers + getUser/cookie sessions. Only a disposable local, marker-guarded DB.
import assert from 'node:assert/strict';
import { Client } from 'pg';
const base = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';
const connectionString = process.env.AUDIT_DATABASE_URL;
assert(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Local HTTP only');
assert(connectionString && ['127.0.0.1', 'localhost'].includes(new URL(connectionString).hostname) && ['/tmp/mm-audit-pg', '/tmp/mm-choice-audit-pg'].includes(new URL(connectionString).searchParams.get('host')), 'Isolated audit socket required');
const db = new Client({ connectionString });
await db.connect();
const users = [], movies = [], rooms = [];
let checks = 0, fixtureVerified = false;
const call = async (path, { cookie, body, raw, headers = {}, status = 200, method = body !== undefined || raw !== undefined ? 'POST' : 'GET' } = {}) => {
  const response = await fetch(base + path, { method, headers: { ...(cookie ? { cookie } : {}), ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)), signal: AbortSignal.timeout(15000), redirect: 'manual' });
  const text = await response.text();
  assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 400)}`);
  if (path.startsWith('/api/rooms/choice')) {
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert(response.headers.get('vary')?.toLowerCase().includes('cookie'));
    assert(!/Failed query|postgresql:\/\/|password_hash/i.test(text));
  }
  checks++;
  return { response, json: JSON.parse(text) };
};
const endpoint = '/api/rooms/choice';
try {
  assert.equal((await db.query("select value from mm_audit_fixture where key='isolated'")).rows[0]?.value, 'yes'); fixtureVerified = true;
  const stamp = Date.now();
  const register = async name => {
    const { response, json } = await call('/api/auth', { body: { action: 'register', email: `choice-${stamp}-${name}@example.test`, username: `${name.slice(0, 10)}${stamp}`, password: 'isolated-shared-choice-password' } });
    users.push(json.user.id);
    const cookie = response.headers.get('set-cookie')?.split(';')[0]; assert(cookie?.startsWith('mg_session='));
    assert(response.headers.get('set-cookie').includes('HttpOnly'));
    return { id: json.user.id, cookie };
  };
  const host = await register('ChoiceHost'), guest = await register('ChoiceGuest'), third = await register('ChoiceThird'), outsider = await register('ChoiceOutside');
  for (const title of ['First', 'Second']) movies.push((await db.query("insert into mg_movies(title,description,category,genre,year,duration,poster) values($1,'Isolated fixture','Фильм','Драма',2024,90,'') returning id", [`${title}-${stamp}`])).rows[0].id);
  await call(endpoint, { status: 401 });
  await call(endpoint, { body: { action: 'create', movieIds: movies }, status: 401 });
  await call(endpoint, { cookie: 'mg_session=forged', status: 401 });
  for (const raw of ['null', '[]', '{']) await call(endpoint, { cookie: host.cookie, raw, status: 400 });
  await call(endpoint, { cookie: host.cookie, raw: JSON.stringify({ action: 'create', junk: 'x'.repeat(70000) }), status: 413 });
  await call(endpoint, { cookie: host.cookie, body: { action: 'create', movieIds: movies }, headers: { origin: 'https://evil.test' }, status: 403 });
  await call(endpoint, { cookie: host.cookie, headers: { 'sec-fetch-site': 'cross-site' }, status: 403 });
  const cmd = async (person, body, status = 200) => (await call(endpoint, { cookie: person.cookie, body, status })).json;
  let room = await cmd(host, { action: 'create', movieIds: movies }); rooms.push(room.id);
  const id = room.id;
  const act = (person, action, extra = {}, status = 200) => cmd(person, { roomId: id, action, version: room.version, round: room.round, sessionVersion: room.session?.revision, ...extra }, status);
  assert.deepEqual((await call(endpoint, { cookie: outsider.cookie })).json.rooms, []);
  await call(`${endpoint}?roomId=${id}`, { cookie: outsider.cookie, status: 403 });
  room = await act(guest, 'join'); room = await act(third, 'join');
  await act(guest, 'rules', { rules: room.rules }, 403);
  await db.query('insert into mg_watches(user_id,movie_id) values($1,$2)', [guest.id, movies[0]]);
  room = await act(host, 'start');
  for (const person of [host, guest]) for (const movieId of movies) room = await act(person, 'vote', { movieId, accept: true, ...(person === guest && movieId === movies[0] ? { allowRewatch: true } : {}) });
  assert.equal(room.completed, 2); assert.equal(room.eligibleIds, null);
  await act(host, 'programme', { movieIds: movies }, 409);
  await act(guest, 'vote', { movieId: movies[0], accept: true, userId: host.id }, 409);
  for (const movieId of movies) room = await act(third, 'vote', { movieId, accept: true });
  const hostView = (await call(`${endpoint}?roomId=${id}`, { cookie: host.cookie })).json;
  assert.deepEqual(hostView.watchedIds, []); assert.deepEqual(hostView.rewatchIds, []); assert(!('ballots' in hostView));
  assert.deepEqual(hostView.eligibleIds, movies);
  room = await act(host, 'programme', { movieIds: movies });
  assert.deepEqual(room.session.queueIds, movies);
  await act(guest, 'source', { source: 'https://youtu.be/abcdefghijk', userId: host.id }, 403);
  await act(host, 'source', { source: 'https://evil.test/movie' }, 400);
  room = await act(host, 'source', { source: 'https://youtu.be/abcdefghijk' });
  const stale = room.session.revision;
  room = await act(host, 'playback', { operation: 'seek', position: 90 });
  await act(host, 'playback', { operation: 'play', sessionVersion: stale }, 409);
  room = await act(host, 'playback', { operation: 'play' });
  const peerView = (await call(`${endpoint}?roomId=${id}`, { cookie: guest.cookie })).json;
  assert.equal(peerView.session.state, 'playing'); assert(peerView.serverNow >= peerView.session.updatedAt); assert.equal(peerView.session.position, 90);
  room = await act(host, 'playback', { operation: 'pause' }); assert.equal(room.session.state, 'paused');
  room = await act(host, 'next'); assert.equal(room.session.index, 1); assert.equal(room.session.source, null); assert.equal(room.session.position, 0);
  room = await act(host, 'transfer', { userId: guest.id });
  await act(host, 'source', { source: 'https://youtu.be/abcdefghijk' }, 403);
  room = await act(guest, 'source', { source: 'https://youtu.be/abcdefghijk' });
  assert.equal((await db.query('select count(*)::int as n from mg_watches where user_id=any($1::integer[])', [users])).rows[0].n, 1, 'Only the explicitly inserted watch exists');
  await db.query('update mg_users set session_version=session_version+1 where id=$1', [outsider.id]);
  await call(endpoint, { cookie: outsider.cookie, status: 401 });
  room = await act(guest, 'reset'); assert.equal(room.session, null); assert.deepEqual(room.mine, {});
  room = await act(guest, 'close'); assert.equal(room.phase, 'closed');
  await act(host, 'read');
  await db.query("update mg_watch_rooms set choice_expires_at=now()-interval '1 minute' where id=$1", [id]);
  await call(`${endpoint}?roomId=${id}`, { cookie: host.cookie, status: 410 });
} finally {
  try {
    if (fixtureVerified) {
      if (rooms.length) await db.query('delete from mg_watch_rooms where id=any($1::text[])', [rooms]);
      if (users.length) await db.query('delete from mg_watches where user_id=any($1::integer[])', [users]);
      if (users.length) await db.query('delete from mg_users where id=any($1::integer[])', [users]);
      if (movies.length) await db.query('delete from mg_movies where id=any($1::integer[])', [movies]);
    }
  } finally { await db.end(); }
}

console.log(`PASS shared-choice HTTP: ${checks} real production HTTP checks; signed cookie auth/getUser, CSRF/JSON/size, private headers/ballots/history, 3-person unanimity, explicit rewatch, approved queue, host-only source/play/pause/seek/next/transfer, stale revisions, revoked sessions, reset/close/expiry. Marker-guarded local SQL fixture; no provider request or production DB.`);
