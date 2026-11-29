import { isSeries } from './series';

type QuickMaterial = {
  category: string;
  duration: number;
  episodes?: number | null;
  seasonCount?: number | null;
  seriesCatalogComplete?: boolean | null;
  director?: string | null;
  country?: string | null;
  studio?: string | null;
};
/** Catalog facts only: never infer streaming availability or full series runtime. */
export function quickViewFacts(film: QuickMaterial, en = false) {
  const facts: { label: string; value: string }[] = [];
  const add = (label: string, value: string | null | undefined) => {
    if (value?.trim()) facts.push({ label, value: value.trim() });
  };
  const serial = isSeries(film.category);
  if (Number.isFinite(film.duration) && film.duration > 0)
    add(
      en
        ? serial
          ? 'Per episode'
          : 'Runtime'
        : serial
          ? 'Одна серия'
          : 'Длительность',
      `${film.duration} ${en ? 'min' : 'мин'}`,
    );
  const count = (n: number | null | undefined) =>
    typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
  if (serial && count(film.seasonCount))
    add(
      en
        ? film.seriesCatalogComplete
          ? 'Seasons in catalog'
          : 'Seasons added'
        : film.seriesCatalogComplete
          ? 'Сезонов в каталоге'
          : 'Сезонов добавлено',
      String(film.seasonCount),
    );
  if (serial && count(film.episodes))
    add(en ? 'Declared episodes' : 'Заявлено серий', String(film.episodes));
  add(en ? 'Director' : 'Режиссёр', film.director);
  add(en ? 'Country' : 'Страна', film.country);
  add(en ? 'Studio' : 'Студия', film.studio);
  return facts;
}
export function quickViewGenres(genre: string) {
  const seen = new Set<string>();
  return genre
    .split(',')
    .map((value) => value.trim())
    .filter((value) => {
      const key = value.toLocaleLowerCase('ru');
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
