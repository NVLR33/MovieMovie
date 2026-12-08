'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  CircleDot,
  Sparkles,
  Ticket,
  Projector,
  Bookmark,
  Check,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { Film } from '@/lib/data';
import { materialTone } from '@/lib/trailers';
import { catalogTokens } from '@/lib/catalog-filter';
import {
  DEFAULT_ROULETTE_FILTERS,
  ROULETTE_MODES,
  pickRoulette,
  roulettePool,
  type RouletteFilters,
  type RouletteMode,
} from '@/lib/roulette';
import {
  DEFAULT_ROULETTE_STYLES,
  ROULETTE_STYLES,
  ROULETTE_STYLE_THEMES,
  type RouletteStyle,
  ROULETTE_ANIMATION_MS,
  rouletteDisplay,
} from '@/lib/roulette-presentation';
import RouletteMachine, { type RouletteDraw } from './roulette-machines';
import { MediaRating } from '../movie/media-poster';
import MaterialCover from '../movie/material-cover';

const modes = {
  surprise: {
    icon: CircleDot,
    ru: 'Удиви меня',
    en: 'Surprise me',
    sub: 'Весь каталог',
    subEn: 'Entire catalog',
    note: 'Все истории, подходящие под твои фильтры.',
    noteEn: 'All titles matching your filters.',
  },
  unwatched: {
    icon: Sparkles,
    ru: 'Ещё не смотрел',
    en: 'Something new',
    sub: 'Без просмотренного',
    subEn: 'Exclude watched',
    note: 'Без материалов, отмеченных тобой как просмотренные.',
    noteEn: 'Excludes titles you marked as watched.',
  },
  watchlist: {
    icon: Bookmark,
    ru: 'Из «Буду смотреть»',
    en: 'From my watchlist',
    sub: 'Твои планы',
    subEn: 'Your saved plans',
    note: 'Выбираем только из твоего списка «Буду смотреть».',
    noteEn: 'Only titles from your Watch later list.',
  },
  evening: {
    icon: Projector,
    ru: 'На один вечер',
    en: 'One evening',
    sub: 'В пределах времени',
    subEn: 'Within your time limit',
    note: 'Только полнометражное кино с известной длительностью в пределах лимита. Без сериалов.',
    noteEn: 'Feature films with a known runtime within your limit. No series.',
  },
};
export const machines = {
  cylinder: {
    icon: CircleDot,
    ru: 'Барабан',
    en: 'Cylinder',
    title: 'Один выстрел — одна история',
    titleEn: 'One shot, one story',
    action: 'Крутить барабан',
    actionEn: 'Spin the cylinder',
    again: 'Ещё выстрел',
    againEn: 'One more shot',
    reveal: 'Точно в киновечер',
    revealEn: 'Your next story, right on target',
  },
  wheel: {
    icon: CircleDot,
    ru: 'Колесо',
    en: 'Wheel',
    title: 'Большое колесо историй',
    titleEn: 'The grand story wheel',
    action: 'Вращать колесо',
    actionEn: 'Spin the wheel',
    again: 'Ещё один оборот',
    againEn: 'One more turn',
    reveal: 'Колесо выбрало',
    revealEn: 'The wheel has chosen',
  },
  oracle: {
    icon: Sparkles,
    ru: 'Оракул',
    en: 'Oracle',
    title: 'Оракул историй',
    titleEn: 'The story oracle',
    action: 'Спросить оракула',
    actionEn: 'Ask the oracle',
    again: 'Ещё одно предсказание',
    againEn: 'Another prediction',
    reveal: 'Предсказание оракула',
    revealEn: 'The oracle has spoken',
  },
  slots: {
    icon: Ticket,
    ru: 'Джекпот',
    en: 'Jackpot',
    title: 'Твой кино-джекпот',
    titleEn: 'Your cinema jackpot',
    action: 'Запустить барабаны',
    actionEn: 'Roll the reels',
    again: 'Ещё один джекпот',
    againEn: 'Another jackpot',
    reveal: 'Твой кино-джекпот',
    revealEn: 'Your cinema jackpot',
  },
  projector: {
    icon: Projector,
    ru: 'Проектор',
    en: 'Projector',
    title: 'Твой полуночный сеанс',
    titleEn: 'Your midnight screening',
    action: 'Включить проектор',
    actionEn: 'Start the projector',
    again: 'Другой сеанс',
    againEn: 'Another screening',
    reveal: 'Твой сеанс найден',
    revealEn: 'Your screening is ready',
  },
};
type Props = {
  films: Film[];
  watchedIds: ReadonlySet<number>;
  savedIds: ReadonlySet<number>;
  signedIn: boolean;
  en?: boolean;
  close: () => void;
  open: (id: number) => void;
  auth: () => void;
  bookmark: (id: number) => Promise<boolean>;
};

export function SpinStage({
  pool,
  style,
  getHistory,
  remember,
  savedIds,
  signedIn,
  en,
  open,
  auth,
  bookmark,
}: {
  pool: Film[];
  style: RouletteStyle;
  getHistory: () => number[];
  remember: (id: number) => void;
  savedIds: ReadonlySet<number>;
  signedIn: boolean;
  en: boolean;
  open: (id: number) => void;
  auth: () => void;
  bookmark: (id: number) => Promise<boolean>;
}) {
  const [draw, setDraw] = useState<RouletteDraw | null>(null),
    [saving, setSaving] = useState(false),
    [saveError, setSaveError] = useState(false);
  const result = useRef<HTMLHeadingElement>(null),
    spinLock = useRef(false);
  const spinning = draw?.phase === 'spinning';
  const finish = () => {
    spinLock.current = false;
    setDraw((current) => (current ? { ...current, phase: 'done' } : current));
  };
  useEffect(() => {
    if (!spinning) return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const changed = () => {
      if (media.matches) finish();
    };
    const timer = setTimeout(finish, ROULETTE_ANIMATION_MS[style] + 100);
    media.addEventListener('change', changed);
    return () => {
      clearTimeout(timer);
      media.removeEventListener('change', changed);
    };
  }, [spinning, draw?.serial, style]);
  useEffect(() => {
    if (draw?.phase === 'done') result.current?.focus({ preventScroll: true });
  }, [draw?.phase, draw?.serial]);
  const spin = () => {
    if (spinLock.current) return;
    const previous = getHistory(),
      winner = pickRoulette(pool, previous);
    if (!winner) return;
    remember(winner.id);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    spinLock.current = !reduced;
    setSaveError(false);
    setDraw((current) => ({
      items: rouletteDisplay(pool, winner),
      winner,
      phase: reduced ? 'done' : 'spinning',
      serial: (current?.serial || 0) + 1,
    }));
  };
  const theme = machines[style],
    ModeIcon = theme.icon,
    winner = draw?.winner;
  return (
    <div className="rr-stage">
      <div
        className="rr-theatre"
        data-mode={ROULETTE_STYLE_THEMES[style]}
        data-phase={draw?.phase || 'idle'}
      >
        <RouletteMachine
          pool={pool}
          style={style}
          draw={draw}
          en={en}
          onSpin={spin}
          disabled={!!spinning || saving || !pool.length}
        />
        {spinning && (
          <button type="button" className="rr-skip" onClick={finish}>
            {en ? 'Skip animation' : 'Пропустить анимацию'}
            <ArrowRight size={14} />
          </button>
        )}
      </div>
      <div className="rr-status" role="status" aria-live="polite">
        {spinning
          ? en
            ? 'Choosing your next story…'
            : 'Выбираем твою следующую историю…'
          : winner
            ? `${en ? 'Your story' : 'Твоя история'}: ${winner.title}`
            : en
              ? `${pool.length} matching titles · equal chances`
              : `В розыгрыше: ${pool.length} · равные шансы`}
      </div>
      {winner && !spinning ? (
        <article
          className="rr-result"
          data-mode={ROULETTE_STYLE_THEMES[style]}
          data-winner-id={winner.id}
          style={
            {
              '--rr-result-image':
                winner.backdrop || winner.poster
                  ? `url(${JSON.stringify(winner.backdrop || winner.poster)})`
                  : 'none',
            } as CSSProperties
          }
        >
          <MaterialCover
            film={winner}
            alt={winner.title}
            className="rr-result-poster"
            preview={false}
          />
          <div className="rr-result-copy">
            <span className="rr-kicker">
              <ModeIcon size={12} /> {en ? theme.revealEn : theme.reveal}
            </span>
            <h3 ref={result} tabIndex={-1}>
              {winner.title}
            </h3>
            <div className="rr-meta">
              <span className="rr-rating" data-tone={materialTone(winner)}>
                <MediaRating film={winner} />
              </span>
              <span>{winner.year}</span>
              <span>{winner.category}</span>
              {winner.duration > 0 && (
                <span>
                  {winner.duration} {en ? 'min' : 'мин'}
                  {!['Фильм', 'Мультфильм', 'Аниме-фильм'].includes(
                    winner.category,
                  )
                    ? en
                      ? ' / ep.'
                      : ' / серия'
                    : ''}
                </span>
              )}
            </div>
            <p>{winner.genre}</p>
            <div className="rr-result-actions">
              <button
                type="button"
                className="primary-btn"
                onClick={() => open(winner.id)}
              >
                {en ? 'Open material' : 'Открыть материал'}
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                className="outline-btn"
                disabled={saving || savedIds.has(winner.id)}
                onClick={async () => {
                  if (!signedIn) {
                    auth();
                    return;
                  }
                  setSaving(true);
                  setSaveError(false);
                  try {
                    const ok = await bookmark(winner.id);
                    setSaveError(!ok);
                  } catch {
                    setSaveError(true);
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                {savedIds.has(winner.id) ? (
                  <Check size={15} />
                ) : (
                  <Bookmark size={15} />
                )}
                {saving
                  ? en
                    ? 'Saving…'
                    : 'Сохраняем…'
                  : savedIds.has(winner.id)
                    ? en
                      ? 'Saved'
                      : 'В списке'
                    : en
                      ? 'Watch later'
                      : 'Буду смотреть'}
              </button>
            </div>
            {saveError && (
              <p role="alert">
                {en
                  ? 'Could not save. Try again.'
                  : 'Не удалось сохранить. Попробуй ещё раз.'}
              </p>
            )}
          </div>
        </article>
      ) : null}
      <button
        type="button"
        className="primary-btn rr-spin"
        disabled={!pool.length || spinning || saving}
        onClick={spin}
      >
        {draw && !spinning ? <RotateCcw size={18} /> : <Shuffle size={18} />}
        {spinning
          ? en
            ? 'Choosing…'
            : 'Выбираем…'
          : draw
            ? en
              ? theme.againEn
              : theme.again
            : en
              ? theme.actionEn
              : theme.action}
      </button>
    </div>
  );
}

export default function CinemaRoulette({
  films,
  watchedIds,
  savedIds,
  signedIn,
  en = false,
  close,
  open,
  auth,
  bookmark,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null),
    id = useId(),
    history = useRef<Partial<Record<RouletteMode, number[]>>>({});
  const [styles, setStyles] = useState({ ...DEFAULT_ROULETTE_STYLES });
  const [mode, setMode] = useState<RouletteMode>('surprise'),
    [filters, setFilters] = useState<RouletteFilters>({
      ...DEFAULT_ROULETTE_FILTERS,
    });
  useEffect(() => {
    const node = dialog.current,
      previous = document.activeElement,
      overflow = document.body.style.overflow;
    node?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      node?.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  const pool = useMemo(
    () => roulettePool(films, mode, filters, watchedIds, savedIds, signedIn),
    [films, mode, filters, watchedIds, savedIds, signedIn],
  );
  const genres = useMemo(
    () => [...new Set(films.flatMap((f) => catalogTokens(f.genre)))].sort(),
    [films],
  );
  const categories = useMemo(
    () => [...new Set(films.map((f) => f.category))].sort(),
    [films],
  );
  const personal = !signedIn && (mode === 'unwatched' || mode === 'watchlist'),
    style = styles[mode],
    scene = ROULETTE_STYLE_THEMES[style],
    theme = machines[style];
  const update = <K extends keyof RouletteFilters>(
    key: K,
    value: RouletteFilters[K],
  ) => setFilters((current) => ({ ...current, [key]: value }));
  // A catalog/user/filter change invalidates the draw and cleans up its animation timer.
  const stageKey = JSON.stringify([
    mode,
    style,
    filters,
    pool.map((f) => [f.id, f.poster, f.title, f.rating]),
    signedIn,
  ]);
  return createPortal(
    <dialog
      ref={dialog}
      className="cinema-roulette"
      data-mode={scene}
      data-source={mode}
      data-style={style}
      aria-labelledby={id}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], select:not(:disabled), input:not(:disabled), summary, [tabindex="0"]',
          ),
        ].filter(
          (node) =>
            node.getClientRects().length > 0 &&
            getComputedStyle(node).visibility !== 'hidden',
        );
        const first = controls[0],
          last = controls.at(-1),
          active = document.activeElement;
        if (!first || !last) {
          event.preventDefault();
          return;
        }
        if (
          !controls.includes(active as HTMLElement) ||
          (event.shiftKey ? active === first : active === last)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const r = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < r.left ||
            event.clientX > r.right ||
            event.clientY < r.top ||
            event.clientY > r.bottom
          )
            close();
        }
      }}
    >
      <header className="rr-header">
        <span className="rr-kicker">
          <span className="brand-name">moviemovie</span> /{' '}
          {en ? 'CINEMA CHANCE' : 'КИНОСЛУЧАЙ'}
        </span>
        <button
          type="button"
          className="rr-close"
          aria-label={en ? 'Close roulette' : 'Закрыть рулетку'}
          onClick={close}
        >
          <X size={20} />
        </button>
        <h2 id={id}>{en ? theme.titleEn : theme.title}</h2>
        <p>{en ? modes[mode].noteEn : modes[mode].note}</p>
      </header>
      <h3 className="rr-choice-heading">
        {en ? '01 / Choose a source' : '01 / Откуда выбираем'}
      </h3>
      <div
        className="rr-modes"
        role="group"
        aria-label={en ? 'Title source' : 'Источник историй'}
      >
        {ROULETTE_MODES.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            data-mode={value}
            onClick={() => setMode(value)}
          >
            <span aria-hidden="true">
              {(() => {
                const Icon = modes[value].icon;
                return <Icon size={23} />;
              })()}
            </span>
            <b>{en ? modes[value].en : modes[value].ru}</b>
            <small>{en ? modes[value].subEn : modes[value].sub}</small>
          </button>
        ))}
      </div>
      <section className="rr-style-picker" aria-labelledby={`${id}-styles`}>
        <div className="rr-style-heading">
          <h3 className="rr-choice-heading" id={`${id}-styles`}>
            {en ? '02 / Choose a roulette look' : '02 / Как выбираем'}
          </h3>
          <span>
            {en ? 'Any look · same selection' : 'Любой вид · та же выборка'}
          </span>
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
                data-style={value}
                data-mode={ROULETTE_STYLE_THEMES[value]}
                aria-pressed={style === value}
                onClick={() =>
                  setStyles((current) => ({ ...current, [mode]: value }))
                }
              >
                <Icon size={17} aria-hidden="true" />
                <span>{en ? item.en : item.ru}</span>
                {style === value && <Check size={13} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <p>
          {en
            ? 'Changes the scene, not the eligible titles. Each source keeps its look while this window is open.'
            : 'Меняется оформление, а не состав выборки. Пока окно открыто, каждая категория помнит свой вид.'}
        </p>
      </section>
      <details className="rr-filters">
        <summary>
          <SlidersHorizontal size={14} />
          {en ? 'Fine-tune your choice' : 'Настроить выбор'}
          {(filters.category !== 'all' ||
            filters.genre !== 'all' ||
            filters.minRating > 0) &&
            ' •'}
        </summary>
        <div className="rr-filter-grid">
          <label>
            {en ? 'Format' : 'Формат'}
            <select
              aria-label={en ? 'Format' : 'Формат'}
              value={filters.category}
              onChange={(e) => update('category', e.target.value)}
            >
              <option value="all">{en ? 'All formats' : 'Все форматы'}</option>
              {categories.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            {en ? 'Genre' : 'Жанр'}
            <select
              aria-label={en ? 'Genre' : 'Жанр'}
              value={filters.genre}
              onChange={(e) => update('genre', e.target.value)}
            >
              <option value="all">{en ? 'All genres' : 'Все жанры'}</option>
              {genres.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            {en ? 'Minimum rating' : 'Рейтинг от'}
            <select
              aria-label={en ? 'Minimum rating' : 'Рейтинг от'}
              value={filters.minRating}
              onChange={(e) => update('minRating', Number(e.target.value))}
            >
              <option value={0}>
                {en ? 'Any / unrated' : 'Любой / без оценки'}
              </option>
              {[7, 8, 9].map((value) => (
                <option key={value} value={value}>
                  {value}+
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="outline-btn"
            onClick={() => setFilters({ ...DEFAULT_ROULETTE_FILTERS })}
          >
            {en ? 'Reset filters' : 'Сбросить фильтры'}
          </button>
        </div>
      </details>
      {mode === 'evening' && (
        <label className="rr-runtime">
          {en ? 'Time for a film' : 'Время на фильм'}
          <select
            aria-label={en ? 'Time for a film' : 'Время на фильм'}
            value={filters.maxMinutes}
            onChange={(e) => update('maxMinutes', Number(e.target.value))}
          >
            {[90, 120, 150, 180].map((value) => (
              <option key={value} value={value}>
                {en ? 'Up to' : 'До'} {value} {en ? 'min' : 'мин'}
              </option>
            ))}
          </select>
        </label>
      )}
      {(personal || !pool.length) && (
        <div className="rr-preview">
          <span className="rr-preview-note">
            {en
              ? 'Preview · this look works with any source'
              : 'Превью · этот вид доступен в каждой категории'}
          </span>
          <div className="rr-theatre" data-mode={scene} data-phase="idle">
            <RouletteMachine pool={[]} style={style} draw={null} en={en} />
          </div>
        </div>
      )}
      {personal ? (
        <div className="rr-empty" role="status">
          <b>{en ? 'Your personal cinema' : 'Твоя личная подборка'}</b>
          <p>
            {en
              ? 'Sign in to use your watched titles and watchlist.'
              : 'Войди, чтобы использовать свои просмотры и список «Буду смотреть».'}
          </p>
          <button type="button" className="primary-btn" onClick={auth}>
            {en ? 'Sign in' : 'Войти'}
          </button>
        </div>
      ) : !pool.length ? (
        <div className="rr-empty" role="status">
          <b>
            {en ? 'No matching stories yet' : 'Пока нет подходящих историй'}
          </b>
          <p>
            {mode === 'watchlist'
              ? en
                ? 'Add titles to Watch later or relax your filters.'
                : 'Добавь материалы в «Буду смотреть» или ослабь фильтры.'
              : mode === 'unwatched'
                ? en
                  ? 'Everything matching is watched. Change the filters or mode.'
                  : 'Всё подходящее уже просмотрено. Измени фильтры или режим.'
                : mode === 'evening'
                  ? en
                    ? 'Try more time or different filters. Unknown runtimes and series are excluded.'
                    : 'Увеличь время или измени фильтры. Сериалы и материалы без длительности не участвуют.'
                  : en
                    ? 'Change your filters or add materials to the catalog.'
                    : 'Измени фильтры или добавь материалы в каталог.'}
          </p>
          <button
            type="button"
            className="outline-btn"
            onClick={() => setFilters({ ...DEFAULT_ROULETTE_FILTERS })}
          >
            {en ? 'Reset filters' : 'Сбросить фильтры'}
          </button>
        </div>
      ) : (
        <SpinStage
          key={stageKey}
          pool={pool}
          style={style}
          getHistory={() => history.current[mode] || []}
          remember={(id) => {
            history.current = {
              ...history.current,
              [mode]: [
                ...(history.current[mode] || []).filter((id) =>
                  pool.some((film) => film.id === id),
                ),
                id,
              ].slice(-Math.max(pool.length, 1)),
            };
          }}
          savedIds={savedIds}
          signedIn={signedIn}
          en={en}
          open={open}
          auth={auth}
          bookmark={bookmark}
        />
      )}
      <footer className="rr-footnote">
        {en
          ? 'Four sources, four looks. No bets, spending, autoplay or sound.'
          : 'Четыре источника, четыре вида рулетки. Без ставок, трат, автовоспроизведения и звука.'}
      </footer>
    </dialog>,
    document.body,
  );
}
