/** Capped exponential reconnect delay; jitter avoids a herd after an outage. */
export function liveRetryDelay(attempt: number, random = Math.random) {
  return (
    Math.min(60000, 4000 * 2 ** Math.min(4, Math.max(0, attempt))) +
    Math.floor(random() * 1000)
  );
}
