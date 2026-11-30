/** Serialize reads and collapse bursts to one trailing read using the latest caller's closure.
 * Unlike dropping duplicates, the trailing read observes writes completed during an older request.
 */
export class RefreshQueue {
  private flight: Promise<void> | undefined;
  private pending: (() => Promise<void>) | undefined;

  run(task: () => Promise<void>): Promise<void> {
    this.pending = task;
    if (this.flight) return this.flight;
    this.flight = Promise.resolve().then(async () => {
      try {
        while (this.pending) {
          const next = this.pending;
          this.pending = undefined;
          await next();
        }
      } finally {
        // Clear within the same continuation, not a later .finally microtask
        // which could discard a newly queued request between drain and cleanup.
        this.flight = undefined;
        this.pending = undefined;
      }
    });
    return this.flight;
  }
}
