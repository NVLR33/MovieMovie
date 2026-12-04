export const MOBILE_BREAKPOINT = 760;
export function keyboardOccludesNavigation({
  baseline,
  height,
  editable,
  scale = 1,
}: {
  baseline: number;
  height: number;
  editable: boolean;
  scale?: number;
}) {
  // Do not mistake browser chrome changes or pinch zoom for the software keyboard.
  return editable && scale <= 1.05 && baseline - height > 120;
}
export const MOBILE_PRIMARY_ROUTES = [
  'home',
  'catalog',
  'collab',
  'profile',
] as const;
export function mobileTabFor(page: string) {
  if (page === 'movie' || ['top', 'world', 'showtimes', 'discover'].includes(page)) return 'catalog';
  if (['watchlist', 'favorites', 'wrapped', 'achievements', 'challenges'].includes(page)) return 'profile';
  if (['friends', 'chat', 'watchroom', 'room', 'viewuser', 'compare'].includes(page)) return 'collab';
  return MOBILE_PRIMARY_ROUTES.some((route) => route === page) ? page : 'more';
}
