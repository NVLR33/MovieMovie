export const PROFILE_TILES = [
  {
    id: 'stats',
    label: 'Статистика',
    description: 'Просмотры, время и оценки',
  },
  {
    id: 'history',
    label: 'Воспоминания',
    description: 'Последние истории из дневника',
  },
  {
    id: 'evening',
    label: 'На вечер',
    description: 'Следующая история из закладок',
  },
  {
    id: 'genres',
    label: 'Категории',
    description: 'Из чего состоит твой киномир',
  },
  {
    id: 'achievements',
    label: 'Достижения',
    description: 'Награды и открытия',
  },
  { id: 'level', label: 'Уровень', description: 'Твой опыт и следующий рубеж' },
  { id: 'friends', label: 'Друзья', description: 'Общие фильмы и активность' },
  {
    id: 'activity',
    label: 'Твой путь',
    description: 'Прогресс и ближайшая цель',
  },
  {
    id: 'atlas',
    label: 'Киноатлас',
    description: 'География, жанры и ритм просмотров',
  },
] as const;
export type ProfileTileId = (typeof PROFILE_TILES)[number]['id'];
export const DEFAULT_PROFILE_LAYOUT: ProfileTileId[] = PROFILE_TILES.map(
  (tile) => tile.id,
);
const known = new Set<string>(DEFAULT_PROFILE_LAYOUT);
export function normalizeProfileTiles(ids: readonly string[]): ProfileTileId[] {
  return [...new Set(ids.filter((id): id is ProfileTileId => known.has(id)))];
}
/** Versioned in the existing per-account field. Empty really means no tiles.
 * Legacy layouts retain their order/hidden tiles; previously fixed sections join at the end. */
export function parseProfileLayout(value?: string | null): ProfileTileId[] {
  if (value == null) return [...DEFAULT_PROFILE_LAYOUT];
  if (value === '') return [];
  if (value.startsWith('v2:'))
    return normalizeProfileTiles(value.slice(3).split(','));
  return normalizeProfileTiles([
    ...value.split(','),
    'evening',
    'level',
    'activity',
    'atlas',
  ]);
}
export function serializeProfileLayout(ids: readonly string[]): string {
  return `v2:${normalizeProfileTiles(ids).join(',')}`;
}
export function moveProfileTile(
  ids: readonly ProfileTileId[],
  from: ProfileTileId,
  to: ProfileTileId,
): ProfileTileId[] {
  const next = [...ids];
  const source = next.indexOf(from),
    target = next.indexOf(to);
  if (source < 0 || target < 0 || source === target) return next;
  next.splice(source, 1);
  next.splice(target, 0, from);
  return next;
}
/** Slot, not tile identity, determines the silhouette. Full rows close the rhythm. */
export function profileTileShape(
  index: number,
  total: number,
): 'wide' | 'small' | 'full' {
  if (index === total - 1 && index % 4 === 0) return 'full';
  return index % 4 === 0 || index % 4 === 3 ? 'wide' : 'small';
}
