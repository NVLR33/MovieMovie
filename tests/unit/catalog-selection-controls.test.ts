import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CatalogActiveFilters } from '../../src/components/catalog/catalog-discovery';
import { CatalogLensFields } from '../../src/components/catalog/catalog-explorer';
import {
  parseCatalogOptions,
  type CatalogOptions,
} from '../../src/lib/catalog-filter';

const defaults = () => parseCatalogOptions({ get: () => null });
const chips = (patch: Partial<CatalogOptions>, en = false) =>
  renderToStaticMarkup(
    createElement(CatalogActiveFilters, {
      options: { ...defaults(), ...patch },
      en,
      onRemove() {},
      onReset() {},
    }),
  );

test('default catalog selection has no redundant chip group or reset control', () => {
  assert.equal(chips({}), '');
  assert.equal(chips({ query: '  ' }), '');
});

test('active selection retains individually named removals, count and one full reset', () => {
  const html = chips({
    category: 'Фильм',
    genre: 'Драма',
    query: '  История  ',
    sort: 'rating',
  });
  assert.match(html, /aria-label="Выбранные фильтры"/);
  assert.match(html, /Выбрано.*4/);
  for (const label of [
    'Поиск — История',
    'Тип — Фильмы',
    'Жанр — Драма',
    'Порядок — По рейтингу',
  ])
    assert(html.includes(`aria-label="Снять фильтр: ${label}"`), label);
  assert.equal((html.match(/class="catalog-reset-all"/g) || []).length, 1);
});

test('selection labels remain localized and safely render arbitrary custom values as text', () => {
  const html = chips(
    { studio: '<script>bad()</script>', country: 'Япония' },
    true,
  );
  assert.match(html, /aria-label="Active filters"/);
  assert.match(html, /Remove filter: Studio/);
  assert.match(html, /Clear filters/);
  assert.match(html, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test('native lens fields expose selection markers only for nondefault values', () => {
  const render = (patch: Partial<CatalogOptions>) =>
    renderToStaticMarkup(
      createElement(CatalogLensFields, {
        films: [],
        options: { ...defaults(), ...patch },
        en: false,
        onChange() {},
      }),
    );
  assert.equal(
    (render({}).match(/data-filter-active="false"/g) || []).length,
    4,
  );
  const html = render({
    runtime: 'short',
    era: 'before1990',
    country: 'Россия',
    trailer: 'yes',
  });
  assert.equal((html.match(/data-filter-active="true"/g) || []).length, 4);
  assert.match(html, /<option selected="">Россия<\/option>/);
});
