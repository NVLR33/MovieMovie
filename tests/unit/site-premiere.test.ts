import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  premiereClock,
  premiereMessage,
  premiereYear,
  PREMIERE_GIFT,
  PREMIERE_GREETING,
} from '../../src/lib/site-premiere';

test('site premiere is exactly September 30 in Moscow for everyone, not the device date', () => {
  assert(!premiereClock(new Date('2026-09-29T20:59:59Z')).active);
  assert(premiereClock(new Date('2026-09-29T21:00:00Z')).active);
  assert(premiereClock(new Date('2026-09-30T20:59:59Z')).active);
  assert(!premiereClock(new Date('2026-09-30T21:00:00Z')).active);
  assert.equal(
    premiereClock(new Date('2026-09-30T21:00:00Z')).nextAt,
    '2027-09-29T21:00:00.000Z',
  );
  assert.equal(premiereClock(new Date('2026-12-31T22:00:00Z')).year, 2027);
});
test('capsule years are bounded without claiming a founding year or accepting future years', () => {
  const now = new Date('2026-11-22T12:00Z');
  assert.equal(premiereYear('2026', now), 2026);
  assert.equal(premiereYear(2025, now), 2025);
  for (const year of ['2027', '1999', '2026.5', '2026oops', null, NaN, true])
    assert.throws(() => premiereYear(year, now));
});
test('notes are short plain text, without control characters, and are trimmed before storage', () => {
  assert.equal(
    premiereMessage('  Отличная история для вечера.  '),
    'Отличная история для вечера.',
  );
  for (const message of [
    '',
    null,
    {},
    'коротко',
    'x'.repeat(281),
    'Строка с \u0000 символом',
  ])
    assert.throws(() => premiereMessage(message));
  assert.equal(
    premiereMessage('<script>literal text</script>'),
    '<script>literal text</script>',
  ); // React renders as text, never HTML.
});
test('annual reward is a fixed small popcorn gift, with a short friendly invitation', () => {
  assert.equal(PREMIERE_GIFT, 100);
  assert(PREMIERE_GREETING.length < 200);
  assert(!/лет|возраст/.test(PREMIERE_GREETING));
});
