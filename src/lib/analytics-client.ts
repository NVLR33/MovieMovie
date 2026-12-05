import { ANALYTICS_GOALS, METRIKA_COUNTER_ID, analyticsPage, analyticsReferrer, type AnalyticsConsent, type AnalyticsGoal } from './analytics';

type Ym = ((id: number, method: string, ...args: unknown[]) => void) & { a?: unknown[][]; l?: number };
declare global { interface Window { ym?: Ym } }


/** No pre-consent queue, automatic tracking, form capture or dataLayer. */
export class MetrikaClient {
  private consent: AnalyticsConsent = 'unknown';
  private path = '';
  private initialized = false;
  private lastHit = '';
  private loaded = false;
  private loading: HTMLScriptElement | null = null;
  private stopped = false;
  private generation = 0;
  constructor(private readonly origin = 'https://moviemovie.ru') {}
  private canonical(path: string) { return this.origin + path; }

  context(consent: AnalyticsConsent, pathname: string) {
    this.consent = consent; this.path = pathname;
    if (this.stopped || consent !== 'accepted' || !analyticsPage(pathname)) { this.pause(); return; }
    if (this.loaded) { this.start(); return; }
    if (this.loading) return;
    const generation = ++this.generation;
    // The queue stays empty until the tag has loaded and consent is checked again.
    if (!window.ym) {
      const queue: Ym = function (...args: unknown[]) { (queue.a ||= []).push(args); };
      queue.l = Date.now(); window.ym = queue;
    }
    const script = document.createElement('script');
    script.id = 'moviemovie-metrika'; script.async = true;
    script.src = `https://mc.yandex.ru/metrika/tag.js?id=${METRIKA_COUNTER_ID}`;
    script.referrerPolicy = 'no-referrer';
    this.loading = script;
    script.onload = () => {
      if (generation !== this.generation || this.stopped) return;
      this.loading = null; this.loaded = true;
      if (this.consent === 'accepted' && analyticsPage(this.path)) this.start();
    };
    script.onerror = () => { if (generation === this.generation) { this.loading = null; script.remove(); } };
    document.head.appendChild(script);
  }
  private start() {
    const page = analyticsPage(this.path);
    if (!page || this.consent !== 'accepted' || this.stopped || !window.ym) return;
    if (!this.initialized) {
      this.send('init', {
        defer: true, webvisor: false, clickmap: false, trackLinks: false,
        accurateTrackBounce: false, trackHash: false, ecommerce: false,
        url: this.canonical(page.path), referrer: analyticsReferrer(document.referrer, this.origin),
      });
      this.initialized = true;
    }
    if (this.lastHit === page.path) return;
    const referer = this.lastHit ? this.canonical(this.lastHit) : analyticsReferrer(document.referrer, this.origin);
    this.lastHit = page.path;
    this.send('hit', this.canonical(page.path), { title: page.title, referer });
    if (page.path.startsWith('/movie/')) this.goal('title_open');
  }
  goal(goal: AnalyticsGoal) {
    if (!ANALYTICS_GOALS.includes(goal) || !this.initialized || this.consent !== 'accepted' || this.stopped) return;
    const page = analyticsPage(window.location.pathname);
    // reachGoal may use the current browser URL internally. Skip it whenever any
    // query/hash is present, or while route context is stale. Never pass parameters.
    if (!page || page.path !== this.lastHit || window.location.search || window.location.hash) return;
    this.send('reachGoal', goal);
  }
  private send(method: string, ...args: unknown[]) {
    try { window.ym?.(METRIKA_COUNTER_ID, method, ...args); } catch { /* Analytics must never interrupt the app. */ }
  }
  private pause() {
    ++this.generation;
    if (this.loading) { this.loading.onload = null; this.loading.onerror = null; this.loading.remove(); this.loading = null; }
    if (this.initialized) this.send('destruct');
    this.initialized = false; this.lastHit = '';
    if (window.ym?.a) window.ym.a = [];
  }
  destroy() { this.pause(); this.stopped = true; }
}
