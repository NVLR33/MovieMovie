'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronRight, Heart } from 'lucide-react';
import type { Film as FilmType } from '@/lib/data';
import type { CatalogView } from '@/lib/catalog-lenses';
import { connectCardSpotlight } from '@/lib/card-spotlight';
import { materialTone } from '@/lib/trailers';
import MaterialCover from './material-cover';
import { useMaterialView } from './material-view';
import { useCollectionAction, useFavoriteIds, useWatchedIds } from '../shared/collection-context';

export function FilmCard({
  film,
  go,
  rank,
  watched,
  clean = false,
}: {
  film: FilmType;
  go: (url: string) => void;
  rank?: number;
  watched?: boolean;
  clean?: boolean;
}) {
  const primaryGenre = film.genre.split(',')[0]?.trim();

  // если watched не передан — берем из глобального контекста
  const watchedIds = useWatchedIds();
  const isWatched = watched ?? watchedIds.has(film.id);

  const { ids: favoriteIds, toggle: toggleFavorite } = useFavoriteIds();
  const isFavorite = favoriteIds.has(film.id);
  const favoriteAction = useCollectionAction(film.id, 'favorite');

  return (
    <div
      className={`film-card tone-${materialTone(film)}`}
      data-movie-id={film.id}
      role="button"
      tabIndex={0}
      onClick={() => go('/movie/' + film.id)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go('/movie/' + film.id);
        }
      }}
    >
      <MaterialCover film={film} className="poster-wrap" alt={film.title}>
        <span className="card-shade" />
        {rank && <span className="rank-num">{String(rank).padStart(2, '0')}</span>}
        {!clean && isWatched && (
          <span className="card-watched-badge">
            <CheckCircle2 size={14} />
          </span>
        )}
        {!clean && (
          <button
            type="button"
            className={`card-favorite-btn ${isFavorite ? 'is-favorite' : ''}`}
            aria-pressed={isFavorite}
            disabled={favoriteAction.pending}
            aria-busy={favoriteAction.pending}
            title={isFavorite ? 'Убрать из любимого' : 'Добавить в любимое'}
            aria-label={isFavorite ? 'Убрать из любимого' : 'Добавить в любимое'}
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(film.id);
            }}
          >
            <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        )}
      </MaterialCover>
      <div className="card-info">
        <h3>{film.title}</h3>
        <p>
          {film.year} <span>·</span> {film.category} <span>·</span>{' '}
          {['Сериал', 'Мультсериал', 'Аниме-сериал'].includes(film.category) && film.episodes
            ? `${film.episodes} сер.`
            : `${film.duration} мин`}
        </p>
        <p className="card-list-description">{film.description}</p>
        {!clean && (
          <div className="card-tags">
            {primaryGenre && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  go('/catalog?search=' + encodeURIComponent(primaryGenre));
                }}
              >
                {primaryGenre}
              </button>
            )}
            {film.studio &&
              film.studio.split(',').map((st, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    go('/catalog?search=' + encodeURIComponent(st.trim()));
                  }}
                >
                  {st.trim()}
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function FilmGrid({
  films,
  go,
  watchedIds,
  clean = false,
  selectable = false,
  layout,
  en = false,
}: {
  films: FilmType[];
  go: (url: string) => void;
  watchedIds?: Set<number>;
  clean?: boolean;
  selectable?: boolean;
  layout?: CatalogView;
  en?: boolean;
}) {
  const [sharedView] = useMaterialView();
  const view = layout || sharedView;
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (track.current) return connectCardSpotlight(track.current);
  }, [films]);
  const [edges, setEdges] = useState({ start: true, end: false });
  useEffect(() => {
    const element = track.current;
    if (layout !== 'shelf' || !element) return;
    const measure = () =>
      setEdges({
        start: element.scrollLeft <= 2,
        end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 2,
      });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', measure);
    };
  }, [layout, films]);
  const move = (direction: number) =>
    track.current?.scrollBy({
      left: direction * track.current.clientWidth * 0.8,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  return (
    <>
      {layout === 'shelf' && (
        <div className="catalog-shelf-controls">
          <span>
            {films.length} · {en ? 'stories on the shelf' : 'историй на полке'}
          </span>
          <button
            type="button"
            disabled={edges.start}
            aria-label={en ? 'Previous shelf titles' : 'Листать кинополку назад'}
            onClick={() => move(-1)}
          >
            <ChevronRight size={18} style={{ transform: 'rotate(180deg)' }} />
          </button>
          <button
            type="button"
            disabled={edges.end}
            aria-label={en ? 'Next shelf titles' : 'Листать кинополку вперёд'}
            onClick={() => move(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
      <div
        ref={track}
        className={`film-grid material-view-${selectable ? view : 'cards'}`}
        tabIndex={layout === 'shelf' ? 0 : undefined}
        role={layout === 'shelf' ? 'region' : undefined}
        aria-label={layout === 'shelf' ? (en ? 'Film shelf' : 'Кинополка') : undefined}
        onKeyDown={
          layout === 'shelf'
            ? (event) => {
                if (
                  event.target === event.currentTarget &&
                  ['ArrowLeft', 'ArrowRight'].includes(event.key)
                ) {
                  event.preventDefault();
                  move(event.key === 'ArrowLeft' ? -1 : 1);
                }
              }
            : undefined
        }
      >
        {films.map((f) => (
          <FilmCard key={f.id} film={f} go={go} clean={clean} watched={watchedIds?.has(f.id)} />
        ))}
      </div>
    </>
  );
}
