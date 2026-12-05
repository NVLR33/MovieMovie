import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  backupEmail,
  backupNeeded,
  backupPassword,
} from '../../src/lib/account-methods';
test('backup means Telegram AND at least one independent email/Yandex login', () => {
  for (const telegram of [false, true])
    for (const email of [false, true])
      for (const yandex of [false, true])
        assert.equal(
          backupNeeded({ telegram, email, yandex }),
          !(telegram && (email || yandex)),
        );
});
test('backup email normalizes and rejects synthetic Telegram addresses, controls and oversized input', () => {
  assert.equal(backupEmail('  User@Example.TEST  '), 'user@example.test');
  for (const value of [
    null,
    1,
    'hello',
    '1@telegram.local',
    'hello@example.test\r\nBcc: other@x.test',
    'x'.repeat(250) + '@example.test',
  ])
    assert.throws(() => backupEmail(value));
});
test('backup password follows bcrypt byte bounds without silently truncating', () => {
  assert.equal(backupPassword('normal-password'), 'normal-password');
  assert.equal(backupPassword('a'.repeat(72)).length, 72);
  for (const value of [null, {}, 'short', 'a'.repeat(73), '🙂'.repeat(19)])
    assert.throws(() => backupPassword(value));
});
