import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  featureApiFailure,
  FEATURE_SCHEMA_MESSAGE,
} from '../../src/lib/feature-api-error';
import { RequestError } from '../../src/lib/request-validation';

test('missing feature schema has an actionable private 503 without raw SQL or PII', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  for (const code of ['42P01', '42703', '3F000']) {
    const error = {
      query: 'select private_email, token_hash',
      params: ['secret-code'],
      cause: { code, message: 'private-db-details' },
    };
    const response = featureApiFailure(error, 'birthdays');
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), {
      error: FEATURE_SCHEMA_MESSAGE,
      code: 'FEATURE_SCHEMA_NOT_READY',
    });
  }
  assert(!JSON.stringify(log.mock.calls).includes('secret-code'));
  assert(!JSON.stringify(log.mock.calls).includes('private_email'));
});
test('server permission failures do not recommend exposing RLS tables to browsers', async (t) => {
  t.mock.method(console, 'error', () => {});
  const response = featureApiFailure(
    { cause: { code: '42501' } },
    'account-methods',
  );
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.code, 'FEATURE_DATABASE_PERMISSIONS');
  assert.match(body.error, /серверной роли/);
  assert(!/anon|authenticated|отключить RLS/.test(body.error));
});
test('expected validation/conflict responses keep their status and are not logged', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const response = featureApiFailure(
    new RequestError('Проверь дату', 400),
    'birthdays',
  );
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Проверь дату' });
  assert.equal(log.mock.callCount(), 0);
  assert.match(response.headers.get('cache-control')!, /no-store/);
});
test('unrelated failures remain errors, not fake empty snapshots or fake schema diagnoses', async (t) => {
  t.mock.method(console, 'error', () => {});
  const response = featureApiFailure(
    new Error('private details'),
    'site-premiere',
  );
  assert.equal(response.status, 500);
  const text = await response.text();
  assert(!/private details|FEATURE_SCHEMA_NOT_READY/.test(text));
});
