import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quickViewFacts, quickViewGenres } from '../../src/lib/quick-view';

const film = {
  category: 'Фильм',
  duration: 118,
  episodes: 12,
  seasonCount: 2,
  director: ' Режиссёр ',
  country: 'Япония',
  studio: 'Studio',
};
test('quick-view facts show catalog metadata and film runtime, not invented availability', () => {
  assert.deepEqual(quickViewFacts(film), [
    { label: 'Длительность', value: '118 мин' },
    { label: 'Режиссёр', value: 'Режиссёр' },
    { label: 'Страна', value: 'Япония' },
    { label: 'Студия', value: 'Studio' },
  ]);
  assert.equal(quickViewFacts(film, true)[0].label, 'Runtime');
});
test('series metadata distinguishes per-episode runtime, declared episodes and incomplete catalog', () => {
  for (const category of ['Сериал', 'Мультсериал', 'Аниме-сериал']) {
    const facts = quickViewFacts({ ...film, category });
    assert.deepEqual(facts.slice(0, 3), [
      { label: 'Одна серия', value: '118 мин' },
      { label: 'Сезонов добавлено', value: '2' },
      { label: 'Заявлено серий', value: '12' },
    ]);
    assert.equal(
      quickViewFacts({ ...film, category, seriesCatalogComplete: true })[1]
        .label,
      'Сезонов в каталоге',
    );
    assert.equal(
      quickViewFacts({ ...film, category }, true)[0].label,
      'Per episode',
    );
  }
});
test('missing and invalid facts do not become fabricated zero-runtime/season badges', () => {
  for (const duration of [0, -1, NaN, Infinity])
    assert.deepEqual(
      quickViewFacts({
        category: 'Сериал',
        duration,
        episodes: -1,
        seasonCount: 0,
        director: ' ',
        country: null,
      }),
      [],
    );
  assert.deepEqual(
    quickViewFacts({
      category: 'Сериал',
      duration: 0,
      episodes: 1.5,
      seasonCount: Infinity,
    }),
    [],
  );
});
test('genre chips remove blank/duplicate values while preserving original spelling and order', () => {
  assert.deepEqual(
    quickViewGenres(' Драма, ,Фантастика, драма,ФАНТАСТИКА, Комедия,'),
    ['Драма', 'Фантастика', 'Комедия'],
  );
  assert.deepEqual(quickViewGenres(' , '), []);
  const many = 'Драма,Триллер,Комедия,Приключения,Фантастика,Аниме';
  assert.equal(
    quickViewGenres(many).length,
    6,
    'No permanent truncation of genres',
  );
});
