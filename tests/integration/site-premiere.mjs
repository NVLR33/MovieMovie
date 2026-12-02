// Actual route/domain + PGlite transactions, with a controlled server clock. No remote database.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import { resolve, dirname } from 'node:path';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { NextRequest } from 'next/server.js';
const pg = new PGlite(),
  root = process.cwd(),
  RealDate = Date;
let clock = RealDate.parse('2026-09-29T20:59:59Z');
try {
  await pg.exec('CREATE ROLE anon;CREATE ROLE authenticated;');
  await pg.exec(
    fs.readFileSync(
      'tests/integration/fixtures/pre-economy-schema.sql',
      'utf8',
    ),
  );
  await pg.exec(fs.readFileSync('scripts/supabase/01-upgrade.sql', 'utf8'));
  for (const role of ['anon', 'authenticated'])
    for (const table of [
      'mg_premiere_preferences',
      'mg_premiere_awards',
      'mg_premiere_capsule',
    ])
      assert.equal(
        (
          await pg.query("select has_table_privilege($1,$2,'SELECT') allowed", [
            role,
            table,
          ])
        ).rows[0].allowed,
        false,
      );
  global.__premiereDb = drizzle(pg);
  global.__premiereUser = null;
  const bundle = await build({
    stdin: {
      contents:
        "export * from './src/lib/site-premiere-server';export {GET,POST} from './src/app/api/site-premiere/route';",
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    plugins: [
      {
        name: 'isolated-premiere',
        setup(builder) {
          builder.onResolve({ filter: /^@\/db$/ }, () => ({
            path: 'db',
            namespace: 'premiere-test',
          }));
          builder.onResolve({ filter: /^@\/lib\/auth$/ }, () => ({
            path: 'auth',
            namespace: 'premiere-test',
          }));
          builder.onLoad(
            { filter: /.*/, namespace: 'premiere-test' },
            (args) => ({
              contents:
                args.path === 'db'
                  ? 'export const db=globalThis.__premiereDb;'
                  : 'export const getUser=async()=>globalThis.__premiereUser;',
              loader: 'js',
            }),
          );
        },
      },
    ],
  });
  const filename = resolve(root, 'tests/integration/isolated-premiere.cjs'),
    loaded = new Module(filename);
  loaded.paths = Module._nodeModulePaths(dirname(filename));
  loaded._compile(bundle.outputFiles[0].text, filename);
  const api = loaded.exports;
  await pg.exec(
    "insert into mg_users(id,email,username,role)values(1,'one@example.test','One','visitor'),(2,'two@example.test','Two','visitor'),(3,'admin@example.test','Admin','admin');insert into mg_movies(id,title,description,category,genre,year,duration,poster)values(1,'First film','Fixture','Фильм','Драма',2025,90,''),(2,'Second film','Fixture','Фильм','Комедия',2025,100,'');",
  );
  global.Date = class extends RealDate {
    constructor(value) {
      super(arguments.length ? value : clock);
    }
    static now() {
      return clock;
    }
  };
  const request = (query = '', body) =>
    new NextRequest(
      'https://test.local/api/site-premiere' + query,
      body
        ? {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          }
        : undefined,
    );
  const get = async (query = '', status = 200) => {
    const response = await api.GET(request(query));
    assert.equal(response.status, status);
    return response.json();
  };
  const post = async (body, status = 200) => {
    const response = await api.POST(request('', body));
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return data;
  };
  const user = async (id) => {
    global.__premiereUser = id
      ? (
          await pg.query('select id,username,role from mg_users where id=$1', [
            id,
          ])
        ).rows[0]
      : null;
  };
  assert.equal((await get()).active, false);
  await post({ action: 'claim' }, 401);
  await user(1);
  const crossSite = await api.POST(
    new NextRequest('https://test.local/api/site-premiere', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://other.test',
      },
      body: JSON.stringify({ action: 'preferences', festive: false }),
    }),
  );
  assert.equal(crossSite.status, 403);
  assert.match(crossSite.headers.get('cache-control'), /private.*no-store/);
  await post({ action: 'claim' }, 409);
  await get('?mode=capsule&year=2099', 400);
  await get('?mode=capsule&cursor=-1', 400);
  clock = RealDate.parse('2026-09-29T21:00:00Z');
  assert.equal((await get()).active, true);
  await post({ action: 'dismiss' });
  assert((await get()).seen);
  const claims = await Promise.all(
    Array.from({ length: 8 }, () =>
      api.POST(
        request('', {
          action: 'claim',
          year: 2000,
          userId: 2,
          amount: 999999,
          popcorn: 999999,
        }),
      ),
    ),
  );
  for (const response of claims) assert.equal(response.status, 200);
  let wallet = (
    await pg.query(
      'select balance,experience,adopted_at from mg_cinema_pets where user_id=1',
    )
  ).rows[0];
  assert.equal(wallet.balance, 100);
  assert.equal(wallet.experience, 0);
  assert.equal(wallet.adopted_at, null);
  assert.equal(
    (
      await pg.query(
        "select count(*)::int n from mg_popcorn_ledger where user_id=1 and source_key='premiere:2026'",
      )
    ).rows[0].n,
    1,
  );
  await post({
    action: 'recommend',
    movieId: 1,
    message: 'Отличная история, которую хочется пересматривать.',
    year: 1999,
    userId: 2,
  });
  let capsule = await get('?mode=capsule&year=2026');
  assert.equal(capsule.entries.length, 1);
  assert.equal(capsule.mine.userId, 1);
  assert.equal(capsule.mine.year, 2026);
  const id = capsule.mine.id;
  await post({
    action: 'recommend',
    movieId: 2,
    message: 'Новая записка без дополнительного подарка.',
  });
  capsule = await get('?mode=capsule&year=2026');
  assert.equal(capsule.entries.length, 1);
  assert.equal(capsule.mine.id, id);
  assert.equal(capsule.mine.movieId, 2);
  await post(
    {
      action: 'recommend',
      movieId: 2147483647,
      message: 'Фильма уже нет в каталоге.',
    },
    404,
  );
  await post({ action: 'recommend', movieId: 1, message: 'мало' }, 400);
  await user(null);
  const publicFeed = await get('?mode=capsule&year=2026');
  assert.equal(publicFeed.mine, null);
  assert.deepEqual(Object.keys(publicFeed.entries[0]).sort(), [
    'id',
    'message',
    'movieId',
    'poster',
    'title',
    'userId',
    'username',
    'year',
  ]);
  assert.deepEqual((await get()).awards, []);
  await user(2);
  await post({ action: 'remove', id }, 404);
  await user(3);
  await post({ action: 'remove', id });
  assert.equal((await get('?mode=capsule&year=2026')).entries.length, 0);
  assert.equal(
    (
      await pg.query(
        "select count(*)::int n from mg_admin_audit where action='premiere_remove'",
      )
    ).rows[0].n,
    1,
  );
  await user(1);
  await post({
    action: 'recommend',
    movieId: 1,
    message: 'Возвращаемся в капсулу с хорошим кино.',
  });
  assert.equal(
    (await pg.query('select balance from mg_cinema_pets where user_id=1'))
      .rows[0].balance,
    100,
  );
  clock = RealDate.parse('2026-09-30T21:00:00Z');
  assert.equal((await get()).active, false);
  await post(
    {
      action: 'recommend',
      movieId: 1,
      message: 'Нельзя подменить дату в теле запроса.',
      date: '2026-09-30',
    },
    409,
  );
  await post({ action: 'claim', date: '2026-09-30' }, 409);
  capsule = await get('?mode=capsule&year=2026');
  await post({ action: 'remove', id: capsule.mine.id });
  await post({ action: 'preferences', festive: false });
  assert.equal((await get()).festive, false);
  clock = RealDate.parse('2027-09-30T12:00:00Z');
  await post({ action: 'claim' });
  assert.deepEqual((await get()).awards, [2027, 2026]);
  assert.equal(
    (await pg.query('select balance from mg_cinema_pets where user_id=1'))
      .rows[0].balance,
    200,
  );
  // Gift transaction failure rolls back badge + ledger + wallet, allowing a clean retry.
  await user(2);
  await pg.exec(
    "create function fail_premiere() returns trigger language plpgsql as $$begin if NEW.kind='premiere' then raise exception 'fixture failure';end if;return NEW;end$$;create trigger fail_premiere before insert on mg_popcorn_ledger for each row execute function fail_premiere();",
  );
  const oldError = console.error;
  console.error = () => {};
  try {
    await post({ action: 'claim' }, 500);
  } finally {
    console.error = oldError;
  }
  assert.equal(
    (
      await pg.query(
        'select count(*)::int n from mg_premiere_awards where user_id=2',
      )
    ).rows[0].n,
    0,
  );
  await pg.exec(
    'drop trigger fail_premiere on mg_popcorn_ledger;drop function fail_premiere();',
  );
  await post({ action: 'claim' });
  assert.equal(
    (await pg.query('select count(*)::int n from mg_watches')).rows[0].n,
    0,
  );
  assert.equal(
    (await pg.query('select sum(xp)::int n from mg_users')).rows[0].n,
    0,
  );
  // ID-cursor pagination, suspended-author filtering, and a separate own-entry projection.
  await pg.exec(`insert into mg_users(id,email,username) select i,'capsule'||i||'@example.test','Capsule'||i from generate_series(10,39) i;
    insert into mg_premiere_capsule(user_id,year,movie_id,message) select i,2027,1,'Записка для проверки страниц капсулы.' from generate_series(10,39) i;`);
  await user(39);
  const firstPage = await get('?mode=capsule&year=2027');
  assert.equal(firstPage.entries.length, 24);
  assert(firstPage.nextCursor);
  assert.equal(firstPage.mine.userId, 39);
  const secondPage = await get(
    '?mode=capsule&year=2027&cursor=' + firstPage.nextCursor,
  );
  assert.equal(secondPage.entries.length, 6);
  assert.equal(secondPage.nextCursor, null);
  assert.equal(
    new Set(
      [...firstPage.entries, ...secondPage.entries].map((entry) => entry.id),
    ).size,
    30,
  );
  await pg.exec('update mg_users set is_suspended=true where id=10');
  assert(
    !(await get('?mode=capsule&year=2027')).entries.some(
      (entry) => entry.userId === 10,
    ),
  );
  await user(10);
  await post({ action: 'claim' }, 401);
  console.log(
    'PASS site premiere: actual Moscow boundaries and route gates, guest archive/private awards, 8 concurrent fixed annual gifts, no adoption/XP/watches, one editable capsule entry, ownership/admin moderation audit, off-day archive/removal/preferences, annual rollover, atomic failure rollback/retry, RLS/browser-role denial.',
  );
} finally {
  global.Date = RealDate;
  delete global.__premiereDb;
  delete global.__premiereUser;
  await pg.close();
}
