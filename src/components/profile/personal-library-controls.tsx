'use client';

import { useId, useRef } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { MATERIAL_CATEGORIES } from '@/lib/material-ranking';
import type { LibraryOptions } from '@/lib/personal-library';

const englishFormats: Record<string, string> = {
  Все: 'All formats',
  Фильм: 'Films',
  Сериал: 'Series',
  Мультфильм: 'Animated films',
  Мультсериал: 'Animated series',
  'Аниме-сериал': 'Anime series',
  'Аниме-фильм': 'Anime films',
};

/** Controlled presentation: selection remains in selectPersonalLibrary. */
export default function PersonalLibraryControls({
  options,
  found,
  total,
  onUpdate,
  onReset,
  en = false,
}: {
  options: LibraryOptions;
  found: number;
  total: number;
  onUpdate: <K extends keyof LibraryOptions>(
    key: K,
    value: LibraryOptions[K],
  ) => void;
  onReset: () => void;
  en?: boolean;
}) {
  const searchId = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const conditionCount = [
    !!options.query.trim(),
    options.category !== 'Все',
    options.watch !== 'all',
    options.rating !== 'all',
  ].filter(Boolean).length;
  const hasChanges =
    conditionCount > 0 || !!options.query || options.sort !== 'collection';
  return (
    <div
      className="personal-library-tools"
      role="search"
      aria-label={
        en ? 'Collection search and filters' : 'Поиск и фильтры коллекции'
      }
    >
      <label className="personal-library-search-label" htmlFor={searchId}>
        {en ? 'Search your collection' : 'Поиск в коллекции'}
      </label>
      <div
        className="personal-library-query"
        data-active={!!options.query.trim()}
      >
        <Search size={18} aria-hidden="true" />
        <input
          id={searchId}
          ref={searchInput}
          value={options.query}
          placeholder={
            en
              ? 'Title or genre in this collection…'
              : 'Название или жанр на этой полке…'
          }
          onChange={(event) => onUpdate('query', event.target.value)}
        />
        {options.query && (
          <button
            type="button"
            aria-label={
              en ? 'Clear collection search' : 'Очистить поиск в коллекции'
            }
            onClick={() => {
              onUpdate('query', '');
              searchInput.current?.focus();
            }}
          >
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="personal-library-controls">
        <label>
          <span>{en ? 'Format' : 'Формат'}</span>
          <select
            aria-label={en ? 'Collection format' : 'Формат коллекции'}
            data-active={options.category !== 'Все'}
            value={options.category}
            onChange={(event) => onUpdate('category', event.target.value)}
          >
            {MATERIAL_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {en
                  ? englishFormats[category] || category
                  : category === 'Все'
                    ? 'Все форматы'
                    : category}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{en ? 'Watch status' : 'Просмотр'}</span>
          <select
            aria-label={en ? 'Collection watch status' : 'Просмотр в коллекции'}
            data-active={options.watch !== 'all'}
            value={options.watch}
            onChange={(event) =>
              onUpdate('watch', event.target.value as LibraryOptions['watch'])
            }
          >
            <option value="all">{en ? 'All titles' : 'Все истории'}</option>
            <option value="unwatched">
              {en ? 'Not watched yet' : 'Ещё не смотрел'}
            </option>
            <option value="watched">{en ? 'Watched' : 'Просмотрено'}</option>
          </select>
        </label>
        <label>
          <span>{en ? 'Your rating' : 'Твоя оценка'}</span>
          <select
            aria-label={en ? 'Collection rating status' : 'Оценка в коллекции'}
            data-active={options.rating !== 'all'}
            value={options.rating}
            onChange={(event) =>
              onUpdate('rating', event.target.value as LibraryOptions['rating'])
            }
          >
            <option value="all">
              {en ? 'Any rating status' : 'Все истории'}
            </option>
            <option value="unrated">
              {en ? 'Without my rating' : 'Без моей оценки'}
            </option>
            <option value="rated">{en ? 'Rated by me' : 'Я оценил'}</option>
          </select>
        </label>
        <label>
          <span>{en ? 'Sort order' : 'Порядок'}</span>
          <select
            aria-label={en ? 'Collection sort order' : 'Порядок коллекции'}
            data-active={options.sort !== 'collection'}
            value={options.sort}
            onChange={(event) =>
              onUpdate('sort', event.target.value as LibraryOptions['sort'])
            }
          >
            <option value="collection">
              {en ? 'Catalog order' : 'Как в каталоге'}
            </option>
            <option value="mine">{en ? 'My rating' : 'Моя оценка'}</option>
            <option value="rating">
              {en ? 'Community rating' : 'Оценка сообщества'}
            </option>
            <option value="year">
              {en ? 'Newest releases' : 'Год: сначала новые'}
            </option>
            <option value="title">
              {en ? 'Alphabetically' : 'По названию'}
            </option>
          </select>
        </label>
      </div>
      <div className="personal-library-results">
        <p role="status" aria-live="polite">
          {en ? 'Found' : 'Найдено'} <strong>{found}</strong> {en ? 'of' : 'из'}{' '}
          {total} {en ? 'on this shelf' : 'на полке'}
        </p>
        <span
          className="personal-library-filter-state"
          data-active={conditionCount > 0}
        >
          {conditionCount
            ? `${en ? 'Conditions' : 'Условий'}: ${conditionCount}`
            : en
              ? 'No filters'
              : 'Без фильтров'}
        </span>
        {hasChanges && (
          <button type="button" onClick={onReset}>
            <SlidersHorizontal size={14} aria-hidden="true" />
            {en ? 'Reset filters' : 'Сбросить фильтры'}
          </button>
        )}
      </div>
    </div>
  );
}
