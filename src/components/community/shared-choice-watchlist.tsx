'use client';
import { useEffect, useRef, useState } from 'react';
import type { Film } from '@/lib/data';
import { choiceRuleReasons } from '@/lib/shared-choice-rules';
import { CHOICE_LIMITS, type ChoiceSnapshot, type ChoiceWatchlistPage } from '@/lib/shared-choice';

type Props = {
  room: ChoiceSnapshot;
  films: Film[];
  disabled: boolean;
  nominate: (ids: number[], version: number) => Promise<void>;
};
/** Private preview is fetched only after an explicit click. No data is published by loading it. */
export default function SharedChoiceWatchlist({ room, films, disabled, nominate }: Props) {
  const [page, setPage] = useState<ChoiceWatchlistPage | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [previewVersion, setPreviewVersion] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const load = async (more = false) => {
    if (lock.current || disabled || more && !page?.nextAfter) return;
    lock.current = true;
    setLoading(true); setError('');
    const abort = new AbortController(); controller.current = abort;
    const version = room.version;
    try {
      const response = await fetch('/api/rooms/choice', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
        body: JSON.stringify({ action: 'watchlist', roomId: room.id, ...(more ? { afterMovieId: page!.nextAfter } : {}) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось загрузить твой список');
      if (abort.signal.aborted) return;
      setPage(previous => ({ movieIds: more ? [...new Set([...(previous?.movieIds ?? []), ...data.movieIds])] : data.movieIds, nextAfter: data.nextAfter }));
      if (!more) { setSelected([]); setPreviewVersion(version); }
    } catch (failure) { if (!abort.signal.aborted) setError((failure as Error).message); }
    finally { lock.current = false; if (!abort.signal.aborted) setLoading(false); }
  };
  const remaining = CHOICE_LIMITS.titles - room.movieIds.length;
  const publish = selected.filter(id => !room.movieIds.includes(id));
  const stale = previewVersion !== room.version;
  const shown = page?.movieIds.filter(id => !search || films.find(film => film.id === id)?.title.toLocaleLowerCase().includes(search.toLocaleLowerCase())) ?? [];
  return <details className="shared-choice-proposals">
    <summary>Предложить из «Буду смотреть»</summary>
    <p>Сначала покажем твой личный список только тебе. В общую подборку попадут лишь отмеченные тобой тайтлы после отдельного нажатия «Добавить». Их названия увидят все участники. Добавление — предложение, а не голос «Подходит».</p>
    <button type="button" disabled={disabled || loading} onClick={() => void load()}>{loading ? 'Загружаем…' : page ? 'Обновить личный список и сбросить выбор' : 'Показать мой список'}</button>
    {error && <p role="alert">{error}</p>}
    {page && <>
      <p>Загружено: {page.movieIds.length} · свободных мест в общей подборке: {remaining}.</p>
      {stale && <p role="status">Общий состав изменился. Обнови личный список перед добавлением — несохранённый выбор будет сброшен.</p>}
      <label>Поиск в загруженном списке<input value={search} onChange={event => setSearch(event.target.value)} /></label>
      <div className="shared-choice-titles">{shown.map(id => {
        const film = films.find(item => item.id === id);
        const included = room.movieIds.includes(id);
        const reasons = film ? choiceRuleReasons(film, room.rules) : [];
        return <label key={id}>
          <input type="checkbox" checked={selected.includes(id)}
            disabled={disabled || loading || included || !film || !!reasons.length || !selected.includes(id) && publish.length >= remaining}
            onChange={() => setSelected(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])} />
          <span>{film?.title ?? `Материал №${id} — обнови страницу каталога`}<small>{included ? 'Уже в общей подборке' : 'Пока видно только тебе'}</small>{!!reasons.length && <small className="shared-choice-rule-reason">{reasons.join('; ')}</small>}</span>
        </label>;
      })}</div>
      {!shown.length && <p>{page.movieIds.length ? 'Нет совпадений среди загруженных тайтлов.' : 'В твоём «Буду смотреть» пока нет доступных тайтлов.'}</p>}
      {page.nextAfter !== null && <button type="button" disabled={disabled || loading} onClick={() => void load(true)}>Загрузить следующие 40</button>}
      <button type="button" className="primary-btn" disabled={disabled || loading || stale || !publish.length || publish.length > remaining}
        onClick={() => { if (previewVersion !== null) void nominate(publish, previewVersion); }}>Добавить выбранное в общую подборку ({publish.length})</button>
    </>}
  </details>;
}
