import { VIEWING_EMOTIONS, type ViewingEmotion } from './movie-impressions';
import {
  parseCatalogLenses,
  matchesCatalogLenses,
  catalogFeatureMinutes,
  type CatalogLensOptions,
} from './catalog-lenses';
import {
  matchesCatalogMood,
  parseCatalogMood,
  type CatalogMood,
} from './catalog-moods';
import { MATERIAL_CATEGORIES } from './material-ranking';
type CatalogMaterial = {
  id: number;
  title: string;
  originalTitle?: string | null;
  description: string;
  category: string;
  genre: string;
  studio?: string | null;
  director?: string | null;
  cast?: string | null;
  mood?: string | null;
  emotionVotes?: Partial<Record<ViewingEmotion, number>>;
  year: number;
  rating: number;
  views: number | null;
  duration?: number;
  country?: string | null;
  trailerUrl?: string | null;
  ratingCount?: number;
};
export const catalogTokens = (value?: string | null) =>
  (value || '')
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);
export type CatalogOptions = CatalogLensOptions & {
  query: string;
  category: string;
  genre: string;
  studio: string;
  year: string;
  sort: string;
  minRating: string;
  watchFilter: string;
  mood: CatalogMood;
  emotion: ViewingEmotion | 'all';
};
export function parseCatalogOptions(
  params: { get(key: string): string | null },
  search = '',
): CatalogOptions {
  const year = params.get('year') || '';
  const sort = params.get('sort') || '';
  const minRating = params.get('minRating') || '';
  const watchFilter = params.get('watch') || '';
  return {
    ...parseCatalogLenses(params),
    query: (params.get('search') || search).trim(),
    category:
      MATERIAL_CATEGORIES.find(
        (category) => category === params.get('category'),
      ) || 'Все',
    genre: params.get('genre')?.trim() || 'Все жанры',
    studio: params.get('studio')?.trim() || 'Все студии',
    year:
      year === 'before1960' ||
      (/^\d{4}$/.test(year) && Number(year) >= 1888 && Number(year) <= 2100)
        ? year
        : 'Любой год',
    sort: ['popular', 'rating', 'new', 'old', 'title', 'duration'].includes(
      sort,
    )
      ? sort
      : 'popular',
    minRating: ['0', '7', '8', '9'].includes(minRating) ? minRating : '0',
    watchFilter: ['watched', 'unwatched'].includes(watchFilter)
      ? watchFilter
      : 'all',
    mood: parseCatalogMood(params.get('mood')),
    emotion: VIEWING_EMOTIONS.find(item => item.id === params.get('emotion'))?.id ?? 'all',
  };
}
export function filterCatalog<T extends CatalogMaterial>(
  films: readonly T[],
  options: CatalogOptions,
  watchedIds: ReadonlySet<number>,
) {
  const { category, genre, studio, year, sort, minRating, watchFilter, mood } =
    options;
  const query = options.query.trim().toLocaleLowerCase();
  return films
    .filter(
      (film) =>
        matchesCatalogLenses(film, options) &&
        matchesCatalogMood(film, mood) &&
        (options.emotion === 'all' || (film.emotionVotes?.[options.emotion] ?? 0) > 0) &&
        (!query ||
          [
            film.title,
            film.originalTitle,
            film.genre,
            film.director,
            film.description,
            film.category,
            film.studio,
            film.cast,
          ]
            .filter(Boolean)
            .join(' ')
            .toLocaleLowerCase()
            .includes(query)) &&
        (category === 'Все' || film.category === category) &&
        (genre === 'Все жанры' ||
          catalogTokens(film.genre).some(
            (token) => token.toLocaleLowerCase() === genre.toLocaleLowerCase(),
          )) &&
        (studio === 'Все студии' ||
          catalogTokens(film.studio).some(
            (token) => token.toLocaleLowerCase() === studio.toLocaleLowerCase(),
          )) &&
        (year === 'Любой год' ||
          (year === 'before1960'
            ? film.year >= 1888 && film.year < 1960
            : String(film.year) === year)) &&
        film.rating >= Number(minRating) &&
        (!Number(minRating) || film.ratingCount !== 0) &&
        (watchFilter === 'all' ||
          (watchFilter === 'watched'
            ? watchedIds.has(film.id)
            : !watchedIds.has(film.id))),
    )
    .sort(
      (a, b) =>
        (sort === 'title'
          ? a.title.localeCompare(b.title, 'ru')
          : sort === 'duration'
            ? (catalogFeatureMinutes(a) ?? Infinity) -
              (catalogFeatureMinutes(b) ?? Infinity)
            : sort === 'rating'
              ? b.rating - a.rating
              : sort === 'new'
                ? b.year - a.year
                : sort === 'old'
                  ? a.year - b.year
                  : (b.views || 0) - (a.views || 0)) || a.id - b.id,
    );
}

/** Disjunctive genre facets: retain every other filter, count each title once per token. */
export function catalogGenreCounts<T extends CatalogMaterial>(
  films: readonly T[],
  options: CatalogOptions,
  watchedIds: ReadonlySet<number>,
) {
  const matches = filterCatalog(
    films,
    { ...options, genre: 'Все жанры' },
    watchedIds,
  );
  const counts = new Map<string, number>();
  for (const film of matches) {
    for (const genre of new Set(
      catalogTokens(film.genre).map((token) => token.toLocaleLowerCase()),
    )) {
      counts.set(genre, (counts.get(genre) ?? 0) + 1);
    }
  }
  return { total: matches.length, counts };
}

/** A shareable canonical URL: omit defaults, retain precise existing filter names. */
export function catalogQuery(options: CatalogOptions): string {
  const defaults = parseCatalogOptions({ get: () => null });
  const params = new URLSearchParams();
  for (const key of Object.keys(defaults) as (keyof CatalogOptions)[]) {
    if (options[key] !== defaults[key])
      params.set(
        key === 'query' ? 'search' : key === 'watchFilter' ? 'watch' : key,
        options[key],
      );
  }
  return params.toString();
}

/** Category counts ignore only the current category; all other constraints remain. */
export function catalogCategoryCounts<T extends CatalogMaterial>(
  films: readonly T[],
  options: CatalogOptions,
  watchedIds: ReadonlySet<number>,
) {
  const matches = filterCatalog(
    films,
    { ...options, category: "Все" },
    watchedIds,
  );
  const counts = new Map<string, number>([["Все", matches.length]]);
  for (const film of matches)
    counts.set(film.category, (counts.get(film.category) ?? 0) + 1);
  return counts;
}
