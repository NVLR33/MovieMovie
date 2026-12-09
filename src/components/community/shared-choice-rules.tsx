'use client';
import { useState } from 'react';
import type { Film } from '@/lib/data';
import type { ChoiceSnapshot } from '@/lib/shared-choice';
import type { ChoiceRules } from '@/lib/shared-choice-rules';

export function ChoiceRulesFields({ rules, films, change, disabled = false }: { rules: ChoiceRules; films: Film[]; change: (value: ChoiceRules) => void; disabled?: boolean }) {
  const genres = [...new Set([...films.flatMap(film => film.genre.split(',').map(genre => genre.trim()).filter(Boolean)), ...rules.wantedGenres, ...rules.excludedGenres])].sort((a, b) => a.localeCompare(b, 'ru'));
  return <fieldset className="shared-choice-rule-fields" disabled={disabled}>
    <legend>Общие условия сеанса</legend>
    <label>Формат комнаты<select value={rules.format} onChange={event => change({ ...rules, format: event.target.value as ChoiceRules['format'] })}>
      <option value="all">Любой формат</option><option value="feature">Полнометражное кино</option><option value="series">Сериалы</option>
    </select></label>
    <label>Лимит минут на весь тайтл<input type="number" min={0} max={600} step={1} value={rules.maxMinutes} onChange={event => change({ ...rules, maxMinutes: Number(event.target.value) })} /></label>
    <label>Желательные жанры<select multiple size={4} value={rules.wantedGenres} onChange={event => change({ ...rules, wantedGenres: [...event.target.selectedOptions].map(option => option.value) })}>{genres.map(genre => <option key={genre}>{genre}</option>)}</select></label>
    <label>Исключённые жанры<select multiple size={4} value={rules.excludedGenres} onChange={event => change({ ...rules, excludedGenres: [...event.target.selectedOptions].map(option => option.value) })}>{genres.map(genre => <option key={genre}>{genre}</option>)}</select></label>
    <p>0 минут — без лимита. Для сериала считаем все серии, а не одну; неизвестное общее время не проходит лимит. Желателен хотя бы один из выбранных жанров; любой исключённый жанр запрещён. До 10 жанров в каждом списке. Пустые списки не ограничивают выбор.</p>
  </fieldset>;
}
function RuleEditor({ room, films, busy, save }: { room: ChoiceSnapshot; films: Film[]; busy: boolean; save: (rules: ChoiceRules, version: number) => void }) {
  const [draft, setDraft] = useState(() => ({ rules: room.rules, version: room.version }));
  const stale = draft.version !== room.version;
  return <form onSubmit={event => { event.preventDefault(); if (!stale && !busy) save(draft.rules, draft.version); }}>
    {stale && <p role="status">Комната обновилась. Загрузи актуальные условия перед сохранением — несохранённые правки будут сброшены.</p>}
    <button type="button" disabled={busy} onClick={() => setDraft({ rules: room.rules, version: room.version })}>Загрузить актуальные условия</button>
    <ChoiceRulesFields rules={draft.rules} films={films} disabled={busy || stale} change={rules => setDraft(current => ({ ...current, rules }))} />
    <p>Сохранение не удаляет предложения. Неподходящие тайтлы будут отмечены; начать раунд нельзя, пока ведущий не заменит их или не изменит условия.</p>
    <button className="primary-btn" disabled={busy || stale}>Сохранить общие условия</button>
  </form>;
}
export default function SharedChoiceRules({ room, films, host, busy, save }: { room: ChoiceSnapshot; films: Film[]; host: boolean; busy: boolean; save: (rules: ChoiceRules, version: number) => void }) {
  const rules = room.rules;
  return <section className="shared-choice-rules" aria-label="Условия комнаты">
    <h2>Условия для всех</h2>
    <p>{rules.format === 'all' ? 'Любой формат' : rules.format === 'feature' ? 'Полнометражное кино' : 'Сериалы'} · {rules.maxMinutes ? `не больше ${rules.maxMinutes} мин на весь тайтл` : 'без лимита времени'}</p>
    <p>Желателен хотя бы один: {rules.wantedGenres.join(', ') || 'без ограничений'}. Исключены: {rules.excludedGenres.join(', ') || 'нет'}.</p>
    {room.phase !== 'setup' && <p className="shared-choice-note">Условия зафиксированы. Для изменения ведущему нужно вернуться к подготовке со сбросом ответов.</p>}
    {!!room.ruleBlockers.length && <div className="shared-choice-rule-blockers" role="status"><b>Нужно обновить подборку ({room.ruleBlockers.length})</b><ul>{room.ruleBlockers.map(blocker => <li key={blocker.movieId}>{films.find(film => film.id === blocker.movieId)?.title ?? `Тайтл №${blocker.movieId}`}: {blocker.reasons.join('; ')}</li>)}</ul><p>Розыгрыш заблокирован. Не удаляем тайтлы и не ослабляем ограничения автоматически.</p></div>}
    {host && room.phase === 'setup' && <details><summary>Изменить общие условия</summary><RuleEditor key={room.round} room={room} films={films} busy={busy} save={save} /></details>}
  </section>;
}
