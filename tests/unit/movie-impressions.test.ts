import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCriteria, criteriaAverage, parseEmotions, ratingBinCount, actingLabel } from '../../src/lib/movie-impressions';
const scores = { story: 8, visuals: 9, sound: 7.5, acting: 9, atmosphere: 7 };
test('all five equal-weight scores required, average rounded to tenths', () => {
  assert.equal(criteriaAverage(scores), 8.1);
  assert.equal(criteriaAverage({ ...scores, story: 1, visuals: 1, sound: 1, acting: 1, atmosphere: 1 }), 1);
  assert.equal(criteriaAverage({ story: 10, visuals: 10, sound: 10, acting: 10, atmosphere: 10 }), 10);
  assert.deepEqual(parseCriteria(scores), scores);
  for (const input of [null, [], {}, { story: 8 }, { ...scores, sound: undefined }, { ...scores, sound: '9' }, { ...scores, sound: 0 }, { ...scores, sound: 11 }, { ...scores, sound: NaN }, { ...scores, sound: Infinity }, { ...scores, sound: 8.2 }, { ...scores, value: 10 }]) assert.throws(() => parseCriteria(input));
});
test('up to three unique predefined emotions; empty removes response, no invented choices', () => {
  assert.deepEqual(parseEmotions([]), []);
  assert.deepEqual(parseEmotions(['joy', 'moved', 'scared']), ['joy', 'moved', 'scared']);
  for (const input of [null, 'joy', ['joy', 'joy'], ['joy', 'moved', 'scared', 'calm'], ['custom'], [null], [1]]) assert.throws(() => parseEmotions(input));
});
test('histogram includes decimal and legacy votes exactly once', () => {
  const dist = { '0.5': 1, '1': 1, '7.5': 2, '8': 1, '8.1': 3, '8.5': 2, '9': 1, '9.9': 1, '10': 2 };
  const bins = Array.from({ length: 10 }, (_, i) => ratingBinCount(dist, i + 1));
  assert.equal(bins.reduce((a, b) => a + b, 0), 14);
  assert.equal(bins[8], 6); assert.equal(bins[9], 3);
});
test('animation criteria adapt presentation, never change mathematical weights', () => {
  assert.equal(actingLabel('Фильм'), 'Актёрская игра');
  for (const category of ['Аниме-сериал', 'Мультфильм', 'Мультсериал']) assert.equal(actingLabel(category), 'Персонажи и озвучка');
});
