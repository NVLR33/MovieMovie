import type { Data } from '@/components/app/app-types';
import { blank } from '@/components/app/empty-data';
import { createActionFeedbackStore } from './action-feedback';
import { RefreshQueue } from './refresh-queue';
import type { PendingCollectionUpdate } from './optimistic-collections';
type Setter<T> = T | ((current: T) => T);

/** Per-layout memory only. Each SSR request/browser tree gets its own instance. */
export function createMovieSessionStore(initialData: Data = blank) {
  let snapshot = {
    serverData: initialData,
    optimisticUpdates: {} as Record<string, PendingCollectionUpdate>,
  };
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setData(value: Setter<Data>) {
      snapshot = {
        ...snapshot,
        serverData:
          typeof value === 'function' ? value(snapshot.serverData) : value,
      };
      notify();
    },
    setOptimisticUpdates(
      value: Setter<Record<string, PendingCollectionUpdate>>,
    ) {
      snapshot = {
        ...snapshot,
        optimisticUpdates:
          typeof value === 'function'
            ? value(snapshot.optimisticUpdates)
            : value,
      };
      notify();
    },
    collectionFeedback: createActionFeedbackStore(),
    pendingActions: { current: new Set<string>() },
    refreshVersion: { current: 0 },
    refreshQueue: { current: new RefreshQueue() },
    pulseQueue: { current: new RefreshQueue() },
  };
}
