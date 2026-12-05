import type { Film } from './data';
import { MATERIAL_CATEGORIES as categories } from './material-categories';

type ProfileHistory = {
  films: Film[];
  watches: { id: number; movieId: number; watchedAt: string }[];
  ratings: { id: number; movieId: number; value: number }[];
};
const titleMinutes = (f: Film) =>
  ['Сериал', 'Мультсериал', 'Аниме-сериал'].includes(f.category)
    ? f.duration * (f.episodes || 1)
    : f.duration;

/** Preserve the diary's watch-event counts, title durations and category grouping. */
export function profileStatistics(data: ProfileHistory, statTab = 'all') {
  const watched = data.watches
    .map((w) => ({ ...w, film: data.films.find((f) => f.id === w.movieId) }))
    .filter((x) => x.film);
  const minutes = watched.reduce((n, w) => n + (w.film ? titleMinutes(w.film) : 0), 0);
  const categoryCounts = categories.slice(1).map((c) => ({
    name: c,
    count: watched.filter((w) => w.film?.category === c).length,
    mins: watched
      .filter((w) => w.film?.category === c)
      .reduce((n, w) => n + (w.film ? titleMinutes(w.film) : 0), 0),
  }));

  const getCatGroup = (c: string) => {
    if (c.includes('Аниме')) return 'anime';
    if (c.includes('Мульт')) return 'cartoon';
    if (c.includes('Сериал')) return 'tv';
    return 'movie';
  };
  const tabData = watched.filter(
    (w) => statTab === 'all' || getCatGroup(w.film?.category || '') === statTab,
  );
  const tabMins = tabData.reduce((n, w) => n + (w.film ? titleMinutes(w.film) : 0), 0);
  const tabRatings = data.ratings.filter((r) => tabData.some((w) => w.movieId === r.movieId));
  const tabAvgRating = tabRatings.length
    ? (tabRatings.reduce((a, b) => a + b.value, 0) / tabRatings.length).toFixed(1)
    : '—';
  const tabGenres = new Map<string, number>();
  tabData.forEach((w) =>
    w.film?.genre
      .split(',')
      .forEach((g) => tabGenres.set(g.trim(), (tabGenres.get(g.trim()) || 0) + 1)),
  );
  const tabTopGenre = [...tabGenres.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '—';

  return {
    watched,
    minutes,
    categoryCounts,
    tabData,
    tabMins,
    tabRatings,
    tabAvgRating,
    tabTopGenre,
  };
}
