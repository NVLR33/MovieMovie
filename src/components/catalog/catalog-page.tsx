'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Clapperboard,
  Crown,
  Film,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { Film as FilmType } from '@/lib/data';
import {
  catalogTokens,
  filterCatalog,
  parseCatalogOptions,
  catalogGenreCounts,
  catalogCategoryCounts,
  type CatalogOptions,
} from '@/lib/catalog-filter';
import MaterialCover from '../movie/material-cover';
import { rankMaterials } from '@/lib/material-ranking';
import { VIEWING_EMOTIONS } from '@/lib/movie-impressions';
import { catalogGenreChoices } from '@/lib/catalog-genres';
import CatalogScreening from './catalog-screening';
import {
  CatalogRoutes,
  CatalogLensFields,
  CatalogSelectionActions,
  CatalogViewControls,
  CatalogViewNote,
  useCatalogView,
} from './catalog-explorer';
import CatalogDiscovery, {
  CatalogActiveFilters,
  CatalogCategories,
} from './catalog-discovery';
import FilmGrid from '../movie/film-grid';

export default function CatalogPage({
  films,
  go,
  searchValue,
  en,
  canAdd = false,
  onAdd,
  onSuggest,
  watchedIds = new Set(),
  renderRoulette,
}: {
  films: FilmType[];
  go: (s: string) => void;
  searchValue: string;
  en: boolean;
  canAdd?: boolean;
  onAdd?: () => void;
  onSuggest?: () => void;
  watchedIds?: Set<number>;
  renderRoulette: (films: FilmType[]) => ReactNode;
}) {
  const searchParams = useSearchParams();
  const [options, setOptions] = useState(() =>
    parseCatalogOptions(searchParams, searchValue),
  );
  const {
    query,
    category,
    genre,
    studio,
    year,
    sort,
    minRating,
    watchFilter,
    mood,
  } = options;
  const [catalogView] = useCatalogView();
  const [history, setHistory] = useState<CatalogOptions[]>([]);
  const change = (next: CatalogOptions) => {
    if (JSON.stringify(next) === JSON.stringify(options)) return;
    setHistory((previous) => [...previous, options].slice(-20));
    setOptions(next);
  };
  const undo = () => {
    const previous = history.at(-1);
    if (previous) {
      setHistory(history.slice(0, -1));
      setOptions(previous);
    }
  };
  const defaults = parseCatalogOptions({ get: () => null });
  const update = <K extends keyof CatalogOptions>(
    key: K,
    value: CatalogOptions[K],
  ) => change({ ...options, [key]: value });
  const reset = () => change(defaults);
  const [filtersOpen, setFiltersOpen] = useState(() =>
    [
      'genre',
      'studio',
      'year',
      'minRating',
      'watch',
      'sort',
      'runtime',
      'era',
      'country',
      'trailer',
    ].some((key) => !!searchParams.get(key)),
  );
  const preciseCount =
    Number(genre !== 'Все жанры') +
    Number(studio !== 'Все студии') +
    Number(year !== 'Любой год') +
    Number(minRating !== '0') +
    Number(watchFilter !== 'all') +
    Number(options.runtime !== 'all') +
    Number(options.era !== 'all') +
    Number(options.country !== 'all') +
    Number(options.trailer !== 'all');
  const catalogGenres = useMemo(
    () =>
      catalogGenreChoices(
        films.flatMap((f) => catalogTokens(f.genre)),
        genre,
      ).map((item) => item.value),
    [films, genre],
  );
  const catalogStudios = useMemo(
    () =>
      [
        ...new Set([
          ...films.flatMap((f) => catalogTokens(f.studio)),
          ...(studio !== 'Все студии' ? [studio] : []),
        ]),
      ].sort(),
    [films, studio],
  );
  const filtered = useMemo(
    () => filterCatalog(films, options, watchedIds),
    [films, options, watchedIds],
  );

  const facets = useMemo(
    () => catalogGenreCounts(films, options, watchedIds),
    [films, options, watchedIds],
  );

  const topCovers = useMemo(
    () =>
      rankMaterials(films, {
        metric: 'rating',
        category: 'Все',
        limit: 10,
      }).materials.slice(0, 3),
    [films],
  );
  const categoryCounts = useMemo(
    () => catalogCategoryCounts(films, options, watchedIds),
    [films, options, watchedIds],
  );

  return (
    <div className="catalog-workspace">
      <div className="catalog-editorial-head">
        <div className="page-heading catalog-heading">
          <div>
            <span className="eyebrow">
              {en ? 'THE moviemovie LIBRARY' : 'КАТАЛОГ / moviemovie'}
            </span>
            <h1>
              {en ? 'Find your' : 'Найди своё'}
              <br />
              <em>{en ? 'kind of cinema.' : 'большое кино.'}</em>
            </h1>
            <p>
              {en
                ? 'Set the mood. Find your story. Keep exploring without losing your place.'
                : 'Задай настроение. Найди свою историю. Открывай кино, не теряя место в подборке.'}
            </p>
          </div>
          <div className="heading-count">
            <Film size={19} />
            {films.length} {en ? 'stories' : 'историй'}
          </div>
          {canAdd
            ? onAdd && (
                <button className="primary-btn" onClick={onAdd}>
                  <Plus size={17} />
                  {en ? 'Add content' : 'Добавить материал'}
                </button>
              )
            : onSuggest && (
                <button className="primary-btn" onClick={onSuggest}>
                  <Clapperboard size={17} />
                  {en ? 'Suggest a movie' : 'Предложить кино'}
                </button>
              )}
        </div>

        <button
          type="button"
          className="catalog-top-entry"
          onClick={() => go('/top')}
        >
          <div className="catalog-top-art" aria-hidden="true">
            {topCovers.map((story) => (
              <MaterialCover
                key={story.id}
                film={story}
                preview={false}
                badges={false}
              />
            ))}
          </div>
          <Crown size={18} />
          <span>
            {en
              ? 'Looking for the best? Explore the top 10, 50 and 100.'
              : 'Ищешь лучшее? Открой топ-10, 50 и 100 материалов.'}
          </span>
          <ArrowRight size={16} />
        </button>
      </div>
      <CatalogRoutes
        films={films}
        options={options}
        watchedIds={watchedIds}
        en={en}
        onChange={change}
      />
      <div className="catalog-workbench">
        <aside
          className="catalog-console"
          aria-label={en ? 'Selection console' : 'Пульт подбора'}
        >
          <header className="catalog-console-heading">
            <span className="eyebrow">
              {en ? 'YOUR SELECTION' : 'ТВОЯ ВЫБОРКА'}
            </span>
            <h2>{en ? 'Make it yours' : 'Подобрать кино'}</h2>
            <a className="catalog-jump-results" href="#catalog-results">
              {en ? 'Jump to results' : 'К результатам'}{' '}
              <ArrowRight size={15} />
            </a>
          </header>
          <div className="catalog-search">
            <Search size={20} />
            <input
              aria-label={en ? 'Search catalog' : 'Поиск в каталоге'}
              value={query}
              onChange={(e) => update('query', e.target.value)}
              placeholder={
                en
                  ? 'Title, genre, director or keyword...'
                  : 'Название, жанр, режиссёр или ключевое слово...'
              }
            />
            {query && (
              <button
                type="button"
                aria-label={
                  en ? 'Clear catalog search' : 'Очистить поиск в каталоге'
                }
                onClick={() => update('query', '')}
              >
                <X size={17} />
              </button>
            )}
            <span>{en ? 'Live search' : 'Поиск сразу'}</span>
          </div>

          <div className="catalog-mood-heading">
            <span className="eyebrow">
              {en
                ? 'MOOD FROM VIEWER IMPRESSIONS'
                : 'НАСТРОЕНИЕ ПО ВПЕЧАТЛЕНИЯМ'}
            </span>
            <button
              type="button"
              className="outline-btn small catalog-all-filters"
              aria-label={en ? 'All filters' : 'Все фильтры'}
              aria-expanded={filtersOpen}
              aria-controls="catalog-precise-filters"
              onClick={() => setFiltersOpen((value) => !value)}
            >
              <SlidersHorizontal size={15} />
              {en ? 'All filters' : 'Все фильтры'}
              {preciseCount > 0 && ` · ${preciseCount}`}
            </button>
          </div>
          <div
            className="catalog-moods"
            role="group"
            aria-label={en ? 'Viewer mood tags' : 'Настроение зрителей'}
            aria-describedby="catalog-mood-help"
          >
            <button
              type="button"
              aria-pressed={options.emotion === 'all' && mood === 'all'}
              onClick={() =>
                change({ ...options, mood: 'all', emotion: 'all' })
              }
            >
              {en ? '✨ Any mood' : '✨ Любое настроение'}
            </button>
            {VIEWING_EMOTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={options.emotion === item.id}
                onClick={() =>
                  change({
                    ...options,
                    // Old shared links may carry an editorial mood. Choosing a
                    // viewer impression replaces it instead of hiding an intersection.
                    mood: 'all',
                    emotion: options.emotion === item.id ? 'all' : item.id,
                  })
                }
              >
                <span aria-hidden="true">{item.icon}</span> {item.label}
              </button>
            ))}
          </div>
          <p id="catalog-mood-help" className="catalog-mood-note">
            {en
              ? 'The same impressions viewers select when rating a title. Results use saved responses, not genres. Titles without responses appear under “Any mood”.'
              : 'Те же впечатления, что и при оценке тайтла. Ищем по ответам зрителей, а не по жанрам. Тайтлы без ответов — в «Любом настроении».'}
          </p>
          <div
            id="catalog-precise-filters"
            className="catalog-filter-panel"
            hidden={!filtersOpen}
          >
            <header>
              <SlidersHorizontal size={18} />
              <div>
                <h2>{en ? 'Fine-tune your selection' : 'Настроим точнее'}</h2>
                <p>
                  {en
                    ? 'All conditions work together. Results update as you choose.'
                    : 'Все условия работают вместе. Результат меняется сразу.'}
                </p>
              </div>
            </header>
            <div className="catalog-filter-fields">
              <label>
                <span>{en ? 'Genre' : 'Жанр'}</span>
                <select
                  className="catalog-genre-filter"
                  aria-label={en ? 'Genre' : 'Жанр'}
                  value={
                    catalogGenres.find(
                      (value) =>
                        value.toLocaleLowerCase() === genre.toLocaleLowerCase(),
                    ) ?? genre
                  }
                  onChange={(e) => update('genre', e.target.value)}
                >
                  {catalogGenres.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{en ? 'Studio' : 'Студия'}</span>
                <select
                  className="catalog-studio-filter"
                  aria-label={en ? 'Studio' : 'Студия'}
                  value={studio}
                  onChange={(e) => update('studio', e.target.value)}
                >
                  <option value="Все студии">
                    {en ? 'All studios' : 'Все студии'}
                  </option>
                  {catalogStudios.map((st) => (
                    <option key={st}>{st}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{en ? 'Year' : 'Год'}</span>
                <select
                  aria-label={en ? 'Year' : 'Год'}
                  value={year}
                  onChange={(e) => update('year', e.target.value)}
                >
                  <option value="Любой год">
                    {en ? 'Any year' : 'Любой год'}
                  </option>
                  <option value="before1960">
                    {en ? 'Before 1960' : 'До 1960 года'}
                  </option>
                  {[
                    ...new Set([
                      ...films.map((f) => f.year),
                      ...(/^\d{4}$/.test(year) ? [Number(year)] : []),
                    ]),
                  ]
                    .sort((a, b) => b - a)
                    .map((y) => (
                      <option key={y}>{y}</option>
                    ))}
                </select>
              </label>
              <label>
                <span>{en ? 'Minimum rating' : 'Минимальный рейтинг'}</span>
                <select
                  aria-label={en ? 'Minimum rating' : 'Минимальный рейтинг'}
                  value={minRating}
                  onChange={(e) => update('minRating', e.target.value)}
                >
                  <option value="0">
                    {en ? 'Any rating' : 'Любой рейтинг'}
                  </option>
                  {['7', '8', '9'].map((score) => (
                    <option key={score} value={score}>
                      {en ? 'From' : 'От'} {score}.0
                    </option>
                  ))}
                </select>
              </label>
              <CatalogLensFields
                films={films}
                options={options}
                en={en}
                onChange={(patch) => change({ ...options, ...patch })}
              />
              <label>
                <span>{en ? 'Watch status' : 'Статус просмотра'}</span>
                <select
                  aria-label={en ? 'Watch status' : 'Статус просмотра'}
                  value={watchFilter}
                  onChange={(e) => update('watchFilter', e.target.value)}
                >
                  <option value="all">
                    {en ? 'All titles' : 'Все материалы'}
                  </option>
                  <option value="watched">
                    {en ? 'Watched' : '✓ Просмотренные'}
                  </option>
                  <option value="unwatched">
                    {en ? 'Unwatched' : '○ Непросмотренные'}
                  </option>
                </select>
              </label>
            </div>
          </div>

          <CatalogActiveFilters
            options={options}
            en={en}
            onRemove={(key) => update(key, defaults[key])}
            onReset={reset}
          />
          <CatalogSelectionActions
            options={options}
            en={en}
            undo={history.length > 0}
            onUndo={undo}
          />
        </aside>
        <section
          className="catalog-canvas"
          aria-label={en ? 'Catalog results' : 'Результаты каталога'}
        >
          <CatalogDiscovery
            genre={genre}
            counts={facets.counts}
            total={facets.total}
            en={en}
            onGenre={(value) => update('genre', value)}
          />
          <CatalogCategories
            category={category}
            counts={categoryCounts}
            en={en}
            onCategory={(value) => update('category', value)}
          />
          <div
            className="catalog-result-deck"
            id="catalog-results"
            tabIndex={-1}
          >
            <div className="catalog-deck-heading">
              <div>
                <span className="eyebrow">
                  {en ? 'THE BIG SCREEN' : 'БОЛЬШОЙ ЭКРАН'}
                </span>
                <h2>
                  {en ? 'Your next discovery' : 'Твоё следующее открытие'}
                </h2>
              </div>
              <CatalogViewControls en={en} />
            </div>
            <CatalogViewNote view={catalogView} en={en} />
            <div className="catalog-results-toolbar">
              <p
                className="catalog-result-summary"
                role="status"
                aria-live="polite"
              >
                {en ? 'Found' : 'Найдено'}: <strong>{filtered.length}</strong>
                <span>
                  {en ? 'titles in your selection' : 'историй по твоему выбору'}
                </span>
              </p>
              <label className="catalog-sort">
                <span>{en ? 'Sort order' : 'Сортировка'}</span>
                <select
                  aria-label={en ? 'Sort order' : 'Сортировка'}
                  value={sort}
                  onChange={(e) => update('sort', e.target.value)}
                >
                  <option value="popular">
                    {en ? 'Popular' : 'Популярные'}
                  </option>
                  <option value="rating">
                    {en ? 'By rating' : 'По рейтингу'}
                  </option>
                  <option value="new">
                    {en ? 'Newest first' : 'Сначала новые'}
                  </option>
                  <option value="old">
                    {en ? 'Oldest first' : 'Сначала старые'}
                  </option>
                  <option value="title">
                    {en ? 'By title' : 'По названию'}
                  </option>
                  <option value="duration">
                    {en
                      ? 'Shorter features first'
                      : 'Сначала короткий полный метр'}
                  </option>
                </select>
              </label>
            </div>
            <CatalogScreening
              key={JSON.stringify(options)}
              films={filtered}
              open={go}
              en={en}
              roulette={renderRoulette(filtered)}
            />
            {filtered.length ? (
              <FilmGrid
                films={filtered}
                go={go}
                watchedIds={watchedIds}
                selectable
                layout={catalogView}
                en={en}
              />
            ) : (
              <div className="empty-state">
                <Search size={36} />
                <h3>{en ? 'Nothing found yet' : 'Пока ничего не найдено'}</h3>
                <p>
                  {en
                    ? 'Try another search or clear your filters.'
                    : 'Попробуй другой запрос или сбрось фильтры.'}
                </p>
                <button type="button" className="outline-btn" onClick={reset}>
                  {en ? 'Show the whole catalog' : 'Показать весь каталог'}
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
