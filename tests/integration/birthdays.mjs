// In-process PGlite tests avoid the optional wire adapter's unnamed-portal concurrency limitation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve, dirname } from 'node:path';
import Module from 'node:module';
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
const root = process.cwd(),
  pg = new PGlite();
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
    for (const table of ['mg_birthday_profiles', 'mg_birthday_awards'])
      assert.equal(
        (
          await pg.query("select has_table_privilege($1,$2,'SELECT') allowed", [
            role,
            table,
          ])
        ).rows[0].allowed,
        false,
      );
  global.__birthdayDb = drizzle(pg);
  const result = await build({
    stdin: {
      contents: "export * from './src/lib/birthdays-server';",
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
        name: 'birthday-isolated-db',
        setup(builder) {
          builder.onResolve({ filter: /^@\/db$/ }, () => ({
            path: 'db',
            namespace: 'birthday-test',
          }));
          builder.onLoad({ filter: /.*/, namespace: 'birthday-test' }, () => ({
            contents: 'export const db=globalThis.__birthdayDb;',
            loader: 'js',
          }));
        },
      },
    ],
  });
  const filename = resolve(root, 'tests/integration/isolated-birthdays.cjs'),
    compiled = new Module(filename);
  compiled.paths = Module._nodeModulePaths(dirname(filename));
  compiled._compile(result.outputFiles[0].text, filename);
  const service = compiled.exports;
  await pg.exec(
    "insert into mg_users(id,email,username)values(1,'birthday@example.test','Birthday'),(2,'friend@example.test','Friend'),(3,'other@example.test','Other');insert into mg_friendships(from_id,to_id,status)values(1,2,'accepted'),(3,1,'pending');",
  );
  const now = new Date('2026-11-22T12:00:00Z'),
    settings = {
      action: 'save',
      day: 22,
      month: 11,
      visibility: 'friends',
      calendar: false,
      timezone: 'UTC',
      festive: true,
    };
  await service.mutateBirthday(1, settings, now);
  const concurrent = await Promise.all(
    Array.from({ length: 8 }, () =>
      service.mutateBirthday(
        1,
        { action: 'claim', userId: 2, popcorn: 999999, year: 1900 },
        now,
      ),
    ),
  );
  assert(concurrent.every((s) => s.claimed));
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
        'select count(*)::int n from mg_birthday_awards where user_id=1',
      )
    ).rows[0].n,
    1,
  );
  assert.equal(
    (
      await pg.query(
        "select count(*)::int n from mg_popcorn_ledger where user_id=1 and source_key='birthday:2026'",
      )
    ).rows[0].n,
    1,
  );
  assert.deepEqual(await service.birthdayPublic(2, 1), {
    birthday: { day: 22, month: 11 },
  });
  assert.deepEqual(await service.birthdayPublic(3, 1), { birthday: null });
  assert.deepEqual(await service.birthdayPublic(null, 1), { birthday: null });
  await service.mutateBirthday(
    1,
    { ...settings, visibility: 'hidden', calendar: true },
    now,
  );
  const directory = await service.birthdayDirectory(3, 11);
  assert.deepEqual(Object.keys(directory.people[0]).sort(), [
    'avatar',
    'id',
    'username',
  ]);
  assert.deepEqual(await service.birthdayPublic(2, 1), { birthday: null });
  assert.deepEqual(await service.birthdayUpcoming(2, now), { people: [] });
  await assert.rejects(
    service.mutateBirthday(1, { ...settings, day: 23 }, now),
    /30 дней/,
  );
  await service.mutateBirthday(1, { ...settings, day: null, month: null }, now);
  assert.equal((await service.birthdayDirectory(3, 11)).people.length, 0);
  await assert.rejects(service.mutateBirthday(1, settings, now), /30 дней/);
  // Privacy clearing preserves the permanent award and cooldown tombstone.
  assert.equal((await service.birthdaySnapshot(1, now)).awards[0], 2026);
  const next = new Date('2027-11-22T12:00:00Z');
  await service.mutateBirthday(1, settings, next);
  await service.mutateBirthday(1, { action: 'claim' }, next);
  wallet = (
    await pg.query(
      'select balance,experience from mg_cinema_pets where user_id=1',
    )
  ).rows[0];
  assert.equal(wallet.balance, 200);
  assert.equal(wallet.experience, 0);
  assert.deepEqual(
    (await service.birthdaySnapshot(1, next)).awards,
    [2027, 2026],
  );
  await assert.rejects(
    service.mutateBirthday(
      1,
      { action: 'claim' },
      new Date('2027-11-23T12:00:00Z'),
    ),
    /день рождения/,
  );
  // Failed awarding rolls back the badge and currency together, permitting a real retry.
  await service.mutateBirthday(2, settings, now);
  await pg.exec(
    "create function reject_birthday() returns trigger language plpgsql as $$begin if NEW.kind='birthday' then raise exception 'fixture award failure'; end if; return NEW; end$$;create trigger birthday_failure before insert on mg_popcorn_ledger for each row execute function reject_birthday();",
  );
  await assert.rejects(service.mutateBirthday(2, { action: 'claim' }, now));
  assert.equal(
    (
      await pg.query(
        'select count(*)::int n from mg_birthday_awards where user_id=2',
      )
    ).rows[0].n,
    0,
  );
  await pg.exec(
    'drop trigger birthday_failure on mg_popcorn_ledger;drop function reject_birthday();',
  );
  await service.mutateBirthday(2, { action: 'claim' }, now);
  assert.equal((await service.birthdaySnapshot(2, now)).claimed, true);
  await assert.rejects(
    pg.exec(
      'insert into mg_birthday_profiles(user_id,day,month)values(3,31,2)',
    ),
  );
  console.log(
    'PASS birthdays API/domain: 8 concurrent real PGlite transactions yield one fixed reward and badge, no adoption or XP; privacy projections, accepted friendship, hidden month opt-in, deletion/cooldown, annual rollover, off-date rejection, atomic failure rollback and retry, SQL date constraints.',
  );
} finally {
  delete global.__birthdayDb;
  await pg.close();
}
