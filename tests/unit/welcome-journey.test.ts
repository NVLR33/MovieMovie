import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EMPTY_JOURNEY,
  JOURNEY_STEPS,
  PAGE_HINTS,
  journeyHint,
  parseJourney,
  showGuestWelcome,
} from '../../src/lib/welcome-journey';
import { resolveSiteRoute } from '../../src/lib/site-routes';

test('welcome preferences are optional, bounded and do not trust persisted input', () => {
  for (const raw of [null, '', '{', 'null', '5', '"no"'])
    assert.deepEqual(parseJourney(raw), EMPTY_JOURNEY);
  assert.deepEqual(
    parseJourney(
      JSON.stringify({
        hints: 'true',
        visited: [3, 0, 0, 4, -1, 1.5, '1'],
        dismissed: ['catalog', 'catalog', '__proto__', 'missing', 23],
      }),
    ),
    { hints: false, visited: [0, 3], dismissed: ['catalog'] },
  );
  assert.deepEqual(
    parseJourney(
      JSON.stringify({ hints: true, visited: [2, 1], dismissed: ['world'] }),
    ),
    { hints: true, visited: [1, 2], dismissed: ['world'] },
  );
});
test('guest entry never replaces deep links or the discovery homepage', () => {
  assert.equal(showGuestWelcome('home', false, false), true);
  assert.equal(showGuestWelcome('home', false, true, false), true);
  assert.equal(showGuestWelcome('home', false, true, true), false);
  assert.equal(showGuestWelcome('home', false, true), false);
  assert.equal(showGuestWelcome('home', true, false), false);
  assert.equal(showGuestWelcome('welcome', true, false), true);
  for (const page of [
    'discover',
    'catalog',
    'movie',
    'profile',
    'world',
    'games',
  ])
    assert.equal(showGuestWelcome(page, false, false), false);
});
test('journey routes and every contextual hint lead to real existing destinations', () => {
  assert.equal(JOURNEY_STEPS.length, 4);
  for (const path of ['/welcome', '/discover']) assert(resolveSiteRoute(path));
  for (const page of Object.keys(PAGE_HINTS)) {
    const hint = journeyHint(page)!;
    assert(hint.title && hint.text && hint.label);
    assert(resolveSiteRoute(hint.href), hint.href);
  }
  assert.equal(journeyHint('unknown'), null);
  assert.equal(journeyHint('__proto__'), null);
});
