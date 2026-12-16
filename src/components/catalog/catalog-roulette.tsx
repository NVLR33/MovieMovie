'use client';
import { useRef } from 'react';
import type { Film } from '@/lib/data';
import { SpinStage } from './cinema-roulette';

/** The same cinematic reel, scoped to the catalogue's actual current selection. */
export default function CatalogRoulette({
  films,
  savedIds,
  signedIn,
  en,
  open,
  auth,
  bookmark,
}: {
  films: Film[];
  savedIds: ReadonlySet<number>;
  signedIn: boolean;
  en: boolean;
  open: (id: number) => void;
  auth: () => void;
  bookmark: (id: number) => Promise<boolean>;
}) {
  const history = useRef<number[]>([]);
  return (
    <section
      className="catalog-roulette cinematic-roulette"
      aria-label={
        en
          ? 'Cinema roulette from your selection'
          : 'Кинорулетка из текущей выборки'
      }
    >
      <header className="cinematic-roulette-heading">
        <div>
          <span className="eyebrow">
            {en ? 'LET CHANCE DIRECT' : 'ДОВЕРЬ ВЫБОР СЛУЧАЮ'}
          </span>
          <h2>
            {en ? 'Your selection. One story.' : 'Твоя подборка. Одна история.'}
          </h2>
          <p>
            {en
              ? `${films.length} titles · only the current catalogue filters`
              : `В розыгрыше: ${films.length} · только текущие фильтры каталога`}
          </p>
        </div>
      </header>
      <SpinStage
        key={JSON.stringify(films.map((f) => f.id))}
        pool={films}
        getHistory={() => history.current}
        remember={(id) => {
          history.current = [...history.current, id].slice(
            -Math.max(1, films.length),
          );
        }}
        savedIds={savedIds}
        signedIn={signedIn}
        en={en}
        open={open}
        auth={auth}
        bookmark={bookmark}
      />
    </section>
  );
}
