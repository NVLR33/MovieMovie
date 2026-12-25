'use client';

import { createContext, useContext, type ReactNode } from 'react';
import {
  collectionFeedbackKey,
  idleActionFeedback,
  type ActionFeedback,
} from '@/lib/action-feedback';

// One source of collection state for cards, detail pages and profile thumbnails.
// Defaults preserve guest/standalone rendering without importing the app shell.
const WatchedIdsContext = createContext<Set<number>>(new Set<number>());
type FavoriteContextValue = {
  ids: Set<number>;
  toggle: (movieId: number) => void;
  isAuthenticated: boolean;
};
const FavoriteIdsContext = createContext<FavoriteContextValue>({
  ids: new Set<number>(),
  toggle: () => {},
  isAuthenticated: false,
});

const CollectionActionsContext = createContext<{
  actorId: number | null;
  states: Record<string, ActionFeedback>;
}>({ actorId: null, states: {} });
export function useCollectionAction(
  movieId: number,
  kind: 'bookmark' | 'favorite' | 'watch',
) {
  const { actorId, states } = useContext(CollectionActionsContext);
  return (
    states[collectionFeedbackKey(actorId, movieId, kind)] || idleActionFeedback
  );
}

export const useWatchedIds = () => useContext(WatchedIdsContext);
export const useFavoriteIds = () => useContext(FavoriteIdsContext);

export function CollectionProvider({
  watchedIds,
  favoriteIds,
  toggleFavorite,
  isAuthenticated,
  actorId = null,
  actionStates = {},
  children,
}: {
  watchedIds: Set<number>;
  favoriteIds: Set<number>;
  toggleFavorite: (movieId: number) => void;
  isAuthenticated: boolean;
  actorId?: number | null;
  actionStates?: Record<string, ActionFeedback>;
  children?: ReactNode;
}) {
  return (
    <CollectionActionsContext.Provider
      value={{ actorId, states: actionStates }}
    >
      <WatchedIdsContext.Provider value={watchedIds}>
        <FavoriteIdsContext.Provider
          value={{ ids: favoriteIds, toggle: toggleFavorite, isAuthenticated }}
        >
          {children}
        </FavoriteIdsContext.Provider>
      </WatchedIdsContext.Provider>
    </CollectionActionsContext.Provider>
  );
}
