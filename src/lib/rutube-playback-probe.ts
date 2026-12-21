/** An explicit, in-memory diagnostic only. Not viewing proof, rewards or analytics. */
export type RutubeProbeEvent = {
  type: string;
  known: boolean;
  state?: string;
  position?: number;
  duration?: number;
};
export type RutubeProbeEntry = RutubeProbeEvent & { atMs: number };
const states = new Set([
  "playing",
  "pause",
  "paused",
  "stopped",
  "completed",
  "buffering",
  "seeking",
  "seeked",
  "lockScreenOn",
  "lockScreenOff",
]);
const known = new Set([
  "player:init",
  "player:ready",
  "player:changeState",
  "player:currentTime",
  "player:durationChange",
  "player:playStart",
  "player:playComplete",
  "player:error",
]);
const safeSeconds = (value: unknown) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 2678400
    ? Math.round(value * 10) / 10
    : undefined;
export function rutubePlaybackProbeEvent(
  event: Pick<MessageEvent, "origin" | "source" | "data">,
  frame: Pick<HTMLIFrameElement, "contentWindow">,
): RutubeProbeEvent | null {
  if (
    event.origin !== "https://rutube.ru" ||
    !frame.contentWindow ||
    event.source !== frame.contentWindow
  )
    return null;
  let payload: unknown = event.data;
  if (typeof payload === "string") {
    if (payload.length > 8192) return null;
    try {
      payload = JSON.parse(payload);
    } catch {
      return null;
    }
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload))
    return null;
  const { type, data } = payload as { type?: unknown; data?: unknown };
  // Unknown payloads are not logged. Only bounded event names in provider namespaces
  // are visible, so a human can identify missing adapters without copying raw messages.
  if (
    typeof type !== "string" ||
    !/^(player|ad|advertisement):[A-Za-z][A-Za-z0-9]{0,39}$/.test(type)
  )
    return null;
  const result: RutubeProbeEvent = { type, known: known.has(type) };
  const fields =
    data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  if (
    type === "player:changeState" &&
    typeof fields.state === "string" &&
    states.has(fields.state)
  )
    result.state = fields.state;
  if (type === "player:currentTime") {
    const position = safeSeconds(fields.time);
    if (position !== undefined) result.position = position;
  }
  if (type === "player:durationChange") {
    const duration = safeSeconds(fields.duration);
    if (duration !== undefined) result.duration = duration;
  }
  return result;
}
export function appendRutubeProbe(
  entries: readonly RutubeProbeEntry[],
  event: RutubeProbeEvent,
  atMs: number,
): RutubeProbeEntry[] {
  if (!Number.isFinite(atMs) || atMs < 0) return [...entries];
  const last = entries.at(-1);
  // Playback position can arrive very frequently; at most one consecutive sample/sec.
  if (
    event.type === "player:currentTime" &&
    last?.type === event.type &&
    atMs - last.atMs < 1000
  )
    return [...entries];
  return [...entries.slice(-79), { ...event, atMs: Math.round(atMs) }];
}
export function rutubeProbeReport(entries: readonly RutubeProbeEntry[]) {
  return {
    version: 1,
    provider: "Rutube",
    scope: "manual-main-player",
    viewingProof: false,
    events: entries.slice(-80).flatMap((entry) => {
      // Re-validate and rebuild even the diagnostic buffer at export, never spread it.
      if (
        !Number.isFinite(entry.atMs) ||
        entry.atMs < 0 ||
        !/^(player|ad|advertisement):[A-Za-z][A-Za-z0-9]{0,39}$/.test(
          entry.type,
        )
      )
        return [];
      return [
        {
          atMs: Math.round(entry.atMs),
          type: entry.type,
          known: known.has(entry.type),
          ...(entry.state && states.has(entry.state)
            ? { state: entry.state }
            : {}),
          ...(entry.type === "player:currentTime" &&
          safeSeconds(entry.position) !== undefined
            ? { position: safeSeconds(entry.position) }
            : {}),
          ...(entry.type === "player:durationChange" &&
          safeSeconds(entry.duration) !== undefined
            ? { duration: safeSeconds(entry.duration) }
            : {}),
        },
      ];
    }),
  };
}
