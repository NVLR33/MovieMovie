import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PROFILE_LAYOUT,
  moveProfileTile,
  normalizeProfileTiles,
  parseProfileLayout,
  profileTileShape,
  serializeProfileLayout,
} from '../../src/lib/profile-layout';

test('profile layout distinguishes a new account from an intentionally empty canvas', () => {
  assert.deepEqual(parseProfileLayout(null), DEFAULT_PROFILE_LAYOUT);
  assert.deepEqual(parseProfileLayout(undefined), DEFAULT_PROFILE_LAYOUT);
  assert.deepEqual(parseProfileLayout(''), []);
  assert.deepEqual(parseProfileLayout('v2:'), []);
});
test('legacy personal order and hidden widgets survive introduction of movable fixed sections', () => {
  assert.deepEqual(parseProfileLayout('history,stats'), [
    'history',
    'stats',
    'evening',
    'level',
    'activity',
    'atlas',
  ]);
  assert.deepEqual(parseProfileLayout('v2:history,stats'), [
    'history',
    'stats',
  ]);
});
test('layout is allowlisted, deduplicated and round trips all tiles within existing field capacity', () => {
  assert.deepEqual(
    normalizeProfileTiles(['stats', 'unknown', 'stats', 'atlas', '']),
    ['stats', 'atlas'],
  );
  assert.deepEqual(
    parseProfileLayout(serializeProfileLayout(DEFAULT_PROFILE_LAYOUT)),
    DEFAULT_PROFILE_LAYOUT,
  );
  assert(serializeProfileLayout(DEFAULT_PROFILE_LAYOUT).length < 150);
  assert.equal(serializeProfileLayout([]), 'v2:');
});
test('drag and arrow moves insert at the destination in either direction without duplicates', () => {
  assert.deepEqual(
    moveProfileTile(['stats', 'history', 'friends'], 'stats', 'friends'),
    ['history', 'friends', 'stats'],
  );
  assert.deepEqual(
    moveProfileTile(['stats', 'history', 'friends'], 'friends', 'stats'),
    ['friends', 'stats', 'history'],
  );
  assert.deepEqual(moveProfileTile(['stats'], 'stats', 'stats'), ['stats']);
  assert.deepEqual(moveProfileTile(['stats'], 'atlas', 'stats'), ['stats']);
});
test('silhouettes depend on placement, with a full-width trailing solo tile', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => profileTileShape(i, 5)),
    ['wide', 'small', 'small', 'wide', 'full'],
  );
  assert.equal(profileTileShape(0, 1), 'full');
  assert.equal(profileTileShape(0, 9), profileTileShape(4, 9));
});
