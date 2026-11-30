/** One bounded public value; no user/session keys, no error caching, no stale-on-error. */
export class ExpiringResource<T> {
  private value: { data: T; until: number } | undefined;
  private flight: Promise<T> | undefined;
  private generation = 0;
  constructor(private readonly clock: () => number = Date.now) {}

  invalidate() {
    this.generation++;
    this.value = undefined;
    // A read begun before a write cannot become the next cached value.
    this.flight = undefined;
  }

  get(load: () => Promise<T>, ttlMs: number): Promise<T> {
    if (ttlMs <= 0) this.value = undefined;
    if (this.value && this.value.until > this.clock() && ttlMs > 0)
      return Promise.resolve(this.value.data);
    if (this.flight) return this.flight;
    const version = this.generation;
    const promise = Promise.resolve()
      .then(load)
      .then((data) => {
        if (this.generation === version && ttlMs > 0)
          this.value = { data, until: this.clock() + ttlMs };
        return data;
      })
      .finally(() => {
        if (this.flight === promise) this.flight = undefined;
      });
    this.flight = promise;
    return promise;
  }
}
