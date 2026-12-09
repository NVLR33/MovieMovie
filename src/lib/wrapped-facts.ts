export type WrappedWatch = {
  movieId: number;
  watchedAt: Date | string;
  title: string;
  poster: string | null;
  category: string;
  duration: number;
  episodes: number | null;
};
export type WrappedTitle = { id: number; title: string; poster: string | null };
export type WrappedFacts = {
  firstWatch: (WrappedTitle & { date: string; category: string }) | null;
  standaloneMarks: number;
  episodicMarks: number;
  standalonePosters?: WrappedTitle[];
  episodicPosters?: WrappedTitle[];
  topRated: (WrappedTitle & { rating: number })[];
  topTime: (WrappedTitle & { minutes: number })[];
  completedChallenges: { title: string; xp: number }[];
};
export function isWrappedSeries(category: string) {
  return ["Сериал", "Мультсериал", "Аниме-сериал"].includes(category);
}
export function wrappedMinutes(
  movie: Pick<WrappedWatch, "category" | "duration" | "episodes">,
) {
  return (
    movie.duration * (isWrappedSeries(movie.category) ? movie.episodes || 1 : 1)
  );
}
/** Input is already authenticated and UTC-year-scoped by the API. No invented percentiles or episode progress. */
export function wrappedFacts(
  watched: WrappedWatch[],
  ratings: { movieId: number; value: number }[],
  challenges: { title: string; xpReward: number }[],
): WrappedFacts {
  const ordered = [...watched].sort(
    (a, b) =>
      new Date(a.watchedAt).getTime() - new Date(b.watchedAt).getTime() ||
      a.movieId - b.movieId,
  );
  const unique = new Map(ordered.map((item) => [item.movieId, item]));
  const minutes = new Map<number, number>();
  for (const item of ordered)
    minutes.set(
      item.movieId,
      (minutes.get(item.movieId) || 0) + wrappedMinutes(item),
    );
  const title = (item: WrappedWatch): WrappedTitle => ({
    id: item.movieId,
    title: item.title,
    poster: item.poster,
  });
  const first = ordered[0];
  return {
    firstWatch: first
      ? {
          ...title(first),
          date: new Date(first.watchedAt).toISOString(),
          category: first.category,
        }
      : null,
    standaloneMarks: ordered.filter((item) => !isWrappedSeries(item.category))
      .length,
    episodicMarks: ordered.filter((item) => isWrappedSeries(item.category))
      .length,
    standalonePosters: [...unique.values()]
      .filter((item) => !isWrappedSeries(item.category))
      .slice(0, 6)
      .map(title),
    episodicPosters: [...unique.values()]
      .filter((item) => isWrappedSeries(item.category))
      .slice(0, 6)
      .map(title),
    topRated: ratings
      .filter((item) => unique.has(item.movieId))
      .sort((a, b) => b.value - a.value || a.movieId - b.movieId)
      .slice(0, 5)
      .map((item) => ({
        ...title(unique.get(item.movieId)!),
        rating: item.value,
      })),
    topTime: [...minutes]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, 5)
      .map(([id, value]) => ({ ...title(unique.get(id)!), minutes: value })),
    completedChallenges: challenges.map((item) => ({
      title: item.title,
      xp: item.xpReward,
    })),
  };
}
