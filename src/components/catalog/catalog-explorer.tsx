'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCheck,
  Clock3,
  Copy,
  Film,
  Grid2X2,
  LayoutGrid,
  List,
  Newspaper,
  Projector,
  RectangleHorizontal,
  Telescope,
  Timer,
  Undo2,
} from 'lucide-react';
import type { Film as Material } from '@/lib/data';
import { browserStorage, copyText } from '@/lib/browser-preferences';
import {
  catalogQuery,
  catalogTokens,
  filterCatalog,
  type CatalogOptions,
} from '@/lib/catalog-filter';
import {
  CATALOG_ERAS,
  CATALOG_ROUTES,
  CATALOG_RUNTIME,
  DEFAULT_CATALOG_LENSES,
  parseCatalogView,
  type CatalogView,
} from '@/lib/catalog-lenses';

let memory: CatalogView | null = null;
function currentView() {
  return parseCatalogView(
    memory ||
      browserStorage.getItem('mg_catalog_view') ||
      browserStorage.getItem('mg_material_view'),
  );
}
function subscribe(callback: () => void) {
  const storage = (event: StorageEvent) => {
    if (
      event.key === null ||
      ['mg_catalog_view', 'mg_material_view'].includes(event.key)
    ) {
      memory = null;
      callback();
    }
  };
  window.addEventListener('mg-catalog-view', callback);
  window.addEventListener('storage', storage);
  return () => {
    window.removeEventListener('mg-catalog-view', callback);
    window.removeEventListener('storage', storage);
  };
}
export function useCatalogView() {
  const view = useSyncExternalStore(
    subscribe,
    currentView,
    () => 'cards' as CatalogView,
  );
  return [
    view,
    (next: CatalogView) => {
      memory = next;
      browserStorage.setItem('mg_catalog_view', next);
      window.dispatchEvent(new Event('mg-catalog-view'));
    },
  ] as const;
}
export function CatalogViewControls({ en }: { en: boolean }) {
  const [view, setView] = useCatalogView();
  return (
    <div
      className="material-view-control catalog-view-control"
      role="group"
      aria-label={en ? 'Catalog layout' : 'Вид каталога'}
    >
      {(
        [
          ['cards', 'Карточки', 'Cards', LayoutGrid],
          ['compact', 'Постеры', 'Posters', Grid2X2],
          ['list', 'Список', 'List', List],
          ['editorial', 'Журнал', 'Journal', Newspaper],
          ['shelf', 'Кинополка', 'Film shelf', RectangleHorizontal],
        ] as const
      ).map(([id, ru, english, Icon]) => (
        <button
          type="button"
          key={id}
          aria-pressed={view === id}
          onClick={() => setView(id)}
        >
          <Icon size={15} aria-hidden="true" />
          <span>{en ? english : ru}</span>
          {(id === 'editorial' || id === 'shelf') && <i aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}
export function CatalogRoutes({
  films,
  options,
  watchedIds,
  en,
  onChange,
}: {
  films: Material[];
  options: CatalogOptions;
  watchedIds: ReadonlySet<number>;
  en: boolean;
  onChange: (options: CatalogOptions) => void;
}) {
  const counts = useMemo(
    () =>
      CATALOG_ROUTES.map(
        (route) =>
          filterCatalog(
            films,
            { ...options, [route.field]: route.value },
            watchedIds,
          ).length,
      ),
    [films, options, watchedIds],
  );
  const icons = [Timer, Telescope, Projector, Film];
  return (
    <section
      className="catalog-routes"
      aria-label={en ? 'Ways into cinema' : 'Маршруты в кино'}
    >
      <div className="catalog-routes-intro">
        <span className="eyebrow">
          {en ? 'TAKE A DIFFERENT ROUTE' : 'ПОЙТИ ДРУГИМ ПУТЁМ'}
        </span>
        <span>
          {en
            ? 'A starting point, not another endless list.'
            : 'Одна идея — и выбор становится ближе.'}
        </span>
      </div>
      <div className="catalog-route-track">
        {CATALOG_ROUTES.map((route, index) => {
          const active = options[route.field] === route.value;
          const Icon = icons[index];
          return (
            <button
              key={route.id}
              type="button"
              className="catalog-route"
              data-route={route.id}
              aria-pressed={active}
              onClick={() =>
                onChange({
                  ...options,
                  [route.field]: active
                    ? DEFAULT_CATALOG_LENSES[route.field]
                    : route.value,
                })
              }
            >
              <span className="catalog-route-top">
                <Icon size={21} strokeWidth={1.5} />
                <span>
                  {active ? (
                    <Check size={13} />
                  ) : (
                    String(index + 1).padStart(2, '0')
                  )}
                </span>
              </span>
              <strong>{en ? route.en : route.ru}</strong>
              <small>{en ? route.noteEn : route.note}</small>
              <span className="catalog-route-bottom">
                <span>
                  {counts[index]} {en ? 'matches' : 'в выборке'}
                </span>
                <ArrowUpRight size={15} />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
export function CatalogLensFields({
  films,
  options,
  en,
  onChange,
}: {
  films: Material[];
  options: CatalogOptions;
  en: boolean;
  onChange: (patch: Partial<CatalogOptions>) => void;
}) {
  const countries = [
    ...new Set([
      ...films.flatMap((film) => catalogTokens(film.country)),
      ...(options.country !== 'all' ? [options.country] : []),
    ]),
  ].sort((a, b) => a.localeCompare(b, en ? 'en' : 'ru'));
  return (
    <>
      <label>
        <span>{en ? 'Feature runtime' : 'Длительность фильма'}</span>
        <select
          aria-label={en ? 'Feature runtime' : 'Длительность фильма'}
          data-filter-active={options.runtime !== 'all'}
          value={options.runtime}
          onChange={(event) =>
            onChange({
              runtime: event.target.value as CatalogOptions['runtime'],
            })
          }
        >
          {CATALOG_RUNTIME.map((item) => (
            <option key={item.id} value={item.id}>
              {en ? item.en : item.ru}
            </option>
          ))}
        </select>
        <small className="catalog-field-hint">
          {en
            ? 'Feature films only. Unknown runtimes excluded when filtered.'
            : 'Только полный метр. При выборе лимита — без неизвестной длительности.'}
        </small>
      </label>
      <label>
        <span>{en ? 'Cinema era' : 'Эпоха кино'}</span>
        <select
          aria-label={en ? 'Cinema era' : 'Эпоха кино'}
          data-filter-active={options.era !== 'all'}
          value={options.era}
          onChange={(event) =>
            onChange({ era: event.target.value as CatalogOptions['era'] })
          }
        >
          {CATALOG_ERAS.map((item) => (
            <option key={item.id} value={item.id}>
              {en ? item.en : item.ru}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{en ? 'Production country' : 'Страна производства'}</span>
        <select
          aria-label={en ? 'Production country' : 'Страна производства'}
          data-filter-active={options.country !== 'all'}
          value={options.country}
          onChange={(event) => onChange({ country: event.target.value })}
        >
          <option value="all">{en ? 'All countries' : 'Все страны'}</option>
          {countries.map((country) => (
            <option key={country}>{country}</option>
          ))}
        </select>
      </label>
      <label>
        <span>{en ? 'Preview' : 'Знакомство с фильмом'}</span>
        <select
          aria-label={en ? 'Trailer availability' : 'Наличие трейлера'}
          data-filter-active={options.trailer !== 'all'}
          value={options.trailer}
          onChange={(event) =>
            onChange({
              trailer: event.target.value as CatalogOptions['trailer'],
            })
          }
        >
          <option value="all">
            {en ? 'With or without a trailer' : 'С трейлером и без'}
          </option>
          <option value="yes">{en ? 'Has a trailer' : 'Есть трейлер'}</option>
        </select>
      </label>
    </>
  );
}
export function CatalogSelectionActions({
  options,
  en,
  undo,
  onUndo,
}: {
  options: CatalogOptions;
  en: boolean;
  undo: boolean;
  onUndo: () => void;
}) {
  const selection = catalogQuery(options);
  const [copied, setCopied] = useState({ selection: '', en, message: '' });
  const notice =
    copied.selection === selection && copied.en === en ? copied.message : '';
  return (
    <div className="catalog-selection-actions">
      <button type="button" disabled={!undo} onClick={onUndo}>
        <Undo2 size={14} />
        {en ? 'Undo filter' : 'Шаг назад'}
      </button>
      <button
        type="button"
        onClick={async () => {
          const query = selection;
          const url = new URL('/catalog', location.origin);
          url.search = query;
          const ok = await copyText(url.href);
          setCopied({
            selection,
            en,
            message: ok
              ? en
                ? 'Selection link copied'
                : 'Ссылка на выборку скопирована'
              : en
                ? 'Could not copy. Please try again.'
                : 'Не удалось скопировать. Попробуй ещё раз.',
          });
        }}
      >
        {notice.includes('copied') || notice.includes('скопирована') ? (
          <CheckCheck size={14} />
        ) : (
          <Copy size={14} />
        )}{' '}
        {en ? 'Share selection' : 'Ссылка на выборку'}
      </button>
      <span role="status" aria-live="polite">
        {notice}
      </span>
    </div>
  );
}
export function CatalogViewNote({
  view,
  en,
}: {
  view: CatalogView;
  en: boolean;
}) {
  return (
    <p className="catalog-view-note">
      <Clock3 size={12} />
      {view === 'shelf'
        ? en
          ? 'Browse the shelf with the arrow buttons, swipe or Shift + wheel.'
          : 'Листай полку стрелками, свайпом или Shift + колёсиком.'
        : view === 'editorial'
          ? en
            ? 'A little more story before you choose. Open any card for a quick look.'
            : 'Чуть больше истории до выбора. Открой карточку для быстрого взгляда.'
          : en
            ? 'Open a story without losing your selection or your place.'
            : 'Открывай истории, не теряя выборку и место в каталоге.'}
    </p>
  );
}
