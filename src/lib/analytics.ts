// Deliberately small allowlists. Never accept arbitrary goal names or payloads.
export const METRIKA_COUNTER_ID = 114880730;
export const ANALYTICS_CONSENT_KEY = 'mg_analytics_consent_v1';
export type AnalyticsConsent = 'accepted' | 'declined' | 'unknown';
export const ANALYTICS_GOALS = ['search', 'title_open', 'watchlist_add', 'rating_save'] as const;
export type AnalyticsGoal = typeof ANALYTICS_GOALS[number];
const pages: Record<string, string> = {
  '/': 'Главная', '/welcome': 'Знакомство', '/discover': 'Открывать', '/catalog': 'Каталог',
  '/top': 'Лучшие тайтлы', '/world': 'Кино-карта', '/showtimes': 'Афиша', '/collab': 'Подборки',
  '/leaderboard': 'Рейтинг участников', '/games': 'Игры', '/achievements': 'Достижения',
  '/challenges': 'Челленджи', '/premiere': 'День премьеры',
};
export function analyticsPage(pathname: string) {
  const path = pathname.split(/[?#]/, 1)[0];
  if (Object.hasOwn(pages, path)) return { path, title: `moviemovie · ${pages[path]}` };
  if (/^\/movie\/[1-9]\d*$/.test(path) && Number(path.split('/')[2]) <= 2147483647) return { path, title: 'moviemovie · Тайтл' };
  // Includes profile, user/compare IDs, birthdays, wrapped, chat, rooms, admin, auth and unknown routes.
  return null;
}
export function analyticsSiteOrigin(value: string) {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.origin : null; } catch { return null; }
}
export function analyticsHostAllowed(hostname: string, siteOrigin = 'https://moviemovie.ru') {
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.e2b.app') || hostname.includes(':') || /^[\d.]+$/.test(hostname)) return false;
  const origin = analyticsSiteOrigin(siteOrigin);
  if (!origin) return false;
  const configured = new URL(origin).hostname.replace(/^www\./, '');
  return hostname === configured || hostname === 'www.' + configured;
}
export function analyticsReferrer(referrer: string, siteOrigin = 'https://moviemovie.ru') {
  try { const url = new URL(referrer); return ['https:', 'http:'].includes(url.protocol) && !analyticsHostAllowed(url.hostname, siteOrigin) ? url.origin + '/' : ''; } catch { return ''; }
}
export function parseAnalyticsConsent(value: string | null): AnalyticsConsent {
  return value === 'accepted' || value === 'declined' ? value : 'unknown';
}
export function trackAnalyticsGoal(goal: AnalyticsGoal) {
  if (typeof window !== 'undefined' && ANALYTICS_GOALS.includes(goal)) window.dispatchEvent(new CustomEvent('moviemovie:analytics-goal', { detail: goal }));
}
export function openAnalyticsPreferences() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('moviemovie:analytics-preferences'));
}
