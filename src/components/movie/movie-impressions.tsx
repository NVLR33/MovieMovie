'use client';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, AudioLines, Check, Clapperboard, Heart, ImageIcon, Pencil, Sparkles, Star, Users, X } from 'lucide-react';
import { trapDialogFocus } from '@/lib/dialog-focus';
import { RATING_CRITERIA, VIEWING_EMOTIONS, actingLabel, criteriaAverage, ratingBinCount, type CriteriaScores, type ImpressionSnapshot, type ViewingEmotion } from '@/lib/movie-impressions';
import './movie-impressions.css';

export type MovieImpressionsHandle = { open: () => void };
type Props = {
  go: (url: string) => void;
  onTagsSaved: () => Promise<void>;
  movieId: number; category: string; signedIn: boolean; overall: number; auth: () => void;
  rating?: number; ratingCount?: number; ratingDist?: Record<string, number>;
  rate: (criteria: CriteriaScores) => Promise<boolean>;
};
const icons = { story: Clapperboard, visuals: ImageIcon, sound: AudioLines, acting: Users, atmosphere: Sparkles };
function RatingDialog({ children, close, busy }: { children: ReactNode; close: () => void; busy: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!, previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    el.showModal(); document.body.style.overflow = 'hidden';
    return () => { el.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={ref} className="impression-dialog" aria-labelledby="impression-editor-title" onKeyDown={trapDialogFocus} onCancel={e => { e.preventDefault(); if (!busy) close(); }} onClick={e => { if (e.target !== e.currentTarget || busy) return; const rect = e.currentTarget.getBoundingClientRect(); if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) close(); }}>
    <header className="impression-dialog-heading"><div><span className="impression-kicker">ЛИЧНЫЙ ВЗГЛЯД</span><h2 id="impression-editor-title">Твоя оценка</h2></div><button type="button" className="impression-close" aria-label="Закрыть оценивание" disabled={busy} onClick={close}><X size={19} /></button></header>
    {children}
  </dialog>;
}
const MovieImpressions = forwardRef<MovieImpressionsHandle, Props>(function MovieImpressions({ movieId, go, onTagsSaved, category, signedIn, overall, auth, rate, rating = 0, ratingCount = 0, ratingDist = {} }, ref) {
  // Parent keys this component by movie/account; answers never carry between identities.
  const [snapshot, setSnapshot] = useState<ImpressionSnapshot | null>(null);
  const [draft, setDraft] = useState<Partial<CriteriaScores>>({});
  const [emotions, setEmotions] = useState<ViewingEmotion[]>([]);
  const [loading, setLoading] = useState(true), [loadError, setLoadError] = useState(''), [schemaMissing, setSchemaMissing] = useState(false);
  const [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [editorOpen, setEditorOpen] = useState(false);
  const [noticeError, setNoticeError] = useState(false);
  const [savingKind, setSavingKind] = useState<'rating' | 'emotions' | null>(null);
  const emotionsChanged = !!snapshot && (emotions.length !== snapshot.emotions.length || emotions.some(id => !snapshot.emotions.includes(id)));
  const lock = useRef(false), alive = useRef(true), request = useRef<AbortController | null>(null);
  const ready = RATING_CRITERIA.every(c => typeof draft[c.id] === 'number');
  const average = ready ? criteriaAverage(draft as CriteriaScores) : null;
  const completed = RATING_CRITERIA.filter(c => draft[c.id] !== undefined).length;
  const open = () => { if (!signedIn) auth(); else { setNotice(''); setNoticeError(false); setEditorOpen(true); } };
  useImperativeHandle(ref, () => ({ open }));
  const load = async (initialize = false) => {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setLoading(true);
    try {
      const r = await fetch(`/api/impressions?movieId=${movieId}`, { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) });
      const data = await r.json();
      if (controller.signal.aborted || !alive.current) return;
      if (!r.ok) {
        // Typed new API errors; text recognition also supports an older deployed server.
        setSchemaMissing(data.code === 'IMPRESSIONS_SCHEMA_NOT_READY' || (r.status === 503 && /миграци|migration|база данных.*не обновлена/iu.test(data.error || '')));
        throw Error(data.error || 'Не удалось загрузить впечатления');
      }
      setSnapshot(data); setLoadError(''); setSchemaMissing(false);
      if (initialize) { setDraft(data.mine || {}); setEmotions(data.emotions); }
    } catch (e) {
      if (!controller.signal.aborted && alive.current) setLoadError(e instanceof Error ? e.message : 'Нет соединения с сервером');
    } finally { if (!controller.signal.aborted && alive.current) setLoading(false); }
  };
  useEffect(() => {
    alive.current = true;
    // Fetch lifecycle is scoped to this movie/account mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(true);
    return () => { alive.current = false; request.current?.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = async (kind: 'rating' | 'emotions') => {
    if (!signedIn) { auth(); return; }
    if (lock.current || !snapshot || loading || loadError || (kind === 'emotions' && !emotionsChanged)) return;
    if (kind === 'rating' && !ready) return;
    const sentCriteria = { ...draft } as CriteriaScores, sentEmotions = [...emotions];
    lock.current = true; setBusy(true); setSavingKind(kind); setNotice(''); setNoticeError(false);
    let confirmed = false;
    try {
      if (kind === 'rating') {
        if (!await rate(sentCriteria)) {
          if (alive.current) { setNoticeError(true); setNotice('Сохранение оценки не подтверждено. Твои изменения остались в форме. Проверь оценку перед повторной попыткой.'); }
          return;
        }
      } else {
        const r = await fetch('/api/impressions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ movieId, emotions: sentEmotions }), signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw Error('Unconfirmed impressions');
      }
      confirmed = true;
      if (!alive.current) return;
      setSnapshot(current => current && (kind === 'rating' ? { ...current, mine: sentCriteria } : { ...current, emotions: sentEmotions }));
      setNotice(kind === 'rating' ? 'Оценка сохранена' : 'Впечатления сохранены');
      if (kind === 'rating') setEditorOpen(false);
      else {
        try { await onTagsSaved(); }
        catch { if (alive.current) setNotice('Впечатления сохранены. Не удалось обновить подборки — обнови страницу позже.'); }
      }
      if (alive.current) await load();
    } catch {
      if (alive.current) {
        setNoticeError(!confirmed);
        setNotice(confirmed ? 'Изменения сохранены. Не удалось обновить сводку — повтори загрузку позже.' : 'Не удалось подтвердить сохранение. Изменения остались в форме. Проверь свои ответы перед повторной попыткой.');
      }
    } finally { lock.current = false; if (alive.current) { setBusy(false); setSavingKind(null); } }
  };
  const unavailable = loadError && <div role="alert" className="impression-error">
    <div><strong>{schemaMissing ? 'Оценивание пока недоступно' : 'Не удалось загрузить оценки'}</strong><p>{schemaMissing ? 'База сайта ещё не обновлена. Прежние оценки сохранены; новые критерии и эмоции появятся после обновления администратором.' : 'Проверь соединение и попробуй ещё раз. Твои изменения не потеряны.'}</p></div>
    {!schemaMissing && <button type="button" className="impression-text-button" disabled={busy || loading} onClick={() => void load(!snapshot)}>{loading ? 'Проверяем…' : 'Повторить загрузку'}</button>}
  </div>;
  const visibleScore = overall || (snapshot?.mine ? criteriaAverage(snapshot.mine) : 0);
  const maxBin = Math.max(1, ...Array.from({ length: 10 }, (_, i) => ratingBinCount(ratingDist, i + 1)));
  return <section className="movie-impressions" aria-label="Рейтинг и впечатления" aria-busy={busy || loading}>
    <header className="impression-heading"><div><span className="impression-kicker">МНЕНИЕ ЗРИТЕЛЕЙ</span><h2>Рейтинг и впечатления</h2></div><span className="impression-vote-count"><Users size={14} />Голосов: {ratingCount}</span></header>
    <div className="impression-overview">
      <div className="impression-public-score"><span className="impression-score-star"><Star size={22} fill="currentColor" /></span><div><strong>{ratingCount ? Number(rating).toFixed(1) : '—'}</strong><span> / 10</span><small>Оценка сообщества</small></div></div>
      <div className="impression-histogram" role="img" aria-label={ratingCount ? `Распределение голосов: ${ratingCount} по шкале от 1 до 10` : 'Голосов пока нет'}>{Array.from({ length: 10 }, (_, i) => { const score = i + 1, count = ratingBinCount(ratingDist, score); return <div className="impression-hist-column" key={score} title={`${score}: ${count}`}><span className="impression-hist-count">{count || ''}</span><div className="impression-hist-track"><span style={{ height: `${count / maxBin * 100}%` }} /></div><small>{score}</small></div>; })}</div>
      <div className="impression-personal"><div><span>Твоя оценка</span><strong>{visibleScore ? visibleScore.toFixed(1) : '—'}<small> / 10</small></strong></div><button type="button" className="impression-edit-button" aria-haspopup="dialog" onClick={open}><Pencil size={14} />{!signedIn ? 'Войти и оценить' : visibleScore ? 'Изменить оценку' : 'Оценить'}</button></div>
    </div>
    {loading && !loadError && <p className="impression-loading" role="status">Загружаем впечатления…</p>}
    {!editorOpen && unavailable}
    {snapshot && !loadError && <details className="impression-community"><summary>Оценки по критериям <span>Подробных: {snapshot.detailedCount} <ArrowUpRight size={13} /></span></summary><div className="impression-averages">{RATING_CRITERIA.map(c => <div key={c.id}><span>{c.id === 'acting' ? actingLabel(category) : c.label}</span><b>{snapshot.averages[c.id] == null ? '—' : Number(snapshot.averages[c.id]).toFixed(1)}</b><meter min="0" max="10" value={snapshot.averages[c.id] ?? 0} aria-label={`Среднее: ${c.label}`} /></div>)}</div><p className="impression-footnote">Только оценки с заполненными критериями. Прежние общие баллы учитываются в рейтинге тайтла.</p></details>}
    {!loadError && <section className="impression-emotions" aria-label="Впечатления после просмотра"><div className="impression-emotion-heading"><h3><Heart size={15} />Настроение зрителей</h3><span>Теги для подбора кино · не влияют на балл</span></div><div className="impression-mood-tags" aria-label="Найти фильмы по впечатлениям">{VIEWING_EMOTIONS.filter(e => (snapshot?.emotionVotes[e.id] || 0) > 0).map(e => <a key={e.id} href={`/catalog?emotion=${e.id}`} onClick={event => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); go(`/catalog?emotion=${e.id}`); }}><span aria-hidden="true">{e.icon}</span>{e.label}<small>{snapshot?.emotionVotes[e.id]}</small><ArrowUpRight size={12} aria-hidden="true" /></a>)}{!snapshot?.emotionCount && <p>Пока без тегов. Поделись впечатлениями, чтобы помочь другим с выбором.</p>}</div><p className="impression-tag-hint">Нажми на тег, чтобы найти фильмы с таким же настроением.</p><details className="impression-my-moods"><summary>{snapshot?.emotions.length ? `Мои впечатления · ${snapshot.emotions.length}` : 'Отметить своё настроение'}</summary><p className="impression-tag-hint">Выбрано {emotions.length} из 3. {emotionsChanged ? 'Есть несохранённые изменения.' : 'Ответы сохранены.'} Сохранённые ответы станут тегами для поиска.</p><div className="impression-emotion-options" role="group" aria-label="Выбери до трёх впечатлений">{VIEWING_EMOTIONS.map(e => { const count = snapshot?.emotionVotes[e.id] || 0; return <button type="button" key={e.id} aria-pressed={emotions.includes(e.id)} disabled={busy || loading || (signedIn && emotions.length === 3 && !emotions.includes(e.id))} onClick={() => { if (!signedIn) { auth(); return; } setEmotions(previous => previous.includes(e.id) ? previous.filter(id => id !== e.id) : [...previous, e.id].slice(0, 3)); }}><span aria-hidden="true">{e.icon}</span>{e.label}{!!snapshot?.emotionCount && <small>{Math.round(count / snapshot.emotionCount * 100)}%</small>}</button>; })}</div><div className="impression-emotion-footer"><p>{snapshot?.emotionCount ? `Участников: ${snapshot.emotionCount} · доля выбравших эмоцию, сумма может быть больше 100%` : 'Впечатлений пока нет — стань первым.'}</p><button type="button" className="impression-text-button" disabled={signedIn && (busy || loading || !emotionsChanged)} aria-busy={savingKind === 'emotions'} onClick={() => void save('emotions')}>{signedIn ? <><Check size={14} />{savingKind === 'emotions' ? 'Сохраняем…' : emotions.length ? 'Сохранить впечатления' : snapshot?.emotions.length ? 'Убрать мои впечатления' : 'Нет изменений'}</> : 'Войти и поделиться впечатлениями'}</button></div></details></section>}
    {!editorOpen && notice && <p className="impression-notice" role={noticeError ? 'alert' : 'status'}>{notice}</p>}
    {editorOpen && <RatingDialog close={() => setEditorOpen(false)} busy={busy}>
      {unavailable || <>
        <p className="impression-dialog-intro">Пять критериев с равным весом. Итог — среднее, а не случайная цифра.</p>
        {!!overall && !snapshot?.mine && <p className="impression-legacy">Прежняя оценка <b>{overall.toFixed(1)}</b> сохранена. Заполни критерии, чтобы обновить её.</p>}
        <fieldset className="impression-criteria" disabled={busy || loading || !signedIn}><legend className="impression-sr-only">Оцени все пять критериев</legend>{RATING_CRITERIA.map(c => { const Icon = icons[c.id], label = c.id === 'acting' ? actingLabel(category) : c.label; return <div className="impression-criterion" key={c.id}><label htmlFor={`criterion-${c.id}`} title={c.hint}><Icon size={16} /><span>{label}</span>{draft[c.id] !== undefined && <Check className="impression-criterion-check" size={13} />}</label><div className="impression-criterion-input"><input id={`criterion-${c.id}`} type="range" min="1" max="10" step="0.5" aria-label={label} aria-valuetext={draft[c.id] === undefined ? 'Не оценено' : String(draft[c.id])} value={draft[c.id] ?? 5.5} data-empty={draft[c.id] === undefined} onChange={e => setDraft(previous => ({ ...previous, [c.id]: Number(e.target.value) }))} /><select aria-label={`Точный балл: ${label}`} value={draft[c.id] ?? ''} onChange={e => setDraft(previous => ({ ...previous, [c.id]: e.target.value ? Number(e.target.value) : undefined }))}><option value="">—</option>{Array.from({ length: 19 }, (_, i) => 1 + i / 2).map(n => <option key={n} value={n}>{n.toFixed(1)}</option>)}</select></div></div>; })}</fieldset>
        <div className="impression-dialog-total"><div><span>Твой итог</span><output aria-live="polite">{average?.toFixed(1) ?? '—'}<small> / 10</small></output></div><div className="impression-progress"><div aria-hidden="true">{RATING_CRITERIA.map(c => <i key={c.id} data-filled={draft[c.id] !== undefined} />)}</div><span>{ready ? 'Все критерии заполнены' : `${completed} из 5 критериев`}</span></div></div>
        {notice && <p role={noticeError ? 'alert' : 'status'} className="impression-notice">{notice}</p>}
        {loading && <p role="status" className="impression-notice">Загружаем сохранённые ответы…</p>}
        {busy && <p role="status" className="impression-notice">Сохраняем отправленные ответы. Дождись завершения запроса.</p>}
        <div className="impression-dialog-actions"><button type="button" className="impression-text-button" disabled={busy} onClick={() => setEditorOpen(false)}>Не сейчас</button><button type="button" className="impression-save-button" aria-busy={savingKind === 'rating'} disabled={!ready || busy || loading} onClick={() => void save('rating')}><Star size={15} />{busy ? 'Сохраняем…' : 'Сохранить оценку'}</button></div>
      </>}
    </RatingDialog>}
  </section>;
});
export default MovieImpressions;
