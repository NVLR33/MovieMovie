'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clapperboard,
  Compass,
  Drama,
  Film,
  Ghost,
  Heart,
  House,
  Landmark,
  BookOpen,
  Video,
  Shield,
  Flag,
  Music,
  MicVocal,
  Trophy,
  Mountain,
  Fingerprint,
  Layers3,
  Laugh,
  Orbit,
  Shapes,
  Sparkles,
  Swords,
  Tag,
  Tv2,
  WandSparkles,
  X,
} from 'lucide-react';
import { VIEWING_EMOTIONS } from '@/lib/movie-impressions';
import { CATALOG_MOODS } from '@/lib/catalog-moods';
import type { CatalogOptions } from '@/lib/catalog-filter';
import { CATALOG_GENRES } from '@/lib/catalog-genres';
import { CATALOG_RUNTIME, CATALOG_ERAS } from '@/lib/catalog-lenses';

const genreIcons: Record<string, typeof Tag> = {
  'Все жанры': Layers3,
  Драма: Drama,
  Комедия: Laugh,
  Боевик: Swords,
  Триллер: Fingerprint,
  Приключения: Compass,
  Фантастика: Orbit,
  Фэнтези: WandSparkles,
  Детектив: Fingerprint,
  Ужасы: Ghost,
  Мелодрама: Heart,
  Семейный: House,
  Исторический: Landmark,
  Биография: BookOpen,
  Документальный: Video,
  Криминал: Shield,
  Военный: Flag,
  Музыка: Music,
  Мюзикл: MicVocal,
  Спорт: Trophy,
  Вестерн: Mountain,
};
const formats = [
  { value: 'Все', ru: 'Всё', en: 'Everything', icon: Layers3 },
  { value: 'Фильм', ru: 'Фильмы', en: 'Films', icon: Film },
  { value: 'Сериал', ru: 'Сериалы', en: 'Series', icon: Tv2 },
  {
    value: 'Мультфильм',
    ru: 'Мультфильмы',
    en: 'Animated films',
    icon: Shapes,
  },
  {
    value: 'Мультсериал',
    ru: 'Мультсериалы',
    en: 'Animated series',
    icon: Clapperboard,
  },
  {
    value: 'Аниме-сериал',
    ru: 'Аниме-сериалы',
    en: 'Anime series',
    icon: Sparkles,
  },
  {
    value: 'Аниме-фильм',
    ru: 'Аниме-фильмы',
    en: 'Anime films',
    icon: Sparkles,
  },
];
export function catalogCategoryLabel(value: string, en: boolean) {
  return (
    formats.find((format) => format.value === value)?.[en ? 'en' : 'ru'] ??
    value
  );
}
export default function CatalogDiscovery({
  genre,
  counts,
  total,
  en,
  onGenre,
}: {
  genre: string;
  counts: ReadonlyMap<string, number>;
  total: number;
  en: boolean;
  onGenre: (value: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const helpId = useId(),
    countId = useId();
  const current = genre.toLocaleLowerCase();
  const choices = CATALOG_GENRES;
  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const measure = () => {
      const style = getComputedStyle(element);
      const gap = parseFloat(style.columnGap) || 10;
      const inset =
        parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const width = element.clientWidth - inset;
      // Fit whole cards into the actual canvas, not the browser viewport.
      const columns = Math.max(1, Math.floor((width + gap) / (96 + gap)));
      element.style.setProperty(
        '--genre-card-width',
        `${Math.max(0, (width - gap * (columns - 1)) / columns)}px`,
      );
      setEdges({
        start: element.scrollLeft <= 2,
        end:
          element.scrollLeft + element.clientWidth >= element.scrollWidth - 2,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', measure);
    };
  }, [choices.length]);
  useEffect(() => {
    const element = track.current;
    const active = element?.querySelector<HTMLButtonElement>(
      '[aria-pressed="true"]',
    );
    if (!element || !active) return;
    const box = element.getBoundingClientRect(),
      card = active.getBoundingClientRect();
    const inset = parseFloat(getComputedStyle(element).paddingLeft);
    if (card.left < box.left + inset - 1 || card.right > box.right - inset + 1)
      element.scrollTo({
        left: element.scrollLeft + card.left - box.left - inset,
        behavior: 'instant',
      });
  }, [genre]);
  const shift = (direction: number) => {
    const element = track.current;
    if (element)
      element.scrollBy({
        left: direction * Math.max(136, element.clientWidth * 0.75),
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
  };
  return (
    <section
      className="catalog-discovery"
      aria-label={
        en ? 'Discover by genre and format' : 'Выбор по жанру и формату'
      }
    >
      <header className="catalog-discovery-heading">
        <div>
          <span className="eyebrow">
            {en ? 'FIND YOUR KIND OF CINEMA' : 'КИНО В ТВОЁМ ВКУСЕ'}
          </span>
          <h2>{en ? 'Where shall we start?' : 'С чего начнём?'}</h2>
          <p id={helpId}>
            {en
              ? 'Choose a genre. Tap it again to remove it; other filters stay in place.'
              : 'Выбери жанр. Повторное нажатие снимет его — остальные фильтры останутся.'}
          </p>
        </div>
        <div className="catalog-discovery-arrows">
          <button
            type="button"
            disabled={edges.start}
            aria-label={en ? 'Previous genres' : 'Предыдущие жанры'}
            onClick={() => shift(-1)}
          >
            <ArrowLeft size={17} />
          </button>
          <button
            type="button"
            disabled={edges.end}
            aria-label={en ? 'More genres' : 'Следующие жанры'}
            onClick={() => shift(1)}
          >
            <ArrowRight size={17} />
          </button>
        </div>
      </header>
      <div
        className="catalog-genre-track"
        ref={track}
        role="group"
        aria-label={en ? 'Quick genre selection' : 'Быстрый выбор жанра'}
        aria-describedby={`${helpId} ${countId}`}
      >
        {choices.map((item, index) => {
          const active = item.value.toLocaleLowerCase() === current;
          const Icon = Object.hasOwn(genreIcons, item.value)
            ? genreIcons[item.value]
            : Tag;
          const count =
            item.value === 'Все жанры'
              ? total
              : (counts.get(item.value.toLocaleLowerCase()) ?? 0);
          return (
            <button
              key={item.value}
              type="button"
              className={`catalog-genre-tile ${count === 0 ? 'is-empty' : ''}`}
              aria-pressed={active}
              aria-label={`${en ? 'Genre' : 'Жанр'}: ${en ? item.en : item.value}`}
              aria-describedby={`${countId}-${index}`}
              onClick={() => onGenre(active ? 'Все жанры' : item.value)}
            >
              <span className="catalog-genre-tile-top">
                <span className="catalog-genre-check" aria-hidden="true">
                  {active && <Check size={12} />}
                </span>
                <small id={`${countId}-${index}`}>
                  {count}
                  <span className="catalog-visually-hidden">
                    {en
                      ? ' matching titles with other filters'
                      : ' материалов с учётом остальных фильтров'}
                  </span>
                </small>
              </span>
              <Icon
                className="catalog-genre-icon"
                size={29}
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <b>{en ? item.en : item.ru}</b>
            </button>
          );
        })}
      </div>
      <p className="catalog-genre-count-note" id={countId}>
        {en
          ? 'Counts include your other filters, but not the selected genre.'
          : 'Счётчики учитывают остальные фильтры, но не выбранный жанр.'}
      </p>
    </section>
  );
}
/** Category facets live above the workbench so every format is discoverable. */
export function CatalogCategories({
  category,
  counts,
  en,
  onCategory,
}: {
  category: string;
  counts: ReadonlyMap<string, number>;
  en: boolean;
  onCategory: (value: string) => void;
}) {
  const helpId = useId();
  return (
    <section
      className="catalog-category-hub"
      aria-label={en ? 'Browse by content type' : 'Категории материалов'}
    >
      <header>
        <div>
          <span className="eyebrow">
            {en ? 'CHOOSE YOUR FORMAT' : 'ЧТО СМОТРИМ СЕГОДНЯ'}
          </span>
          <h2>{en ? 'A whole world of stories' : 'Целый мир историй'}</h2>
        </div>
        <p id={helpId}>
          {en
            ? 'Counts follow your search and other filters. Tap again to show all types.'
            : 'Счётчики учитывают поиск и другие фильтры. Повторное нажатие — все категории.'}
        </p>
      </header>
      <div
        className="catalog-category-tiles catalog-categories"
        role="group"
        aria-label={en ? 'Content type' : 'Тип материала'}
        aria-describedby={helpId}
      >
        {formats.map((item, index) => (
          <button
            key={item.value}
            type="button"
            data-category={item.value}
            aria-label={en ? item.en : item.ru}
            aria-describedby={`${helpId}-${index}`}
            aria-pressed={category === item.value}
            onClick={() =>
              onCategory(category === item.value ? 'Все' : item.value)
            }
          >
            <span className="catalog-category-symbol" aria-hidden="true">
              <item.icon size={22} />
              <span>{String(index).padStart(2, '0')}</span>
            </span>
            <span className="catalog-category-name">
              {en ? item.en : item.ru}
            </span>
            <strong
              className="catalog-category-count"
              id={`${helpId}-${index}`}
            >
              {(counts.get(item.value) ?? 0).toLocaleString(
                en ? 'en-US' : 'ru-RU',
              )}
            </strong>
            <span className="catalog-category-state" aria-hidden="true">
              {category === item.value ? (
                <Check size={15} />
              ) : (
                <ArrowRight size={15} />
              )}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function CatalogActiveFilters({
  options,
  en,
  onRemove,
  onReset,
}: {
  options: CatalogOptions;
  en: boolean;
  onRemove: (key: keyof CatalogOptions) => void;
  onReset: () => void;
}) {
  const filters: { key: keyof CatalogOptions; label: string; value: string }[] =
    [];
  if (options.query.trim())
    filters.push({
      key: 'query',
      label: en ? 'Search' : 'Поиск',
      value: options.query.trim(),
    });
  if (options.category !== 'Все')
    filters.push({
      key: 'category',
      label: en ? 'Format' : 'Тип',
      value: catalogCategoryLabel(options.category, en),
    });
  if (options.genre !== 'Все жанры')
    filters.push({
      key: 'genre',
      label: en ? 'Genre' : 'Жанр',
      value: options.genre,
    });
  if (options.mood !== 'all')
    filters.push({
      key: 'mood',
      label: en ? 'Legacy editorial mood' : 'Прежнее настроение',
      value:
        CATALOG_MOODS.find((item) => item.id === options.mood)?.[
          en ? 'en' : 'label'
        ] ?? options.mood,
    });
  if (options.emotion !== 'all')
    filters.push({
      key: 'emotion',
      label: en ? 'Viewer mood' : 'Настроение зрителей',
      value:
        VIEWING_EMOTIONS.find((item) => item.id === options.emotion)?.label ??
        options.emotion,
    });
  if (options.studio !== 'Все студии')
    filters.push({
      key: 'studio',
      label: en ? 'Studio' : 'Студия',
      value: options.studio,
    });
  if (options.year !== 'Любой год')
    filters.push({
      key: 'year',
      label: en ? 'Year' : 'Год',
      value:
        options.year === 'before1960'
          ? en
            ? 'Before 1960'
            : 'До 1960'
          : options.year,
    });
  if (options.minRating !== '0')
    filters.push({
      key: 'minRating',
      label: en ? 'Rating' : 'Рейтинг',
      value: `${options.minRating}+`,
    });
  if (options.watchFilter !== 'all')
    filters.push({
      key: 'watchFilter',
      label: en ? 'Watch status' : 'Просмотр',
      value:
        options.watchFilter === 'watched'
          ? en
            ? 'Watched'
            : 'Просмотренные'
          : en
            ? 'Unwatched'
            : 'Непросмотренные',
    });
  if (options.runtime !== 'all')
    filters.push({
      key: 'runtime',
      label: en ? 'Runtime' : 'Длительность',
      value:
        CATALOG_RUNTIME.find((item) => item.id === options.runtime)?.[
          en ? 'en' : 'ru'
        ] || options.runtime,
    });
  if (options.era !== 'all')
    filters.push({
      key: 'era',
      label: en ? 'Era' : 'Эпоха',
      value:
        CATALOG_ERAS.find((item) => item.id === options.era)?.[
          en ? 'en' : 'ru'
        ] || options.era,
    });
  if (options.country !== 'all')
    filters.push({
      key: 'country',
      label: en ? 'Country' : 'Страна',
      value: options.country,
    });
  if (options.trailer !== 'all')
    filters.push({
      key: 'trailer',
      label: en ? 'Trailer' : 'Трейлер',
      value: en ? 'Available' : 'Есть трейлер',
    });
  if (options.sort !== 'popular')
    filters.push({
      key: 'sort',
      label: en ? 'Sort' : 'Порядок',
      value:
        options.sort === 'title'
          ? en
            ? 'By title'
            : 'По названию'
          : options.sort === 'duration'
            ? en
              ? 'Shorter features first'
              : 'Сначала короткий полный метр'
            : options.sort === 'rating'
              ? en
                ? 'By rating'
                : 'По рейтингу'
              : options.sort === 'new'
                ? en
                  ? 'Newest first'
                  : 'Сначала новые'
                : en
                  ? 'Oldest first'
                  : 'Сначала старые',
    });
  const group = useRef<HTMLDivElement>(null);
  const focusAfterRemoval = useRef<number | null>(null);
  const selectedKeys = filters.map((item) => item.key).join('|');
  useEffect(() => {
    const index = focusAfterRemoval.current;
    if (index === null) return;
    focusAfterRemoval.current = null;
    const chips = group.current?.querySelectorAll<HTMLButtonElement>(
      '.catalog-active-chips button',
    );
    const target = chips?.length
      ? chips[Math.min(index, chips.length - 1)]
      : document.getElementById('catalog-results');
    target?.focus({ preventScroll: true });
  }, [selectedKeys]);
  if (!filters.length) return null;
  return (
    <div
      className="catalog-active-filters"
      ref={group}
      role="group"
      aria-label={en ? 'Active filters' : 'Выбранные фильтры'}
    >
      <span className="catalog-control-label">
        {en ? 'Selected' : 'Выбрано'} · {filters.length}
      </span>
      <div className="catalog-active-chips">
        {filters.map((item, index) => (
          <button
            key={item.key}
            type="button"
            title={item.value}
            aria-label={`${en ? 'Remove filter' : 'Снять фильтр'}: ${item.label} — ${item.value}`}
            onClick={() => {
              focusAfterRemoval.current = index;
              onRemove(item.key);
            }}
          >
            <span>
              <small>{item.label}</small>
              {item.value}
            </span>
            <X size={13} aria-hidden="true" />
          </button>
        ))}
      </div>
      <button
        type="button"
        className="catalog-reset-all"
        onClick={() => {
          focusAfterRemoval.current = 0;
          onReset();
        }}
      >
        {en ? 'Clear filters' : 'Сбросить фильтры'}
      </button>
    </div>
  );
}
