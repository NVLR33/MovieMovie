export type WeeklyPulse = {
  since: string;
  until: string;
  entries: { movieId: number; viewers: number }[];
};
type PulseFilm = { id: number; rating: number; ratingCount: number };
export function pulsePeriod(now: Date = new Date()) {
  return {
    since: new Date(now.getTime() - 7 * 86400000).toISOString(),
    until: now.toISOString(),
  };
}
/** Public aggregate only: no user IDs or personal watch histories in the snapshot. */
export function rankWeeklyPulse(
  films: readonly PulseFilm[],
  counts: readonly { movieId: number; viewers: number }[],
  now: Date = new Date(),
): WeeklyPulse {
  const index = new Map(films.map((film) => [film.id, film])),
    unique = new Map<number, number>();
  for (const count of counts)
    if (
      index.has(count.movieId) &&
      Number.isSafeInteger(count.viewers) &&
      count.viewers > 0
    )
      unique.set(
        count.movieId,
        Math.max(unique.get(count.movieId) || 0, count.viewers),
      );
  const score = (id: number) => {
    const film = index.get(id)!;
    return film.ratingCount > 0 && Number.isFinite(film.rating)
      ? film.rating
      : 0;
  };
  const entries = [...unique]
    .map(([movieId, viewers]) => ({ movieId, viewers }))
    .sort(
      (a, b) =>
        b.viewers - a.viewers ||
        score(b.movieId) - score(a.movieId) ||
        index.get(b.movieId)!.ratingCount - index.get(a.movieId)!.ratingCount ||
        a.movieId - b.movieId,
    )
    .slice(0, 10);
  return { ...pulsePeriod(now), entries };
}
export function buildWeeklyPulse(
  films: readonly PulseFilm[],
  watches: readonly {
    movieId: number;
    userId: number;
    watchedAt: Date | string;
  }[],
  now: Date = new Date(),
): WeeklyPulse {
  const until = now.getTime(),
    since = until - 7 * 86400000,
    viewers = new Map<number, Set<number>>();
  for (const watch of watches) {
    const time = new Date(watch.watchedAt).getTime();
    if (!Number.isFinite(time) || time < since || time > until) continue;
    const users = viewers.get(watch.movieId) || new Set<number>();
    users.add(watch.userId);
    viewers.set(watch.movieId, users);
  }
  return rankWeeklyPulse(
    films,
    [...viewers].map(([movieId, users]) => ({ movieId, viewers: users.size })),
    now,
  );
}

export type PulseDiscoveryReason = 'rated' | 'short' | 'discovery';
type DiscoveryFilm = PulseFilm & {
  category: string;
  duration: number;
  views: number | null;
};
/** Honest catalogue suggestions, never synthetic weekly activity. Prefer unseen titles. */
export function pulseDiscoveries<T extends DiscoveryFilm>(
  films: readonly T[],
  watched: ReadonlySet<number>,
) {
  const unique = [...new Map(films.map((film) => [film.id, film])).values()];
  const chosen = new Set<number>();
  const result: { film: T; reason: PulseDiscoveryReason }[] = [];
  const choose = (pool: T[], reason: PulseDiscoveryReason) => {
    const available = pool.filter((film) => !chosen.has(film.id));
    const film =
      available.find((film) => !watched.has(film.id)) ?? available[0];
    if (film) {
      chosen.add(film.id);
      result.push({ film, reason });
    }
  };
  choose(
    unique
      .filter(
        (f) => f.ratingCount > 0 && Number.isFinite(f.rating) && f.rating > 0,
      )
      .sort(
        (a, b) =>
          b.rating - a.rating || b.ratingCount - a.ratingCount || a.id - b.id,
      ),
    'rated',
  );
  choose(
    unique
      .filter(
        (f) =>
          ['Фильм', 'Мультфильм', 'Аниме-фильм'].includes(f.category) &&
          f.duration > 0 &&
          f.duration <= 100,
      )
      .sort((a, b) => a.duration - b.duration || a.id - b.id),
    'short',
  );
  const quiet = [...unique].sort(
    (a, b) => (a.views ?? 0) - (b.views ?? 0) || a.id - b.id,
  );
  while (result.length < Math.min(3, unique.length)) choose(quiet, 'discovery');
  return result;
}
