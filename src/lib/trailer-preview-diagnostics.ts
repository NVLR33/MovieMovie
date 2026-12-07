import type { TrailerSource } from './trailers';

/** Allowlisted, content-free diagnostics. Never retain raw provider payloads,
 * source query strings, cookies, account data or full browser/page URLs. */
export type TrailerDiagnosticEvent = {
  type: string;
  state?: string;
  time?: number;
  code?: string;
};
const states = new Set(['playing', 'pause', 'paused', 'stopped', 'completed', 'buffering', 'seeking', 'seeked', 'lockScreenOn', 'lockScreenOff']);
const simple = new Set(['player:init', 'player:ready', 'player:playStart', 'player:playComplete']);
export function rutubeDiagnosticEvent(
  event: Pick<MessageEvent, 'origin' | 'source' | 'data'>,
  frame: Pick<HTMLIFrameElement, 'contentWindow'>,
): TrailerDiagnosticEvent | null {
  if (event.origin !== 'https://rutube.ru' || !frame.contentWindow || event.source !== frame.contentWindow) return null;
  let payload: unknown = event.data;
  if (typeof payload === 'string') {
    if (payload.length > 8192) return null;
    try { payload = JSON.parse(payload); } catch { return null; }
  }
  if (!payload || typeof payload !== 'object') return null;
  const { type, data } = payload as { type?: unknown; data?: Record<string, unknown> };
  if (typeof type !== 'string') return null;
  if (simple.has(type)) return { type };
  if (type === 'player:changeState' && typeof data?.state === 'string' && states.has(data.state))
    return { type, state: data.state };
  if (type === 'player:currentTime' && typeof data?.time === 'number' && Number.isFinite(data.time) && data.time >= 0)
    return { type, time: Math.round(data.time * 10) / 10 };
  if (type === 'player:error') {
    const code = String(data?.code ?? 'unknown');
    return { type, code: /^[\w-]{1,40}$/.test(code) ? code : 'unknown' };
  }
  return null;
}

export type TrailerBrowserConditions = {
  visible: boolean;
  desktopPointer: boolean;
  reducedMotion: boolean;
  saveData: boolean;
  autoplayPermission: boolean | null;
};
export function readTrailerBrowserConditions(): TrailerBrowserConditions {
  const permissions = (document as Document & {
    permissionsPolicy?: { allowsFeature: (feature: string) => boolean };
    featurePolicy?: { allowsFeature: (feature: string) => boolean };
  });
  const policy = permissions.permissionsPolicy ?? permissions.featurePolicy;
  let autoplayPermission: boolean | null = null;
  try { autoplayPermission = policy?.allowsFeature('autoplay') ?? null; } catch { /* Unsupported policy API. */ }
  return {
    visible: document.visibilityState === 'visible',
    desktopPointer: matchMedia('(hover: hover) and (pointer: fine)').matches,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    saveData: !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
    autoplayPermission,
  };
}

export type TrailerDiagnosticEntry = TrailerDiagnosticEvent & { atMs: number; scope: 'cover' | 'manual' | 'page' };
export function trailerDiagnosticReport(
  source: TrailerSource | null,
  conditions: TrailerBrowserConditions,
  entries: readonly TrailerDiagnosticEntry[],
) {
  return {
    version: 1,
    source: source ? { kind: source.kind, host: new URL(source.url).hostname } : null,
    conditions,
    // Rebuild all entries explicitly: callers cannot accidentally export raw payloads.
    events: entries.slice(-60).map(entry => ({
      atMs: entry.atMs,
      scope: entry.scope,
      type: entry.type,
      ...(entry.state === undefined ? {} : { state: entry.state }),
      ...(entry.time === undefined ? {} : { time: entry.time }),
      ...(entry.code === undefined ? {} : { code: entry.code }),
    })),
  };
}
