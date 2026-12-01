import { trailerSource } from './trailers';

export const CATALOG_RUNTIME = [
  { id: 'all', ru: 'Любая длительность', en: 'Any runtime' },
  { id: 'short', ru: 'До 90 минут', en: 'Up to 90 minutes' },
  { id: 'standard', ru: '91–150 минут', en: '91–150 minutes' },
  { id: 'long', ru: 'Больше 150 минут', en: 'Over 150 minutes' },
] as const;
export const CATALOG_ERAS = [
  { id: 'all', ru: 'Любая эпоха', en: 'Any era' },
  { id: 'before1990', ru: 'До 1990 года', en: 'Before 1990' },
  { id: '1990s', ru: '1990-е', en: '1990s' },
  { id: '2000s', ru: '2000-е', en: '2000s' },
  { id: '2010s', ru: '2010-е', en: '2010s' },
  { id: '2020s', ru: '2020-е', en: '2020s' },
] as const;
export type CatalogLensOptions = {
  runtime: (typeof CATALOG_RUNTIME)[number]['id'];
  era: (typeof CATALOG_ERAS)[number]['id'];
  country: string;
  trailer: 'all' | 'yes';
};
export const DEFAULT_CATALOG_LENSES: CatalogLensOptions = {
  runtime: 'all',
  era: 'all',
  country: 'all',
  trailer: 'all',
};
export function parseCatalogLenses(params: {
  get(key: string): string | null;
}): CatalogLensOptions {
  return {
    runtime:
      CATALOG_RUNTIME.find((item) => item.id === params.get('runtime'))?.id ||
      'all',
    era:
      CATALOG_ERAS.find((item) => item.id === params.get('era'))?.id || 'all',
    country: params.get('country')?.trim().slice(0, 100) || 'all',
    trailer: params.get('trailer') === 'yes' ? 'yes' : 'all',
  };
}
const featureFormats = new Set(['Фильм', 'Мультфильм', 'Аниме-фильм']);
export type CatalogLensMaterial = {
  category: string;
  year: number;
  duration?: number;
  country?: string | null;
  trailerUrl?: string | null;
};
export function catalogFeatureMinutes(
  film: CatalogLensMaterial,
): number | null {
  return featureFormats.has(film.category) &&
    Number.isFinite(film.duration) &&
    (film.duration || 0) > 0
    ? film.duration!
    : null;
}
export function matchesCatalogLenses(
  film: CatalogLensMaterial,
  options: CatalogLensOptions,
): boolean {
  if (
    options.country !== 'all' &&
    !(film.country || '')
      .split(',')
      .some(
        (country) =>
          country.trim().toLocaleLowerCase() ===
          options.country.toLocaleLowerCase(),
      )
  )
    return false;
  if (options.trailer === 'yes' && !trailerSource(film.trailerUrl))
    return false;
  if (options.era !== 'all') {
    if (options.era === 'before1990') {
      if (film.year < 1888 || film.year >= 1990) return false;
    } else {
      const from = Number(options.era.slice(0, 4));
      if (film.year < from || film.year >= from + 10) return false;
    }
  }
  if (options.runtime !== 'all') {
    const minutes = catalogFeatureMinutes(film);
    if (minutes === null) return false;
    if (options.runtime === 'short' && minutes > 90) return false;
    if (options.runtime === 'standard' && (minutes <= 90 || minutes > 150))
      return false;
    if (options.runtime === 'long' && minutes <= 150) return false;
  }
  return true;
}
export const CATALOG_ROUTES = [
  {
    id: 'short',
    ru: 'Есть полтора часа',
    en: 'Ninety minutes to spare',
    note: 'Полный метр до 90 минут',
    noteEn: 'Feature films up to 90 min',
    field: 'runtime',
    value: 'short',
  },
  {
    id: 'long',
    ru: 'Большое путешествие',
    en: 'The long way round',
    note: 'Истории длиннее 150 минут',
    noteEn: 'Feature films over 150 min',
    field: 'runtime',
    value: 'long',
  },
  {
    id: 'classic',
    ru: 'В другую эпоху',
    en: 'Another era',
    note: 'Кино, снятое до 1990 года',
    noteEn: 'Cinema made before 1990',
    field: 'era',
    value: 'before1990',
  },
  {
    id: 'trailer',
    ru: 'Сначала — трейлер',
    en: 'A little preview first',
    note: 'Материалы с трейлером',
    noteEn: 'Titles with a valid trailer',
    field: 'trailer',
    value: 'yes',
  },
] as const;
export const CATALOG_VIEWS = [
  'cards',
  'compact',
  'list',
  'editorial',
  'shelf',
] as const;
export type CatalogView = (typeof CATALOG_VIEWS)[number];
export function parseCatalogView(value: string | null): CatalogView {
  return CATALOG_VIEWS.find((view) => view === value) || 'cards';
}
