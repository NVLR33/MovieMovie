import { passportStats } from "./cinema-passport";

/** Same UTC/latest-watch-per-title rule as the personal passport. A rating/click never saves it. */
export function retentionStreak(
  watches: readonly { movieId: number; watchedAt: string }[],
  now: Date,
) {
  const state = passportStats([], watches, now.getTime());
  const hours = Math.ceil(
    (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) -
      now.getTime()) /
      3600000,
  );
  return !state.watchedToday && state.streak >= 3 && hours <= 12
    ? { days: state.streak, hours }
    : null;
}
/** Explainable agreement of explicit 0.5–10 scores; not a probability or a personality match. */
export function retentionAffinity(shared: number, meanGap: number) {
  if (
    !Number.isSafeInteger(shared) ||
    shared < 10 ||
    !Number.isFinite(meanGap) ||
    meanGap < 0 ||
    meanGap > 9.5
  )
    return null;
  const score = Math.round(100 * (1 - meanGap / 9.5));
  return score >= 85 ? score : null;
}
export const RETENTION_KEYS = [
  "streakReminder",
  "ratingAnniversary",
  "socialDiscovery",
  "shareReviews",
] as const;
export type RetentionKey = (typeof RETENTION_KEYS)[number];
