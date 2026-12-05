import test from 'node:test';
import assert from 'node:assert/strict';
import {
  keyboardOccludesNavigation,
  mobileTabFor,
} from '../../src/lib/mobile-experience';
test('bottom navigation follows discover/library/together tasks; games remain in More', () => {
  for (const page of ['home', 'catalog', 'collab', 'profile']) assert.equal(mobileTabFor(page), page);
  for (const page of ['movie', 'world', 'showtimes', 'top']) assert.equal(mobileTabFor(page), 'catalog');
  for (const page of ['watchlist', 'favorites', 'wrapped', 'achievements']) assert.equal(mobileTabFor(page), 'profile');
  for (const page of ['chat', 'friends', 'viewuser', 'room']) assert.equal(mobileTabFor(page), 'collab');
  for (const page of ['games', 'admin', 'birthdays', 'leaderboard']) assert.equal(mobileTabFor(page), 'more');
});
test('software keyboard detection requires text entry and substantial viewport reduction, not pinch zoom or browser chrome', () => {
  assert.equal(
    keyboardOccludesNavigation({ baseline: 844, height: 530, editable: true }),
    true,
  );
  assert.equal(
    keyboardOccludesNavigation({ baseline: 844, height: 530, editable: false }),
    false,
  );
  assert.equal(
    keyboardOccludesNavigation({ baseline: 844, height: 760, editable: true }),
    false,
  );
  assert.equal(
    keyboardOccludesNavigation({
      baseline: 844,
      height: 530,
      editable: true,
      scale: 2,
    }),
    false,
  );
  assert.equal(
    keyboardOccludesNavigation({ baseline: 390, height: 230, editable: true }),
    true,
  );
});
