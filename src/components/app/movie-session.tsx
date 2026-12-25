'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Film } from '@/lib/data';
import { createMovieSessionStore } from '@/lib/movie-session-store';
import { blank } from './empty-data';

const MovieSessionContext = createContext<ReturnType<
  typeof createMovieSessionStore
> | null>(null);

/** Next remounts catch-all pages during navigation; keep writes above that boundary. */
export function MovieSessionProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createMovieSessionStore);
  return (
    <MovieSessionContext.Provider value={store}>
      {children}
    </MovieSessionContext.Provider>
  );
}
export function useMovieSession(initialFilms: Film[]) {
  const shared = useContext(MovieSessionContext);
  const [standalone] = useState(() =>
    createMovieSessionStore({ ...blank, films: initialFilms }),
  );
  return shared || standalone;
}
