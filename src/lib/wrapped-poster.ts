/** Same-origin raster endpoint for canvas (remote hosts need not enable CORS). */
export function wrappedPosterSource(
  movie?: { id: number; poster?: string | null } | null,
): string {
  if (!movie?.poster?.trim()) return '';
  const source = movie.poster.trim();
  if (/^\/(?!\/)/.test(source) && !source.includes('\\')) return source;
  return Number.isSafeInteger(movie.id) && movie.id > 0
    ? `/api/wrapped/poster?id=${movie.id}`
    : '';
}
