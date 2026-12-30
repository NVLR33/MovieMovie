import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Film } from '../../src/lib/data';
import FilmGrid, { FilmCard } from '../../src/components/movie/film-grid';
import { CollectionProvider } from '../../src/components/shared/collection-context';

const makeFilm = (id: number): Film => ({
  id,
  title: `Фильм ${id}`,
  originalTitle: null,
  description: 'История выбора.',
  category: 'Фильм',
  genre: 'Драма',
  studio: 'Студия',
  mood: null,
  year: 2020,
  duration: 90,
  episodes: null,
  poster: '/brand/moviemovie-logo.png',
  backdrop: null,
  watchUrl: null,
  director: null,
  country: null,
  featured: false,
  views: 0,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  rating: 8,
  ratingCount: 1,
  ratingDist: { '8': 1 },
});
const go = () => {};
const film = makeFilm(1);
const card = (extra: Partial<Parameters<typeof FilmCard>[0]> = {}) =>
  createElement(FilmCard, { film, go, ...extra });
const withCollection = (watched: number[], favorites: number[], child = card()) =>
  createElement(CollectionProvider, {
    watchedIds: new Set(watched),
    favoriteIds: new Set(favorites),
    toggleFavorite: () => {},
    isAuthenticated: true,
  }, child);

test('standalone cards retain guest defaults without importing or mounting the app shell', () => {
  const html = renderToStaticMarkup(card());
  assert.match(html, /data-movie-id="1"/);
  assert.match(html, /aria-label="Добавить в любимое"/);
  assert.match(html, /aria-pressed="false"/);
  assert.doesNotMatch(html, /card-watched-badge|is-favorite/);
});

test('cards consume the shared collection snapshot and explicit watched values take precedence', () => {
  const html = renderToStaticMarkup(withCollection([1], [1]));
  assert.match(html, /card-watched-badge/);
  assert.match(html, /aria-label="Убрать из любимого"/);
  assert.match(html, /aria-pressed="true"/);
  assert.doesNotMatch(
    renderToStaticMarkup(withCollection([1], [1], card({ watched: false }))),
    /card-watched-badge/,
  );
  assert.match(
    renderToStaticMarkup(withCollection([], [], card({ watched: true }))),
    /card-watched-badge/,
  );
});

test('clean cards omit collection actions without hiding the title or poster', () => {
  const html = renderToStaticMarkup(withCollection([1], [1], card({ clean: true })));
  assert.match(html, /Фильм 1/);
  assert.match(html, /material-cover/);
  assert.doesNotMatch(html, /card-favorite-btn|card-watched-badge|card-tags/);
});

test('a new collection provider does not inherit another user or guest snapshot', () => {
  renderToStaticMarkup(withCollection([1], [1]));
  const next = renderToStaticMarkup(withCollection([], []));
  assert.doesNotMatch(next, /card-watched-badge|is-favorite/);
  assert.match(next, /aria-pressed="false"/);
});

test('the extracted grid keeps layout selection, card identities and keyboard shelf semantics', () => {
  const films = [film, makeFilm(2)];
  const html = renderToStaticMarkup(
    createElement(FilmGrid, {
      films,
      go,
      selectable: true,
      layout: 'shelf',
      watchedIds: new Set([2]),
    }),
  );
  assert.match(html, /material-view-shelf/);
  assert.match(html, /role="region" aria-label="Кинополка"/);
  assert.match(html, /aria-label="Листать кинополку назад"/);
  assert.equal((html.match(/data-movie-id=/g) || []).length, 2);
  assert.equal((html.match(/card-watched-badge/g) || []).length, 1);
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(FilmGrid, { films, go, selectable: false, layout: 'list' })),
    /material-view-list/,
  );
});

test('catalogue and reusable cards have no reverse dependency on the application composition module', () => {
  for (const path of [
    'src/components/catalog/catalog-page.tsx',
    'src/components/movie/film-grid.tsx',
    'src/components/shared/collection-context.tsx',
  ]) {
    const source = readFileSync(path, 'utf8');
    assert.doesNotMatch(source, /from\s+['"][^'"]*(?:movie-go-app|app-types)['"]/);
  }
  const shell = readFileSync('src/components/app/movie-go-app.tsx', 'utf8');
  assert.doesNotMatch(shell, /function (?:Catalog|FilmCard|FilmGrid)\(/);
  assert.match(shell, /from ['"]\.\.\/catalog\/catalog-page['"]/);
  assert.match(shell, /<CollectionProvider/);
});


test('personal shelves opt into the shared view while home and related titles keep their fixed cards', () => {
  const shell = readFileSync('src/components/app/movie-go-app.tsx', 'utf8');
  assert.match(shell, /renderGrid=\{items=>\s*<FilmGrid[^>]+\bselectable\b/);
  for (const mode of ['cards', 'compact', 'list'] as const) {
    const html = renderToStaticMarkup(createElement(FilmGrid, { films: [film], go, selectable: true, layout: mode }));
    assert.match(html, new RegExp(`material-view-${mode}`));
    assert.match(html, /data-movie-id="1"/);
  }
  const fixed = renderToStaticMarkup(createElement(FilmGrid, { films: [film], go }));
  assert.match(fixed, /material-view-cards/);
  for (const path of ['src/components/home/home-page.tsx', 'src/components/movie/movie-detail-page.tsx']) {
    assert.doesNotMatch(readFileSync(path, 'utf8'), /<FilmGrid[^>]*\bselectable\b/);
  }
});
