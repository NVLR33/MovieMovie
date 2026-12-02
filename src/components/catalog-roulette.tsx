'use client';
import { useRef, useState } from 'react';
import type { Film } from '@/lib/data';
import {
  ROULETTE_STYLES,
  ROULETTE_STYLE_THEMES,
  type RouletteStyle,
} from '@/lib/roulette-presentation';
import { machines, SpinStage } from './cinema-roulette';

/** The same draw engine as the global roulette, scoped to the catalog's real results. */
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
  const [style, setStyle] = useState<RouletteStyle>('wheel');
  const history = useRef<number[]>([]);
  return (
    <section
      className="catalog-roulette"
      data-mode={ROULETTE_STYLE_THEMES[style]}
      aria-label={
        en
          ? 'Cinema roulette from your selection'
          : 'Кинорулетка из текущей выборки'
      }
    >
      <div className="catalog-roulette-heading">
        <b>{en ? 'Let chance choose' : 'Доверь выбор случаю'}</b>
        <p>
          {en
            ? `${films.length} titles · only the current catalog filters`
            : `В розыгрыше: ${films.length} · только текущие фильтры каталога`}
        </p>
      </div>
      <div
        className="rr-styles"
        role="group"
        aria-label={en ? 'Roulette look' : 'Вид рулетки'}
      >
        {ROULETTE_STYLES.map((value) => {
          const item = machines[value],
            Icon = item.icon;
          return (
            <button
              type="button"
              key={value}
              data-mode={ROULETTE_STYLE_THEMES[value]}
              aria-pressed={style === value}
              onClick={() => setStyle(value)}
            >
              <Icon size={17} />
              <span>{en ? item.en : item.ru}</span>
            </button>
          );
        })}
      </div>
      <SpinStage
        key={JSON.stringify([style, films.map((f) => f.id)])}
        pool={films}
        style={style}
        getHistory={() => history.current}
        remember={(id) => {
          history.current = [...history.current, id].slice(-20);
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
