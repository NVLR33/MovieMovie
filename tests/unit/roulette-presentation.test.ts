import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ROULETTE_STYLES,
  DEFAULT_ROULETTE_STYLES,
  ROULETTE_STYLE_THEMES,
  ROULETTE_ANIMATION_MS,
  rouletteDisplay,
  rouletteReel,
  rouletteWheelRotation,
} from '../../src/lib/roulette-presentation';
import { ROULETTE_MODES, pickRoulette } from '../../src/lib/roulette';

test('physical models use one preselected winner from the full pool, even outside the first eight', () => {
  const pool = Array.from({ length: 50 }, (_, id) => ({ id }));
  const original = [...pool];
  const winner = pickRoulette(pool, [], () => 0.999)!;
  assert.equal(winner.id, 49);
  for (const random of [() => 0, () => 0.5, () => 0.999]) {
    const display = rouletteDisplay(pool, winner, random);
    assert.equal(display.length, 8);
    assert.equal(display.filter((film) => film.id === winner.id).length, 1);
    assert.equal(new Set(display.map((film) => film.id)).size, 8);
    assert(display.every((film) => pool.includes(film)));
    for (const offset of [0, 1, 2, 4]) {
      const reel = rouletteReel(display, winner, offset);
      assert.equal(reel.length, 8);
      assert.equal(reel.at(-1), winner);
      assert(reel.every((film) => pool.includes(film)));
    }
  }
  assert.deepEqual(
    pool,
    original,
    'decorative sampling must not mutate the eligible pool',
  );
});

test('wheel pointer lands on the actual winning sector for every supported sector count', () => {
  for (let count = 1; count <= 8; count++) {
    for (let index = 0; index < count; index++) {
      const rotation = rouletteWheelRotation(count, index);
      const centre = (index + 0.5) * (360 / count);
      assert(rotation >= 1440, 'at least four complete turns');
      assert(Math.abs((rotation + centre) % 360) < 0.0001);
    }
  }
  assert.equal(rouletteWheelRotation(0, -1), 0);
  assert.equal(rouletteWheelRotation(4, -1), 0);
});

test('single-title and duplicate catalog inputs remain finite and show the exact winner', () => {
  const winner = { id: 4 };
  assert.deepEqual(rouletteDisplay([winner, winner], winner), [winner]);
  assert.deepEqual(rouletteReel([winner], winner, 2), Array(8).fill(winner));
  assert.deepEqual(rouletteReel([], winner, 0), Array(8).fill(winner));
});

test('all four physical models have bounded animation durations', () => {
  assert.deepEqual(Object.keys(ROULETTE_ANIMATION_MS), [...ROULETTE_STYLES]);
  for (const duration of Object.values(ROULETTE_ANIMATION_MS))
    assert(duration >= 1000 && duration <= 4000);
});

test('every source has an independent default look and all four visual themes remain available', () => {
  assert.deepEqual(Object.keys(DEFAULT_ROULETTE_STYLES), [...ROULETTE_MODES]);
  assert.deepEqual(Object.values(DEFAULT_ROULETTE_STYLES), [
    ...ROULETTE_STYLES,
  ]);
  assert.equal(new Set(Object.values(ROULETTE_STYLE_THEMES)).size, 4);
  const choices = { ...DEFAULT_ROULETTE_STYLES, surprise: 'slots' };
  assert.equal(choices.unwatched, 'oracle');
  assert.equal(DEFAULT_ROULETTE_STYLES.surprise, 'wheel');
});
