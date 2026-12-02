// Reproduce an updated app against an unmigrated DB; then apply the real bundle.
// PGlite only, no production database, accounts, mail or provider calls.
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
  oldLog = console.error;
try {
  await pg.exec(
    fs.readFileSync(
      'tests/integration/fixtures/pre-economy-schema.sql',
      'utf8',
    ),
  );
  const check = fs.readFileSync(
    'scripts/supabase/05-feature-readiness.sql',
    'utf8',
  );
  assert(
    !/^\s*(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|TRUNCATE|GRANT|REVOKE|DO)\b/im.test(
      check,
    ),
  );
  let report = (await pg.query(check)).rows;
  assert.equal(report.length, 7);
  assert(report.every((row) => row.result === 'MISSING TABLE'));
  await pg.exec('BEGIN;CREATE TABLE mg_birthday_profiles(user_id integer);');
  assert.equal(
    (await pg.query(check)).rows.find(
      (row) => row.table_name === 'mg_birthday_profiles',
    ).result,
    'MISSING COLUMN',
  );
  await pg.exec('ROLLBACK;');
  global.__readinessDb = drizzle(pg);
  const built = await build({
    stdin: {
      contents:
        "export {GET as birthdays} from './src/app/api/birthdays/route';export {GET as premiere} from './src/app/api/site-premiere/route';export {GET as account} from './src/app/api/account-methods/route';",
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
        name: 'readiness-isolated',
        setup(b) {
          b.onResolve({ filter: /^@\/db$/ }, () => ({
            path: 'db',
            namespace: 'readiness',
          }));
          b.onResolve({ filter: /^@\/lib\/auth$/ }, () => ({
            path: 'auth',
            namespace: 'readiness',
          }));
          b.onLoad({ filter: /.*/, namespace: 'readiness' }, (args) => ({
            contents:
              args.path === 'db'
                ? 'export const db=globalThis.__readinessDb;'
                : "export const getUser=async()=>({id:1,username:'Readiness',provider:'email',passwordHash:'test-hash',email:'readiness@example.test'});export const accountSession=async()=>({hash:'isolated',version:0,recent:true});",
            loader: 'js',
          }));
        },
      },
    ],
  });
  const file = resolve(root, 'tests/integration/readiness-fixture.cjs'),
    loaded = new Module(file);
  loaded.paths = Module._nodeModulePaths(dirname(file));
  loaded._compile(built.outputFiles[0].text, file);
  const api = loaded.exports;
  console.error = () => {};
  for (const [handler, path] of [
    ['birthdays', 'birthdays'],
    ['premiere', 'site-premiere'],
    ['account', 'account-methods'],
  ]) {
    const response = await api[handler](
      new NextRequest('https://test.local/api/' + path),
    );
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.code, 'FEATURE_SCHEMA_NOT_READY');
    assert.match(body.error, /SQL-миграции/);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  await pg.exec(fs.readFileSync('scripts/supabase/01-upgrade.sql', 'utf8'));
  await pg.exec(
    "insert into mg_users(id,email,username)values(1,'readiness@example.test','Readiness');",
  );
  report = (await pg.query(check)).rows;
  assert(report.every((row) => row.result === 'OK'));
  for (const [handler, path] of [
    ['birthdays', 'birthdays'],
    ['premiere', 'site-premiere'],
    ['account', 'account-methods'],
  ]) {
    const response = await api[handler](
      new NextRequest('https://test.local/api/' + path),
    );
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    assert.equal(body.code, undefined);
  }
  // The read-only quick check detects disabled RLS and a missing index as well.
  await pg.exec(
    'BEGIN;ALTER TABLE mg_account_identities DISABLE ROW LEVEL SECURITY;DROP INDEX mg_premiere_capsule_year_id;',
  );
  report = (await pg.query(check)).rows;
  assert.equal(
    report.find((row) => row.table_name === 'mg_account_identities').result,
    'RLS DISABLED',
  );
  assert.equal(
    report.find((row) => row.table_name === 'mg_premiere_capsule').result,
    'MISSING INDEX',
  );
  await pg.exec('ROLLBACK;');
  console.log(
    'PASS feature readiness: real routes return actionable private 503 before migrations and 200 after the real SQL bundle; read-only metadata report detects seven missing tables, partial columns, RLS and index drift.',
  );
} finally {
  console.error = oldLog;
  delete global.__readinessDb;
  await pg.close();
}
