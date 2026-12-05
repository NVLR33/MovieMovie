import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PROFILE_APPEARANCE,
  appearanceOption,
  appearancePatch,
  lockedAppearance,
  profileAppearance,
  type AppearanceKey,
} from '../../src/lib/profile-appearance';
const saved = profileAppearance({ username: 'Киноман' });
test('appearance initializes null fields and computes only changed fields without mutating saved look', () => {
  assert.equal(saved.headerStyle, 1);
  assert.equal(saved.nameColor, 'default');
  assert.deepEqual(
    appearancePatch(saved, { ...saved, bio: 'Драма', headerStyle: 2 }),
    { bio: 'Драма', headerStyle: 2 },
  );
  assert.deepEqual(appearancePatch(saved, { ...saved }), {});
  assert.equal(saved.bio, '');
});
test('all existing cosmetics retain IDs, thresholds and shared avatar/header catalogue', () => {
  assert.equal(PROFILE_APPEARANCE.avatarFrame.options.length, 16);
  assert.equal(
    PROFILE_APPEARANCE.avatarFrame.options,
    PROFILE_APPEARANCE.headerFrame.options,
  );
  assert.equal(appearanceOption('profileEffect', 'aurora')?.xp, 1500);
  assert.equal(appearanceOption('headerStyle', 5)?.xp, 2000);
  assert.equal(appearanceOption('avatarFrame', 'diamond')?.xp, 3500);
  for (const key of Object.keys(PROFILE_APPEARANCE) as AppearanceKey[]) {
    const entries = PROFILE_APPEARANCE[key].options;
    assert.equal(new Set(entries.map((item) => item.id)).size, entries.length);
    assert(entries.every((item) => item.description && item.xp >= 0));
  }
});
test('locked looks can be drafted but are not equipable below the threshold', () => {
  const draft = { ...saved, avatarFrame: 'gold', profileEffect: 'aurora' };
  assert.deepEqual(lockedAppearance(saved, draft, 0), [
    'avatarFrame',
    'profileEffect',
  ]);
  assert.deepEqual(lockedAppearance(saved, draft, 500), ['profileEffect']);
  assert.deepEqual(lockedAppearance(saved, draft, 1500), []);
});
test('an already equipped style is not made invalid by undoing XP or editing only profile text', () => {
  const equipped = { ...saved, avatarFrame: 'diamond' };
  assert.deepEqual(
    lockedAppearance(equipped, { ...equipped, bio: 'Новый текст' }, 0),
    [],
  );
  assert.deepEqual(
    appearancePatch(equipped, { ...equipped, bio: 'Новый текст' }),
    { bio: 'Новый текст' },
  );
  assert.deepEqual(
    lockedAppearance(saved, { ...saved, nameColor: 'not-real' }, 99999),
    ['nameColor'],
  );
});
