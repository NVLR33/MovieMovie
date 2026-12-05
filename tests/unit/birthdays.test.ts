import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  birthdayClock,
  birthdayDistance,
  birthdayGreeting,
  birthdayInYear,
  birthdayTimezone,
  birthdayVisible,
  validBirthday,
  BIRTHDAY_GIFT,
} from '../../src/lib/birthdays';

test('birthday accepts day and month, including Feb 29, but never impossible dates or coerced input', () => {
  for (const [day, month] of [
    [1, 1],
    [29, 2],
    [30, 4],
    [31, 12],
  ])
    assert(validBirthday(day, month));
  for (const [day, month] of [
    [30, 2],
    [31, 4],
    [0, 1],
    [1, 13],
    [32, 1],
    [1, 0],
    [NaN, 1],
    [1.5, 2],
    ['1', 1],
    [null, null],
  ])
    assert(!validBirthday(day, month));
});
test('birthday clock and year boundaries follow the owner IANA timezone, not browser or UTC assumptions', () => {
  const now = new Date('2026-12-31T20:30:00Z');
  assert.deepEqual(birthdayClock(now, 'Asia/Yekaterinburg'), {
    year: 2027,
    month: 1,
    day: 1,
  });
  assert.equal(
    birthdayDistance({ day: 1, month: 1 }, now, 'Asia/Yekaterinburg'),
    0,
  );
  assert.equal(birthdayDistance({ day: 1, month: 1 }, now, 'UTC'), 1);
  assert.equal(birthdayTimezone('Asia/Yekaterinburg'), 'Asia/Yekaterinburg');
  assert.throws(() => birthdayTimezone('not/a/timezone'));
});
test('February 29 celebrates on February 28 in non-leap years, and exactly Feb 29 in leap years', () => {
  assert.equal(
    birthdayInYear(29, 2, 2026).toISOString().slice(0, 10),
    '2026-02-28',
  );
  assert.equal(
    birthdayInYear(29, 2, 2028).toISOString().slice(0, 10),
    '2028-02-29',
  );
  assert.equal(
    birthdayDistance({ day: 29, month: 2 }, new Date('2026-02-28T12:00Z')),
    0,
  );
  assert.equal(
    birthdayDistance({ day: 29, month: 2 }, new Date('2028-02-28T12:00Z')),
    1,
  );
});
test('date visibility is explicit and hidden never means visible to friends', () => {
  assert(!birthdayVisible('hidden', true));
  assert(!birthdayVisible('friends', false));
  assert(birthdayVisible('friends', true));
  assert(birthdayVisible('all', false));
  assert(birthdayVisible('hidden', false, true));
  assert(!birthdayVisible('unknown', true));
});
test('gifts are a bounded fixed game-currency amount, and greetings are short deterministic friendly jokes', () => {
  assert.equal(BIRTHDAY_GIFT, 100);
  for (let id = 1; id < 10; id++) {
    const joke = birthdayGreeting(id, 2026);
    assert.equal(joke, birthdayGreeting(id, 2026));
    assert(joke.length < 220);
    assert(joke.length > 40);
  }
});
