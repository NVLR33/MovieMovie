import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PersonalLibraryControls from '../../src/components/profile/personal-library-controls';
import {
  emptyLibraryOptions,
  type LibraryOptions,
} from '../../src/lib/personal-library';

function controls(options: Partial<LibraryOptions> = {}, en = false) {
  return renderToStaticMarkup(
    createElement(PersonalLibraryControls, {
      options: { ...emptyLibraryOptions, ...options },
      found: 2,
      total: 7,
      onUpdate: () => {},
      onReset: () => {},
      en,
    }),
  );
}

test('library search has a visible associated label and the count names its owned scope', () => {
  const html = controls();
  const label = html.match(
    /<label class="personal-library-search-label" for="([^"]+)">Поиск в коллекции<\/label>/,
  );
  assert(label);
  assert(html.includes(`<input id="${label[1]}"`));
  assert.match(html, /role="search" aria-label="Поиск и фильтры коллекции"/);
  assert.match(html, /Найдено <strong>2<\/strong> из 7 на полке/);
  assert.match(html, /role="status" aria-live="polite"/);
  assert.match(html, /Без фильтров/);
  assert.doesNotMatch(html, /Сбросить фильтры|Очистить поиск в коллекции/);
});

test('all four conditions are counted and all changed selects are marked, but sorting is not a condition', () => {
  const html = controls({
    query: 'Драма',
    category: 'Фильм',
    watch: 'watched',
    rating: 'rated',
    sort: 'mine',
  });
  assert.match(html, /Условий: 4/);
  assert.equal((html.match(/<select[^>]+data-active="true"/g) || []).length, 4);
  assert.match(html, /Очистить поиск в коллекции/);
  assert.match(html, /Сбросить фильтры/);
  assert.match(html, /<option value="mine" selected="">/);
});

test('sort-only changes remain resettable without pretending to filter the shelf', () => {
  const html = controls({ sort: 'year' });
  assert.match(html, /Без фильтров/);
  assert.match(html, /Сбросить фильтры/);
  assert.equal((html.match(/<select[^>]+data-active="true"/g) || []).length, 1);
});

test('whitespace is not an active search condition and input remains safely escaped', () => {
  const whitespace = controls({ query: '   ' });
  assert.match(whitespace, /personal-library-query" data-active="false"/);
  assert.match(whitespace, /Без фильтров/);
  assert.match(whitespace, /Очистить поиск в коллекции/);
  const html = controls({ query: '\"><script>alert(1)</script>' });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

test('English controls preserve distinct formats and personal versus community rating', () => {
  const html = controls({ rating: 'unrated' }, true);
  assert.match(html, /Search your collection<\/label>/);
  assert.match(html, /Conditions: 1/);
  assert.match(html, /Found <strong>2<\/strong> of 7 on this shelf/);
  assert.match(html, /value="Аниме-фильм">Anime films/);
  assert.match(html, /value="Аниме-сериал">Anime series/);
  assert.match(html, /value="mine">My rating/);
  assert.match(html, /value="rating">Community rating/);
});
