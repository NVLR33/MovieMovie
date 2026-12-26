export const CURSOR_COLLECTION = [
  {
    id: 'premiere',
    ru: 'Премьера',
    en: 'Premiere',
    descriptionRu: 'Резкая геометрия · лаймовый акцент',
    descriptionEn: 'Sharp geometry · lime accent',
    x: 4,
    y: 3,
  },
  {
    id: 'splice',
    ru: 'Монтаж',
    en: 'Splice',
    descriptionRu: 'Диагональный срез · сигнальный оранжевый',
    descriptionEn: 'Diagonal cut · signal orange',
    x: 5,
    y: 3,
  },
  {
    id: 'focus',
    ru: 'Фокус',
    en: 'Focus',
    descriptionRu: 'Точный центр · холодный циан',
    descriptionEn: 'Precise center · cool cyan',
    x: 16,
    y: 16,
  },
  {
    id: 'frame',
    ru: 'Кадр',
    en: 'Frame',
    descriptionRu: 'Углы видоискателя · тёплое золото',
    descriptionEn: 'Viewfinder corners · warm gold',
    x: 8,
    y: 7,
  },
  {
    id: 'orbit',
    ru: 'Орбита',
    en: 'Orbit',
    descriptionRu: 'Тонкое кольцо · электрический фиолетовый',
    descriptionEn: 'Fine orbit · electric violet',
    x: 5,
    y: 4,
  },
] as const;
export type CustomCursor = (typeof CURSOR_COLLECTION)[number]['id'];
export type CursorChoice = CustomCursor | 'system';
export const DEFAULT_CURSOR: CursorChoice = 'premiere';
export const CURSOR_STORAGE_KEY = 'mg_cursor';
export const CURSOR_PREFERENCE_EVENT = 'moviemovie:cursor';
export function isCursorChoice(value: unknown): value is CursorChoice {
  return (
    value === 'system' ||
    CURSOR_COLLECTION.some((cursor) => cursor.id === value)
  );
}
export function parseCursorPreference(value: unknown): CursorChoice {
  if (value === null || value === undefined) return DEFAULT_CURSOR;
  return isCursorChoice(value) ? value : 'system';
}
