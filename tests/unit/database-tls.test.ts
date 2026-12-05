import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client } from 'pg';
import { databasePoolConfig } from '../../src/lib/database-config';

const ca = '-----BEGIN CERTIFICATE-----\nfixture\n-----END CERTIFICATE-----';
// Test the driver's final settings, not just our config: pg reparses URL TLS flags.
function driverSsl(config: ReturnType<typeof databasePoolConfig>) {
  const client = new Client(config);
  return (client as unknown as { connectionParameters: { ssl: unknown } }).connectionParameters.ssl;
}

test('explicit provider CA survives pg URL parsing with require/verify-full and escaped PEM', () => {
  for (const mode of ['', '?sslmode=require', '?sslmode=verify-full', '?ssl=true', '?sslmode=require&application_name=fixture']) {
    const config = databasePoolConfig('postgresql://user:p%40ss@db.project.supabase.co/db' + mode, {
      DB_SSL_CA: ca.replace(/\n/g, '\\n'),
    });
    assert.deepEqual(driverSsl(config), { rejectUnauthorized: true, ca });
    assert.equal(new URL(config.connectionString!).password, 'p%40ss');
    assert.equal(new URL(config.connectionString!).searchParams.has('sslmode'), false);
    if (mode.includes('application_name')) assert.equal(new URL(config.connectionString!).searchParams.get('application_name'), 'fixture');
  }
});

test('without an explicit CA no downgrade or automatic retry without verification occurs', () => {
  assert.deepEqual(driverSsl(databasePoolConfig('postgresql://user:pass@db.project.supabase.co/db', {})), { rejectUnauthorized: true });
  assert.deepEqual(driverSsl(databasePoolConfig('postgresql://user:pass@db.project.supabase.co/db?sslmode=verify-full', {})), {});
  assert.equal(databasePoolConfig('postgresql://user:pass@localhost/db', {}).ssl, undefined);
});

test('conflicting/invalid CA configuration fails without exposing credentials', () => {
  for (const options of ['?sslmode=disable', '?sslmode=no-verify', '?ssl=false', '?ssl=0', '?sslrootcert=/private/path', '?sslcert=/private/path', '?sslkey=/private/path']) {
    assert.throws(() => databasePoolConfig('postgresql://user:secret@db.project.supabase.co/db' + options, { DB_SSL_CA: ca }), error => {
      assert(error instanceof Error);
      assert(!error.message.includes('secret'));
      assert(!error.message.includes('/private/path'));
      return /DB_SSL_CA/.test(error.message);
    });
  }
  assert.throws(() => databasePoolConfig('postgresql://user:secret@db.project.supabase.co/db', { DB_SSL_CA: '/path/is/not/pem' }), /PEM/);
});
