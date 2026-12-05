'use client';

import { createContext, useContext, type ReactNode } from 'react';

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

export const useWatchedIds = () => useContext(WatchedIdsContext);
export const useFavoriteIds = () => useContext(FavoriteIdsContext);

export function CollectionProvider({
  watchedIds,
  favoriteIds,
  toggleFavorite,
  isAuthenticated,
  children,
}: {
  watchedIds: Set<number>;
  favoriteIds: Set<number>;
  toggleFavorite: (movieId: number) => void;
  isAuthenticated: boolean;
  children?: ReactNode;
}) {
  return (
    <WatchedIdsContext.Provider value={watchedIds}>
      <FavoriteIdsContext.Provider
        value={{ ids: favoriteIds, toggle: toggleFavorite, isAuthenticated }}
      >
        {children}
      </FavoriteIdsContext.Provider>
    </WatchedIdsContext.Provider>
  );
}
