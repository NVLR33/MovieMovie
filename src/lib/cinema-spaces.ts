export type CinemaSpace = "discover" | "library" | "together" | "more";
export const SPACE_DESTINATIONS = {
  discover: ['assistant', 'catalog', 'top', 'world', 'showtimes'],
  library: ['watchlist', 'favorites', 'profile', 'wrapped', 'achievements', 'challenges'],
  together: ['collab', 'friends', 'chat', 'watchroom'],
  more: ['games', 'leaderboard', 'premiere', 'birthdays'],
} as const;
export function cinemaSpace(page: string): CinemaSpace {
  if (['room', 'viewuser', 'compare'].includes(page)) return 'together';
  for (const space of ['library', 'together', 'more'] as const) {
    if ((SPACE_DESTINATIONS[space] as readonly string[]).includes(page)) return space;
  }
  return 'discover';
}
export function previewMovieId(href: string): number | null {
  const match = /^\/movie\/([1-9]\d*)$/.exec(href);
  const id = match ? Number(match[1]) : 0;
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}
