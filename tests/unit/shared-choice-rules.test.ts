import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_CHOICE_RULES as defaults, parseChoiceRules, choiceRuleReasons } from '../../src/lib/shared-choice-rules';
const feature = { category: 'Фильм', duration: 100, episodes: null, genre: 'Драма, Комедия' };

test('unrestricted rules preserve existing catalog choices, even with missing optional metadata', () => {
  assert.deepEqual(choiceRuleReasons({ category: null, duration: null, genre: null }, defaults), []);
  assert.deepEqual(parseChoiceRules(defaults), defaults);
});
test('rules parser rejects missing, unknown, coerced and unbounded fields', () => {
  for (const value of [null, [], {}, { ...defaults, format: 'movie' }, { ...defaults, maxMinutes: '90' }, { ...defaults, maxMinutes: -1 }, { ...defaults, maxMinutes: 601 }, { ...defaults, maxMinutes: 1.5 }, { ...defaults, maxMinutes: Infinity }, { ...defaults, wantedGenres: null }, { ...defaults, hidden: true }]) assert.throws(() => parseChoiceRules(value));
});
test('genre lists are bounded individual tokens, canonicalized without mutating input', () => {
  const input = { ...defaults, wantedGenres: [' Драма ', 'драма', 'Фантастика'] };
  const before = JSON.stringify(input);
  assert.equal(parseChoiceRules(input).wantedGenres.length, 2);
  assert.equal(JSON.stringify(input), before);
  for (const wantedGenres of [Array(11).fill('Драма'), [''], ['a'.repeat(61)], ['Драма,Комедия'], [12], ['Драма\nКомедия']]) assert.throws(() => parseChoiceRules({ ...defaults, wantedGenres }));
  assert.throws(() => parseChoiceRules({ ...defaults, wantedGenres: [' ДРАМА '], excludedGenres: ['драма'] }), /одновременно/);
});
test('format groups include animation and anime, not a title substring', () => {
  for (const category of ['Фильм', 'Мультфильм', 'Аниме-фильм']) assert.deepEqual(choiceRuleReasons({ ...feature, category }, { ...defaults, format: 'feature' }), []);
  for (const category of ['Сериал', 'Мультсериал', 'Аниме-сериал']) assert.deepEqual(choiceRuleReasons({ ...feature, category }, { ...defaults, format: 'series' }), []);
  assert(choiceRuleReasons({ ...feature, category: 'Сериал' }, { ...defaults, format: 'feature' }).length);
  assert(choiceRuleReasons({ ...feature, category: null }, { ...defaults, format: 'series' }).length);
});
test('runtime is inclusive at the limit; zero means unrestricted, unknown time never passes a real cap', () => {
  assert.deepEqual(choiceRuleReasons(feature, { ...defaults, maxMinutes: 100 }), []);
  assert.match(choiceRuleReasons(feature, { ...defaults, maxMinutes: 99 }).join(), /Дольше/);
  for (const duration of [null, 0, -1, NaN, Infinity]) assert(choiceRuleReasons({ ...feature, duration }, { ...defaults, maxMinutes: 100 }).length);
  assert(choiceRuleReasons({ ...feature, category: 'Неизвестно' }, { ...defaults, maxMinutes: 100 }).length);
});
test('serial time is all known episodes, never one episode or guessed series duration', () => {
  const film = { ...feature, category: 'Сериал', duration: 30, episodes: 4 };
  assert.deepEqual(choiceRuleReasons(film, { ...defaults, maxMinutes: 120 }), []);
  assert.match(choiceRuleReasons(film, { ...defaults, maxMinutes: 90 }).join(), /весь сериал/);
  for (const episodes of [null, 0, -1, NaN, Infinity, 2.5]) assert(choiceRuleReasons({ ...film, episodes }, { ...defaults, maxMinutes: 120 }).length);
});
test('wanted genres are any-of exact normalized tokens; strict exclusions override an otherwise desired genre', () => {
  assert.deepEqual(choiceRuleReasons(feature, { ...defaults, wantedGenres: ['драма', 'Ужасы'] }), []);
  assert(choiceRuleReasons(feature, { ...defaults, wantedGenres: ['Драматургия'] }).length);
  assert.match(choiceRuleReasons(feature, { ...defaults, wantedGenres: ['Драма'], excludedGenres: ['КОМЕДИЯ'] }).join(), /Исключённый жанр/);
});
test('unknown genre data cannot prove the absence of forbidden genres', () => {
  for (const genre of [null, '', '—', 'Драма, неизвестно']) assert.match(choiceRuleReasons({ ...feature, genre }, { ...defaults, excludedGenres: ['Ужасы'] }).join(), /проверить нельзя/);
  assert.deepEqual(choiceRuleReasons({ ...feature, genre: 'Драма' }, { ...defaults, excludedGenres: ['Ужасы'] }), []);
});
