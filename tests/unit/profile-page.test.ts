import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Gate from '../../src/components/shared/auth-gate';
import type { Film } from '../../src/lib/data';
import { MATERIAL_CATEGORIES } from '../../src/lib/material-categories';
import { profileStatistics } from '../../src/lib/profile-statistics';
import { titleFor } from '../../src/lib/profile-title';
import { progressionTitle, titleCollection, resolveUserTitle } from '../../src/lib/user-titles';

const film = (id: number, category = 'Фильм', extra: Partial<Film> = {}): Film => ({
  id,
  title: `Фильм ${id}`,
  originalTitle: null,
  description: 'История.',
  category,
  genre: 'Драма',
  studio: '',
  mood: null,
  year: 2020,
  duration: 90,
  episodes: null,
  poster: '',
  backdrop: null,
  watchUrl: null,
  director: null,
  country: null,
  featured: false,
  views: 0,
  createdAt: new Date('2026-11-01T00:00:00Z'),
  rating: 0,
  ratingCount: 0,
  ratingDist: {},
  ...extra,
});
const watch = (id: number, movieId = id) => ({ id, movieId, watchedAt: '2026-11-01T00:00:00Z' });

test('profile statistics keep neutral empty values and the material editor category order', () => {
  const stats = profileStatistics({ films: [], watches: [], ratings: [] });
  assert.equal(stats.minutes, 0);
  assert.equal(stats.tabMins, 0);
  assert.equal(stats.tabAvgRating, '—');
  assert.equal(stats.tabTopGenre, '—');
  assert.deepEqual(
    stats.categoryCounts.map((item) => item.name),
    MATERIAL_CATEGORIES.slice(1),
  );
  assert(stats.categoryCounts.every((item) => item.count === 0 && item.mins === 0));
});

test('profile keeps repeat watch events and excludes missing titles without duplicating ratings', () => {
  const stats = profileStatistics({
    films: [film(1)],
    watches: [watch(1), watch(2, 1), watch(3, 999)],
    ratings: [
      { id: 1, movieId: 1, value: 7.5 },
      { id: 2, movieId: 999, value: 10 },
    ],
  });
  assert.deepEqual(
    stats.watched.map((item) => item.id),
    [1, 2],
  );
  assert.equal(stats.minutes, 180);
  assert.equal(new Set(stats.watched.map((item) => item.movieId)).size, 1);
  assert.equal(stats.tabRatings.length, 1);
  assert.equal(stats.tabAvgRating, '7.5');
  assert.equal(stats.categoryCounts[0].count, 2);
});

test('episodic durations preserve existing series/anime handling and missing episode fallback', () => {
  const films = [
    film(1),
    film(2, 'Сериал', { duration: 45, episodes: 10 }),
    film(3, 'Мультсериал', { duration: 20, episodes: 5 }),
    film(4, 'Аниме-сериал', { duration: 24, episodes: null }),
    film(5, 'Аниме-фильм', { duration: 100, episodes: 5 }),
  ];
  const stats = profileStatistics({
    films,
    watches: films.map((item) => watch(item.id)),
    ratings: [],
  });
  assert.equal(stats.minutes, 90 + 450 + 100 + 24 + 100);
  assert.deepEqual(
    stats.categoryCounts.map((item) => item.mins),
    [90, 450, 0, 100, 24, 100],
  );
});

test('statistic tabs group anime and cartoons ahead of the generic series category', () => {
  const films = MATERIAL_CATEGORIES.slice(1).map((category, index) => film(index + 1, category));
  const data = { films, watches: films.map((item) => watch(item.id)), ratings: [] };
  assert.deepEqual(
    profileStatistics(data, 'movie').tabData.map((item) => item.movieId),
    [1],
  );
  assert.deepEqual(
    profileStatistics(data, 'tv').tabData.map((item) => item.movieId),
    [2],
  );
  assert.deepEqual(
    profileStatistics(data, 'cartoon').tabData.map((item) => item.movieId),
    [3, 4],
  );
  assert.deepEqual(
    profileStatistics(data, 'anime').tabData.map((item) => item.movieId),
    [5, 6],
  );
  assert.equal(profileStatistics(data).tabData.length, 6);
});

test('tab averages and genre frequency use only the selected watched titles', () => {
  const data = {
    films: [
      film(1, 'Фильм', { genre: 'Детектив, Драма' }),
      film(2, 'Сериал', { genre: 'Комедия' }),
      film(3, 'Фильм', { genre: 'Драма' }),
    ],
    watches: [watch(1), watch(2), watch(3)],
    ratings: [
      { id: 1, movieId: 1, value: 7 },
      { id: 2, movieId: 2, value: 10 },
      { id: 3, movieId: 3, value: 8 },
    ],
  };
  assert.equal(profileStatistics(data, 'movie').tabAvgRating, '7.5');
  assert.equal(profileStatistics(data, 'movie').tabTopGenre, 'Драма');
  assert.equal(profileStatistics(data, 'tv').tabAvgRating, '10.0');
  assert.equal(profileStatistics(data, 'tv').tabTopGenre, 'Комедия');
  assert.equal(profileStatistics(data, 'anime').tabAvgRating, '—');
});

test('profile calculations never mutate their input and independent snapshots stay independent', () => {
  const data = {
    films: [film(1)],
    watches: [watch(1)],
    ratings: [{ id: 1, movieId: 1, value: 8 }],
  };
  const before = JSON.stringify(data);
  Object.freeze(data.films[0]);
  Object.freeze(data.watches[0]);
  Object.freeze(data.ratings[0]);
  Object.freeze(data.films);
  Object.freeze(data.watches);
  Object.freeze(data.ratings);
  Object.freeze(data);
  assert.equal(profileStatistics(data).tabAvgRating, '8.0');
  assert.equal(profileStatistics({ films: [], watches: [], ratings: [] }).watched.length, 0);
  assert.equal(profileStatistics(data).watched.length, 1);
  assert.equal(JSON.stringify(data), before);
});

test('shared title label preserves guest, selected title and legacy progression fallback', () => {
  assert.equal(titleFor(null, 10), 'Гость');
  for (const count of [0, 5, 50, 500]) {
    assert.equal(titleFor({}, count), progressionTitle(count));
    assert.equal(titleFor({ displayTitle: null }, count), progressionTitle(count));
  }
  const collection = titleCollection(
    { watches: 5, marvel: 0, marvelTotal: 0, festival: 0, spoilers: 0 },
    [],
    'seeker',
  );
  const selected = resolveUserTitle(collection.options, 'seeker');
  assert(selected);
  assert.equal(titleFor({ displayTitle: selected }, 0), selected.name);
});

test('shared auth gate is accessible, safely escaped and does not run authentication during SSR', () => {
  let calls = 0;
  const html = renderToStaticMarkup(
    createElement(Gate, {
      title: '<script>Private diary</script>',
      description: 'Войди, чтобы сохранить историю.',
      auth: () => {
        calls++;
      },
    }),
  );
  assert.match(html, /<h1>&lt;script&gt;Private diary&lt;\/script&gt;<\/h1>/);
  assert.match(html, /Войти или зарегистрироваться/);
  assert.doesNotMatch(html, /<script>/);
  assert.equal(calls, 0);
});

test('profile page owns local state without importing the shell or moving account providers', () => {
  const source = readFileSync('src/components/profile/profile-page.tsx', 'utf8');
  assert.doesNotMatch(source, /from\s+['"][^'"]*movie-go-app['"]/);
  assert.match(source, /const \[statTab, setStatTab\] = useState\('all'\)/);
  assert.match(source, /const \[profileSection, setProfileSection\]/);
  assert.match(source, /profileSection === 'diary'/);
  const shell = readFileSync('src/components/app/movie-go-app.tsx', 'utf8');
  assert.doesNotMatch(shell, /function (?:Profile|Gate)\(/);
  assert.match(
    shell,
    /key=\{`\$\{data.user\?\.id \|\| 'guest'\}:\$\{searchParams.get\('section'\) \|\| ''\}`\}/,
  );
  assert.match(shell, /<AccountMethodsProvider/);
  assert.match(shell, /<BirthdayProvider/);
  assert.match(shell, /<SitePremiereProvider/);
  const statistics = readFileSync('src/lib/profile-statistics.ts', 'utf8');
  assert.doesNotMatch(statistics, /from\s+['"][^'"]*components\//);
});
