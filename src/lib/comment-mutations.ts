export type CommentMutationKind = 'delete' | 'spoiler' | 'reaction';
export type CommentMutationState = {
  pending: CommentMutationKind | null;
  error: string;
};
type Request = { payload: Record<string, unknown>; success: string };
type Preparation = Request | { error: string } | null;
export type CommentMutationAction = (
  payload: Record<string, unknown>,
  success?: string,
) => Promise<boolean>;
export const idleCommentMutation: CommentMutationState = {
  pending: null,
  error: '',
};

/** One mounted discussion owns this store, above the drawer portal. No global/durable state. */
export function createCommentMutationStore() {
  let states: Record<string, CommentMutationState> = {};
  const listeners = new Set<() => void>();
  const update = (key: string, state: CommentMutationState) => {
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
    async run(
      key: string,
      kind: CommentMutationKind,
      prepare: () => Preparation,
      action: CommentMutationAction,
    ) {
      if (states[key]?.pending) return false;
      // Acquire before confirmation and before React renders: both actions share this lock.
      update(key, { pending: kind, error: '' });
      let error = '';
      try {
        const request = prepare();
        if (!request) return false;
        if ('error' in request) {
          error = request.error;
          return false;
        }
        const ok = await action(request.payload, request.success);
        if (!ok)
          error =
            kind === 'delete'
              ? 'Не удалось подтвердить удаление. Проверь обсуждение перед повторной попыткой.'
              : kind === 'spoiler' ? 'Не удалось подтвердить изменение спойлера. Проверь отметку перед повторной попыткой.'
              : 'Не удалось подтвердить реакцию. Проверь счётчик перед повторной попыткой.';
        return ok;
      } catch {
        error =
          'Ошибка соединения. Проверь обсуждение перед повторной попыткой.';
        return false;
      } finally {
        update(key, { pending: null, error });
      }
    },
  };
}
