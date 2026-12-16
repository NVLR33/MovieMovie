import { VIEWING_EMOTIONS } from '../../src/lib/movie-impressions';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  catalogTokens,
  catalogQuery,
  filterCatalog,
  parseCatalogOptions,
  catalogGenreCounts,
  catalogCategoryCounts,
} from '../../src/lib/catalog-filter';
const defaults = parseCatalogOptions(new URLSearchParams());
const films = [
  {
    id: 1,
    title: 'Alpha',
    originalTitle: 'Первый',
    description: 'Космос',
    category: 'Фильм',
    genre: 'Драма, Детектив',
    studio: 'Studio A, Studio B',
    director: 'Автор',
    cast: 'Актёр',
    year: 1959,
    rating: 8,
    views: 1,
    mood: 'cry',
  },
  {
    id: 2,
    title: 'Beta',
    description: '',
    category: 'Сериал',
    genre: 'Мелодрама',
    studio: 'Studio B',
    year: 1960,
    rating: 7,
    views: 2,
  },
  {
    id: 3,
    title: 'Gamma',
    description: '',
    category: 'Фильм',
    genre: 'Триллер',
    studio: 'Studio C',
    year: 2020,
    rating: 9,
    views: 3,
    mood: 'fast-paced',
  },
];
const watched = new Set([1]);
const ids = (patch: Partial<typeof defaults>) =>
  filterCatalog(films, { ...defaults, ...patch }, watched).map((f) => f.id);
test('catalog search covers title, original title, description, cast, director and trims whitespace', () => {
  for (const query of [' ALPHA ', 'Первый', 'Космос', 'Актёр', 'Автор'])
    assert.deepEqual(ids({ query }), [1]);
  assert.deepEqual(ids({ query: 'нет такого' }), []);
});
test('genre and multi-studio filters use complete trimmed tokens, not substrings', () => {
  assert.deepEqual(catalogTokens(' A, B , '), ['A', 'B']);
  assert.deepEqual(ids({ genre: 'Драма' }), [1]);
  assert.deepEqual(ids({ genre: 'мелодрама' }), [2]);
  assert.deepEqual(ids({ studio: 'Studio B' }), [2, 1]);
});
test('every precise filter intersects correctly including 1960 boundary, rating, watch status and mood', () => {
  assert.deepEqual(ids({ category: 'Фильм' }), [3, 1]);
  assert.deepEqual(ids({ year: 'before1960' }), [1]);
  assert.deepEqual(ids({ year: '1960' }), [2]);
  assert.deepEqual(ids({ minRating: '8' }), [3, 1]);
  assert.deepEqual(ids({ minRating: '9' }), [3]);
  assert.deepEqual(ids({ watchFilter: 'watched' }), [1]);
  assert.deepEqual(ids({ watchFilter: 'unwatched' }), [3, 2]);
  assert.deepEqual(
    ids({
      studio: 'Studio B',
      genre: 'Драма',
      mood: 'tears',
      minRating: '8',
      year: '1959',
      category: 'Фильм',
      watchFilter: 'watched',
    }),
    [1],
  );
  assert.deepEqual(ids({ mood: 'night' }), []);
});
test('all four sort orders are deterministic and do not mutate source', () => {
  const before = structuredClone(films);
  assert.deepEqual(ids({ sort: 'popular' }), [3, 2, 1]);
  assert.deepEqual(ids({ sort: 'rating' }), [3, 1, 2]);
  assert.deepEqual(ids({ sort: 'new' }), [3, 2, 1]);
  assert.deepEqual(ids({ sort: 'old' }), [1, 2, 3]);
  assert.deepEqual(films, before);
});
test('catalog URL state is validated and all supported controls can be linked directly', () => {
  assert.deepEqual(
    parseCatalogOptions(
      new URLSearchParams(
        'category=invalid&sort=bad&year=9999&watch=bad&minRating=NaN&mood=bad',
      ),
    ),
    defaults,
  );
  const state = parseCatalogOptions(
    new URLSearchParams(
      'category=Фильм&studio=Studio+B&genre=Драма&year=before1960&sort=old&watch=watched&minRating=8&mood=cry&search=Alpha',
    ),
  );
  assert.deepEqual(state, {
    ...defaults,
    category: 'Фильм',
    studio: 'Studio B',
    genre: 'Драма',
    year: 'before1960',
    sort: 'old',
    watchFilter: 'watched',
    minRating: '8',
    mood: 'tears',
    query: 'Alpha',
  });
});

test('genre tile counts honor other conditions but do not restrict alternate genres', () => {
  const counts = catalogGenreCounts(
    films,
    { ...defaults, genre: 'Триллер', category: 'Фильм' },
    watched,
  );
  assert.equal(counts.total, 2);
  assert.equal(counts.counts.get('драма'), 1);
  assert.equal(counts.counts.get('детектив'), 1);
  assert.equal(counts.counts.get('триллер'), 1);
  assert.equal(counts.counts.get('мелодрама') ?? 0, 0);
  assert.deepEqual(
    counts,
    catalogGenreCounts(films, { ...defaults, category: 'Фильм' }, watched),
  );
});
test('genre counts handle search, editorial mood, studio, year, rating and watch intersection', () => {
  const counts = catalogGenreCounts(
    films,
    {
      ...defaults,
      query: 'Автор',
      mood: 'tears',
      studio: 'Studio A',
      year: 'before1960',
      minRating: '8',
      watchFilter: 'watched',
    },
    watched,
  );
  assert.equal(counts.total, 1);
  assert.equal(counts.counts.get('драма'), 1);
  assert.equal(counts.counts.get('триллер') ?? 0, 0);
  const empty = catalogGenreCounts(
    films,
    { ...defaults, query: 'not in this catalog' },
    watched,
  );
  assert.equal(empty.total, 0);
  assert.equal(empty.counts.size, 0);
});
test('genre facets count each title once, case-insensitively and by exact token', () => {
  const counts = catalogGenreCounts(
    [{ ...films[0], genre: ' Драма, ДРАМА, Мелодрама, , Детектив ' }],
    defaults,
    watched,
  );
  assert.equal(counts.total, 1);
  assert.equal(counts.counts.get('драма'), 1);
  assert.equal(counts.counts.get('мелодрама'), 1);
  assert.equal(counts.counts.get('детектив'), 1);
  assert.equal(counts.counts.size, 3);
});

test('runtime lenses include boundaries but never treat an episode as a whole series', () => {
  const pool = [90, 91, 150, 151, 0, NaN].map((duration, i) => ({
    ...films[0],
    id: i + 1,
    duration,
  }));
  pool.push(
    { ...pool[0], id: 7, category: 'Сериал' },
    { ...pool[0], id: 8, category: 'Аниме-сериал' },
    { ...pool[0], id: 9, category: 'Аниме-фильм' },
  );
  const select = (runtime: typeof defaults.runtime) =>
    filterCatalog(pool, { ...defaults, runtime }, watched).map((f) => f.id);
  assert.deepEqual(select('short'), [1, 9]);
  assert.deepEqual(select('standard'), [2, 3]);
  assert.deepEqual(select('long'), [4]);
  assert.equal(select('all').length, 9);
});
test('era lenses respect decade boundaries and exclude unknown years', () => {
  const pool = [
    0, 1887, 1888, 1989, 1990, 1999, 2000, 2009, 2010, 2019, 2020, 2029, 2030,
  ].map((year, i) => ({ ...films[0], id: i, year }));
  for (const [era, expected] of [
    ['before1990', [2, 3]],
    ['1990s', [4, 5]],
    ['2000s', [6, 7]],
    ['2010s', [8, 9]],
    ['2020s', [10, 11]],
  ] as const)
    assert.deepEqual(
      filterCatalog(pool, { ...defaults, era }, watched).map((f) => f.id),
      expected,
    );
});
test('country uses exact comma-separated tokens and trailer lenses reject unsafe sources', () => {
  const pool = [
    {
      ...films[0],
      country: ' Япония, США ',
      trailerUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    },
    { ...films[1], country: 'США', trailerUrl: 'javascript:alert(1)' },
    { ...films[2], country: 'Япония', trailerUrl: null },
  ];
  assert.deepEqual(
    filterCatalog(pool, { ...defaults, country: 'сша' }, watched).map(
      (f) => f.id,
    ),
    [2, 1],
  );
  assert.equal(
    filterCatalog(pool, { ...defaults, country: 'СШ' }, watched).length,
    0,
  );
  assert.deepEqual(
    filterCatalog(
      pool,
      { ...defaults, country: 'Япония', trailer: 'yes' },
      watched,
    ).map((f) => f.id),
    [1],
  );
});
test('new lenses intersect existing search, ratings, watch state and genre counts', () => {
  const pool = films.map((f) => ({ ...f, duration: 90, country: 'Россия' }));
  const state = {
    ...defaults,
    runtime: 'short' as const,
    era: 'before1990' as const,
    country: 'Россия',
    minRating: '8',
    watchFilter: 'watched',
    query: 'Автор',
  };
  assert.deepEqual(
    filterCatalog(pool, state, watched).map((f) => f.id),
    [1],
  );
  assert.equal(catalogGenreCounts(pool, state, watched).counts.get('драма'), 1);
  assert.equal(
    filterCatalog(pool, { ...state, era: '2020s' }, watched).length,
    0,
  );
  assert.equal(
    filterCatalog([{ ...pool[0], ratingCount: 0 }], state, watched).length,
    0,
  );
});
test('title and feature-runtime sorts are deterministic, unknown and episodic lengths sort last', () => {
  const pool = [
    { ...films[2], duration: 151 },
    { ...films[1], duration: 10 },
    { ...films[0], duration: 90 },
    { ...films[0], id: 4, duration: 0 },
    { ...films[0], id: 5, duration: 90 },
  ];
  assert.deepEqual(
    filterCatalog(pool, { ...defaults, sort: 'duration' }, watched).map(
      (f) => f.id,
    ),
    [1, 5, 3, 2, 4],
  );
  assert.deepEqual(
    filterCatalog(pool, { ...defaults, sort: 'title' }, watched).map(
      (f) => f.id,
    ),
    [1, 4, 5, 2, 3],
  );
});

test('share URLs round-trip all filters and omit defaults without losing unicode or punctuation', () => {
  const state = {
    ...defaults,
    query: 'Кино & я?',
    category: 'Фильм',
    genre: 'Драма',
    studio: 'A & B',
    year: '1989',
    sort: 'duration',
    minRating: '8',
    watchFilter: 'unwatched',
    mood: 'tears' as const,
    emotion: 'moved' as const,
    runtime: 'short' as const,
    era: 'before1990' as const,
    country: 'США',
    trailer: 'yes' as const,
  };
  assert.equal(catalogQuery(defaults), '');
  assert.deepEqual(
    parseCatalogOptions(new URLSearchParams(catalogQuery(state))),
    state,
  );
  assert.deepEqual(
    parseCatalogOptions(
      new URLSearchParams('runtime=bad&era=bad&trailer=no&country=+'),
    ),
    defaults,
  );
});


test('viewer mood tags use actual public votes, combine with filters, and validate URLs', () => {
  const films = [
    { id: 1, title: 'One', description: '', category: 'Фильм', genre: 'Драма', year: 2020, rating: 7, views: 0, emotionVotes: { joy: 2 } },
    { id: 2, title: 'Two', description: '', category: 'Сериал', genre: 'Комедия', year: 2021, rating: 8, views: 0, emotionVotes: { joy: 1, calm: 1 } },
    { id: 3, title: 'Three', description: '', category: 'Фильм', genre: 'Комедия', year: 2020, rating: 9, views: 0 },
  ];
  const options = parseCatalogOptions(new URLSearchParams('emotion=joy&category=Фильм'));
  assert.deepEqual(filterCatalog(films, options, new Set()).map(f => f.id), [1]);
  assert.equal(parseCatalogOptions(new URLSearchParams('emotion=unknown')).emotion, 'all');
  assert.deepEqual(filterCatalog(films, { ...defaults, emotion: 'calm' }, new Set()).map(f => f.id), [2]);
});

test('every rating impression finds the same public tag without guessing from editorial mood or genre', () => {
  const tagged = VIEWING_EMOTIONS.map((emotion, index) => ({
    id: index + 1, title: emotion.label, description: '', category: 'Фильм',
    genre: 'Комедия', mood: 'night', year: 2020, rating: 8, views: 0,
    emotionVotes: { [emotion.id]: 1 },
  }));
  const untagged = { ...tagged[0], id: 99, emotionVotes: {} };
  for (const emotion of VIEWING_EMOTIONS) {
    const options = parseCatalogOptions(new URLSearchParams(`emotion=${emotion.id}`));
    assert.deepEqual(filterCatalog([...tagged, untagged], options, new Set()).map(f => f.title), [emotion.label]);
    assert.equal(parseCatalogOptions(new URLSearchParams(catalogQuery(options))).emotion, emotion.id);
  }
  assert.equal(filterCatalog([...tagged, untagged], defaults, new Set()).length, 9);
});

test("category facets ignore selected category but retain search, genre and watch status", () => {
  const all = catalogCategoryCounts(
    films,
    { ...defaults, category: "Сериал" },
    new Set(),
  );
  assert.equal(all.get("Все"), films.length);
  assert.equal(
    all.get("Фильм"),
    films.filter((f) => f.category === "Фильм").length,
  );
  const searched = catalogCategoryCounts(
    films,
    { ...defaults, query: "Alpha", category: "Сериал" },
    new Set(),
  );
  assert.equal(searched.get("Фильм"), 1);
  assert.equal(searched.get("Сериал") ?? 0, 0);
  assert.equal(
    catalogCategoryCounts(
      films,
      { ...defaults, genre: "Детектив", watchFilter: "unwatched" },
      new Set([1]),
    ).get("Все"),
    0,
  );
  assert.equal(catalogCategoryCounts([], defaults, new Set()).get("Все"), 0);
});
