import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import HomePage from '../../src/components/home/home-page';
import TimeCapsule from '../../src/components/home/time-capsule';
import WeeklyLeaders from '../../src/components/community/weekly-leaders';
import type { User } from '../../src/components/app/app-types';
import type { Film } from '../../src/lib/data';

const noop = () => {};
const user: User = {
  id: 1,
  email: 'viewer@example.test',
  username: 'Киноман',
  role: 'visitor',
  isEditor: false,
  bio: null,
  avatar: null,
  theme: null,
  language: null,
  headerStyle: null,
  headerImage: null,
  avatarFrame: null,
  headerFrame: null,
  profileEffect: null,
  nameEffect: null,
  nameColor: null,
  tileOrder: null,
  xp: 0,
  createdAt: '2026-11-01T00:00:00Z',
};
const makeFilm = (id: number, year = 2020): Film => ({
  id,
  year,
  title: `История ${id}`,
  originalTitle: null,
  description: 'Путешествие в кино.',
  category: 'Фильм',
  genre: 'Драма',
  studio: '',
  mood: null,
  duration: 90,
  episodes: null,
  poster: '/brand/moviemovie-logo.png',
  backdrop: null,
  watchUrl: null,
  director: null,
  country: null,
  featured: false,
  views: 0,
  createdAt: new Date('2026-11-01T00:00:00Z'),
  rating: 8,
  ratingCount: 1,
  ratingDist: { '8': 1 },
});
const snapshot = (): ComponentProps<typeof HomePage>['data'] => ({
  user: null,
  people: [],
  films: [],
  watches: [],
  ratings: [],
  bookmarks: [],
  cineDay: null,
  challenges: [],
  season: null,
  monthlySummary: null,
  onThisDay: [],
  weeklyPulse: null,
  weeklyLeaders: [],
  dailyGame: null,
});
const home = (data = snapshot(), en = false) =>
  renderToStaticMarkup(
    createElement(HomePage, {
      films: data.films,
      data,
      en,
      go: noop,
      roulette: noop,
      auth: noop,
      action: async () => {
        throw new Error('SSR must not trigger an action');
      },
    }),
  );
const leaders = (counts: number[], en = false) =>
  renderToStaticMarkup(
    createElement(WeeklyLeaders, {
      leaders: counts.map((watches, index) => ({
        id: index + 1,
        username: `Зритель ${index + 1}`,
        avatar: null,
        level: 2,
        watches,
      })),
      currentUserId: 2,
      en,
      go: noop,
    }),
  );

test('standalone home renders guest and unavailable-state content without the shell or API actions', () => {
  const html = home();
  assert.match(html, /Кино лучше вместе/);
  assert.match(html, /Вопрос дня пока недоступен/);
  assert.match(html, /weekly-empty/);
  assert.doesNotMatch(html, /time-capsule-banner|capsule-modal|season-pass|otd-section|app-shell/);
  assert.match(home(snapshot(), true), /Movies are better together/);
  assert.match(home(snapshot(), true), /daily question is not available/);
});

test('home retains personal summaries, current challenge limit and completed styling', () => {
  const data = snapshot();
  data.user = user;
  data.onThisDay = [{ icon: '🎬', text: 'Воспоминание зрителя' }];
  data.season = { icon: '🍂', name: 'Киноосень' };
  data.monthlySummary = {
    watches: 3,
    minutes: 125,
    topGenre: 'Драма',
    avgRating: '8.0',
    achievements: 1,
  };
  data.challenges = [0, 1, 2, 3].map((id) => ({
    id,
    current: true,
    completed: id === 0,
    icon: '🎞️',
    title: `Челлендж ${id}`,
    progress: 2,
    target: 1,
  }));
  data.challenges.unshift({ id: 100, current: false, title: 'Архивный челлендж' });
  const html = home(data);
  assert.match(html, /Воспоминание зрителя/);
  assert.match(html, /Киноосень/);
  assert.match(html, /Итоги прошлого месяца/);
  assert.equal((html.match(/class="challenge-pill/g) || []).length, 3);
  assert.match(html, /challenge-pill done/);
  assert.match(html, /width:100%/);
  assert.doesNotMatch(html, /Челлендж 3|Архивный челлендж/);
});

test('fresh discoveries sort a copy by year and limit their shared cards to five', () => {
  const data = snapshot();
  data.films = Array.from({ length: 7 }, (_, index) => makeFilm(index + 1, 2000 + index));
  const before = data.films.map((film) => film.id);
  const html = home(data);
  const fresh = html.slice(html.indexOf('Свежие находки'), html.indexOf('community-section'));
  assert.deepEqual(
    [...fresh.matchAll(/data-movie-id="(\d+)"/g)].map((match) => Number(match[1])),
    [7, 6, 5, 4, 3],
  );
  assert.deepEqual(
    data.films.map((film) => film.id),
    before,
  );
});

test('time capsule remains absent for guests and empty histories and opens no modal during SSR', () => {
  for (const data of [
    snapshot(),
    { ...snapshot(), user },
    {
      ...snapshot(),
      films: [makeFilm(1)],
      watches: [{ id: 1, movieId: 1, watchedAt: '2026-11-01T00:00:00Z' }],
    },
  ]) {
    assert.equal(
      renderToStaticMarkup(createElement(TimeCapsule, { data, go: noop, en: false })),
      '',
    );
  }
  const data = {
    ...snapshot(),
    user,
    films: [makeFilm(1)],
    watches: [{ id: 1, movieId: 1, watchedAt: '2026-11-01T00:00:00Z' }],
  };
  const html = renderToStaticMarkup(createElement(TimeCapsule, { data, go: noop, en: true }));
  assert.match(html, /Time Capsule/);
  assert.match(html, /time-capsule-banner/);
  assert.doesNotMatch(html, /capsule-modal/);
});

test('weekly leaders retain order, real profile links and current-viewer identification', () => {
  const html = leaders([21, 2, 5]);
  assert.deepEqual(
    [...html.matchAll(/href="(\/user\/\d+)"/g)].map((match) => match[1]),
    ['/user/1', '/user/2', '/user/3'],
  );
  assert.match(html, /aria-label="Топ-3 зрителей недели"/);
  assert.match(html, /weekly-leader is-me/);
  assert.match(html, /· Ты/);
  assert.match(html, /aria-label="Место 1"/);
  assert.match(leaders([1], true), /aria-label="Top 3 viewers this week"/);
  assert.match(leaders([], true), /No views in the last 7 days/);
});

test('weekly counts preserve Russian plural forms and English singular/plural', () => {
  const html = leaders([21, 2, 5]);
  assert.match(html, /<small>просмотр<\/small>/);
  assert.match(html, /<small>просмотра<\/small>/);
  assert.match(html, /<small>просмотров<\/small>/);
  const english = leaders([1, 2], true);
  assert.match(english, /<small>view<\/small>/);
  assert.match(english, /<small>views<\/small>/);
});

test('weekly names are escaped and private user fields are not serialized into home', () => {
  const html = renderToStaticMarkup(
    createElement(WeeklyLeaders, {
      leaders: [{ id: 1, username: '<script>bad()</script>', avatar: null, level: 1, watches: 1 }],
      go: noop,
      en: false,
    }),
  );
  assert.match(html, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(home({ ...snapshot(), user }), /viewer@example.test/);
});

test('home modules do not import the application shell, and capsule state has one stable owner', () => {
  for (const path of [
    'src/components/home/home-page.tsx',
    'src/components/home/time-capsule.tsx',
    'src/components/community/weekly-leaders.tsx',
  ]) {
    const source = readFileSync(path, 'utf8');
    assert.doesNotMatch(source, /from\s+['"][^'"]*movie-go-app['"]/);
  }
  const shell = readFileSync('src/components/app/movie-go-app.tsx', 'utf8');
  assert.doesNotMatch(shell, /function (?:HomePage|WeeklyLeaders)\(|capsuleMovie|openTimeCapsule/);
  const homeSource = readFileSync('src/components/home/home-page.tsx', 'utf8');
  assert.match(homeSource, /<TimeCapsule data=\{data\} go=\{go\} en=\{en\} \/>/);
});
