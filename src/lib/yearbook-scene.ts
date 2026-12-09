/** Local original scenery; these are abstract sets, never claimed to be film stills. */
export const YEARBOOK_SCENERY = {
  reel: "/yearbook/film-orbit.webp",
  portal: "/yearbook/portal.webp",
} as const;

/** Honest pictogram scale: partial final cells preserve the exact count. */
export function yearbookMatrix(value: number) {
  const count = Number.isFinite(value) ? Math.max(0, value) : 0;
  const unit = Math.max(1, Math.ceil(count / 48));
  return {
    unit,
    cells: Array.from({ length: 48 }, (_, index) =>
      Math.max(0, Math.min(1, (count - index * unit) / unit)),
    ),
  };
}
