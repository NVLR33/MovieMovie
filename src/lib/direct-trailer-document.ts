import { trailerSource } from './trailers';

/** Only the reported source gets an isolated referrer policy. In particular,
 * YouTube still receives its required page origin/referrer. No media proxy. */
export function needsIsolatedTrailerDocument(url: string): boolean {
  const source = trailerSource(url);
  return source?.kind === 'video' && ['kino-teatr.ru', 'www.kino-teatr.ru'].includes(new URL(source.url).hostname);
}

export function directTrailerDocument(url: string, preview: boolean): string {
  const source = trailerSource(url);
  if (source?.kind !== 'video') throw new Error('Expected a validated direct trailer URL');
  const escaped = source.url.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  // No scripts or external markup. srcdoc is same-origin so the parent can bind
  // native video events BEFORE calling play(). Sandbox intentionally denies scripts.
  return `<!doctype html><html><head><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#080a10}video{display:block;width:100%;height:100%;object-fit:${preview ? 'cover' : 'contain'}}</style></head><body><video src="${escaped}" playsinline ${preview ? 'muted preload="none"' : 'controls preload="metadata"'}></video></body></html>`;
}
