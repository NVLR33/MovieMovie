import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG_GENRES, catalogGenreChoices } from '../../src/lib/catalog-genres';
import { catalogGenreCounts, filterCatalog, parseCatalogOptions } from '../../src/lib/catalog-filter';

test('expanded quick genres include the new filters and keep the original ordering', () => {
  assert.deepEqual(CATALOG_GENRES.slice(0, 3).map(item => item.value), ['Все жанры', 'Драма', 'Комедия']);
  for (const genre of ['Ужасы', 'Мелодрама', 'Семейный', 'Исторический', 'Биография', 'Документальный', 'Криминал', 'Военный', 'Музыка', 'Мюзикл', 'Спорт', 'Вестерн']) {
    assert(CATALOG_GENRES.some(item => item.value === genre), genre);
  }
  assert.equal(new Set(CATALOG_GENRES.map(item => item.value)).size, CATALOG_GENRES.length);
});

test('actual catalogue and deep-link genres are appended, trimmed and deduplicated case-insensitively', () => {
  const choices = catalogGenreChoices(['драма', '  Нуар  ', '', 'нуар', 'УЖАСЫ', 'Самурайский'], 'Короткометражный');
  const values = choices.map(item => item.value.toLocaleLowerCase());
  assert.equal(values.filter(value => value === 'драма').length, 1);
  assert.equal(values.filter(value => value === 'нуар').length, 1);
  assert.equal(values.filter(value => value === 'ужасы').length, 1);
  assert(values.includes('самурайский'));
  assert(values.includes('короткометражный'));
  assert(!values.includes(''));
  assert.deepEqual(catalogGenreChoices(['Нуар', 'Ужасы']), catalogGenreChoices(['Ужасы', 'Нуар']));
});

test('new and actual genre filters keep token matching and disjunctive counts', () => {
  const films = [
    { id: 1, title: 'One', description: '', category: 'Фильм', genre: 'Ужасы, Нуар', year: 2020, rating: 7, views: 0 },
    { id: 2, title: 'Two', description: '', category: 'Сериал', genre: 'Документальный, Спорт', year: 2021, rating: 8, views: 0 },
    { id: 3, title: 'Three', description: '', category: 'Фильм', genre: 'Семейный, Мюзикл', year: 2022, rating: 9, views: 0 },
  ];
  for (const [genre, expected] of [['Ужасы', 1], ['Нуар', 1], ['Документальный', 2], ['Спорт', 2], ['Мюзикл', 3]] as const) {
    const options = parseCatalogOptions(new URLSearchParams({ genre }));
    assert.deepEqual(filterCatalog(films, options, new Set()).map(film => film.id), [expected]);
    assert.equal(catalogGenreCounts(films, options, new Set()).counts.get('ужасы'), 1);
  }
});
