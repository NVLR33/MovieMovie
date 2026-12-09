import type { CinemaSession } from './shared-cinema-session';
import type { ChoiceRules } from './shared-choice-rules';
/** Public contract for the shared choice round; individual ballots stay private. */
export const CHOICE_LIMITS = { members: 8, titles: 20, activeRooms: 3 } as const;
export type ChoiceWatchlistPage = { movieIds: number[]; nextAfter: number | null };
export type ChoiceRoomList = { rooms: { id: string; phase: string; expiresAt: string }[] };
export type ChoicePhase = 'setup' | 'voting' | 'done' | 'closed';
export type ChoiceSnapshot = {
  id: string; hostId: number; phase: ChoicePhase; version: number; round: number;
  session: CinemaSession | null; serverNow: number;
  winnerId: number | null; memberIds: number[];
  members: { id: number; name: string }[];
  movieIds: number[]; mine: Record<string, boolean>; completed: number;
  watchedIds: number[]; rewatchIds: number[];
  rules: ChoiceRules; ruleBlockers: { movieId: number; reasons: string[] }[];
  eligibleIds: number[] | null; expiresAt: string;
};
export function validChoiceId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
}
export function sharedChoicePath(id: string) { return `/room/${id}?shared=1`; }
export function sharedChoiceReference(text: string, origin: string): string | null {
  const value = text.trim();
  if (validChoiceId(value)) return value;
  try {
    const url = new URL(value, origin);
    const match = url.pathname.match(/^\/room\/([a-f0-9]{32})\/?$/);
    return url.origin === new URL(origin).origin && !url.username && !url.password && url.searchParams.get('shared') === '1' && match ? match[1] : null;
  } catch { return null; }
}
export type ChoiceVote = { userId: number; movieId: number; accept: boolean; watched?: boolean; rewatch?: boolean };
/** A plain yes never authorizes a rewatch, including a watch added after the vote. */
export function acceptedChoiceVote(vote: Pick<ChoiceVote, 'accept' | 'watched' | 'rewatch'>) {
  return vote.accept && (!vote.watched || vote.rewatch === true);
}
/** Missing ballots are never implicit approval. Call only against frozen round membership. */
export function mutualChoiceIds(movieIds: readonly number[], memberIds: readonly number[], ballots: readonly ChoiceVote[]) {
  if (!movieIds.length || !memberIds.length) return [];
  const votes = new Map(ballots.map(vote => [`${vote.userId}:${vote.movieId}`, acceptedChoiceVote(vote)]));
  return movieIds.filter(id => memberIds.every(userId => votes.get(`${userId}:${id}`) === true));
}
