export type ActionFeedback = { pending: boolean; error: string };
export const idleActionFeedback: ActionFeedback = { pending: false, error: '' };

/** Per-shell UI feedback and synchronous guard. Not persistence or server idempotency. */
export function createActionFeedbackStore() {
  let states: Record<string, ActionFeedback> = {};
  const listeners = new Set<() => void>();
  const update = (key: string, state: ActionFeedback) => {
    states = { ...states, [key]: state };
    listeners.forEach((listener) => listener());
  };
  return {
    getSnapshot: () => states,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    begin(key: string) {
      if (states[key]?.pending) return false;
      update(key, { pending: true, error: '' });
      return true;
    },
    finish(key: string, error = '') {
      update(key, { pending: false, error });
    },
  };
}

export function collectionFeedbackKey(
  actorId: number | null | undefined,
  movieId: number,
  kind: string,
) {
  return `${actorId ?? 'guest'}:${kind}:${movieId}`;
}
