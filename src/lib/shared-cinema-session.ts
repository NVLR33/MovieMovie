import { playerEmbedUrl } from './player-url';

export type CinemaSession = {
  selection: 'random' | 'programme'; queueIds: number[]; index: number; revision: number;
  source: string | null; state: 'playing' | 'paused'; position: number; updatedAt: number;
};
export const MAX_CINEMA_SECONDS = 86400;
export function synchronizedSource(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const embed = playerEmbedUrl(value);
  return embed?.startsWith('https://www.youtube-nocookie.com/embed/') ? embed : null;
}
export function sessionPosition(session: CinemaSession, now: number) {
  return Math.min(MAX_CINEMA_SECONDS, Math.max(0, session.position + (session.state === 'playing' ? Math.max(0, now - session.updatedAt) / 1000 : 0)));
}
export function newCinemaSession(queueIds: number[], now: number, selection: CinemaSession['selection'] = 'random'): CinemaSession {
  return { selection, queueIds, index: 0, revision: 1, source: null, state: 'paused', position: 0, updatedAt: now };
}
export function parseCinemaSession(value: unknown): CinemaSession | null {
  if (value === null) return null;
  if (!value || typeof value !== 'object') throw new Error('Invalid cinema session');
  const s = value as CinemaSession;
  if (!['random', 'programme'].includes(s.selection) || !Array.isArray(s.queueIds) || !s.queueIds.length || s.queueIds.length > 20 || s.queueIds.some(id => !Number.isSafeInteger(id) || id <= 0) || new Set(s.queueIds).size !== s.queueIds.length || !Number.isInteger(s.index) || s.index < 0 || s.index >= s.queueIds.length || !Number.isSafeInteger(s.revision) || s.revision < 1 || !['playing', 'paused'].includes(s.state) || !Number.isFinite(s.position) || s.position < 0 || s.position > MAX_CINEMA_SECONDS || !Number.isFinite(s.updatedAt) || s.updatedAt < 0 || (s.source !== null && synchronizedSource(s.source) !== s.source) || (s.state === 'playing' && !s.source)) throw new Error('Invalid cinema session');
  return s;
}
