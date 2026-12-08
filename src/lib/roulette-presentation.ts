import type { RouletteMode } from './roulette';

/** Presentation is independent of the source pool and its authentication rules. */
export const ROULETTE_STYLES = [
  'wheel',
  'oracle',
  'slots',
  'projector',
  'cylinder',
] as const;
export type RouletteStyle = (typeof ROULETTE_STYLES)[number];
export const DEFAULT_ROULETTE_STYLES: Record<RouletteMode, RouletteStyle> = {
  surprise: 'wheel',
  unwatched: 'oracle',
  watchlist: 'slots',
  evening: 'projector',
};
/** Existing CSS scene names, not pool-selection rules. */
export const ROULETTE_STYLE_THEMES = {
  wheel: 'surprise',
  oracle: 'unwatched',
  slots: 'watchlist',
  projector: 'evening',
  cylinder: 'cylinder',
} as const;
export const ROULETTE_ANIMATION_MS: Record<RouletteStyle, number> = {
  wheel: 3600,
  oracle: 3000,
  slots: 3600,
  projector: 3400,
  cylinder: 3200,
};

/** A small visual sample, not a second draw. The real winner is picked from the full pool. */
export function rouletteDisplay<T extends { id: number }>(
  pool: readonly T[],
  winner: T,
  random = Math.random,
): T[] {
  const others = [
    ...new Map(
      pool.filter((f) => f.id !== winner.id).map((f) => [f.id, f]),
    ).values(),
  ];
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.max(0, Math.min(i, Math.floor(random() * (i + 1))));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const items = others.slice(0, 7);
  const index = Math.max(
    0,
    Math.min(items.length, Math.floor(random() * (items.length + 1))),
  );
  items.splice(index, 0, winner);
  return items;
}

/** SVG sectors start at twelve o'clock. Bring the winning sector's centre to the pointer. */
export function rouletteWheelRotation(
  count: number,
  winnerIndex: number,
): number {
  if (count < 1 || winnerIndex < 0 || winnerIndex >= count) return 0;
  return 1800 - (winnerIndex + 0.5) * (360 / count);
}

/** All three reels resolve to the SAME chosen title, never three unrelated recommendations. */
export function rouletteReel<T>(
  items: readonly T[],
  winner: T,
  offset: number,
): T[] {
  return [
    ...Array.from(
      { length: 7 },
      (_, i) => items[(i + offset) % items.length] ?? winner,
    ),
    winner,
  ];
}

/** Six physical chambers, always including the already chosen winner. No second draw. */
export function rouletteChambers<T extends { id: number }>(items: readonly T[], winner?: T): T[] {
  const unique = [...new Map(items.map(item => [item.id, item])).values()];
  if (!winner) return unique.slice(0, 6);
  const others = unique.filter(item => item.id !== winner.id).slice(0, 5);
  const index = Math.max(0, Math.min(unique.findIndex(item => item.id === winner.id), others.length));
  others.splice(index, 0, winner);
  return others;
}

/** The chamber at twelve o'clock fires; empty chambers never enter the draw. */
export function rouletteCylinderRotation(winnerIndex: number): number {
  return winnerIndex >= 0 && winnerIndex < 6 ? 1440 - winnerIndex * 60 : 0;
}
