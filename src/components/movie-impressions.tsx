'use client';
import { useEffect, useRef, useState } from 'react';
import { RATING_CRITERIA, VIEWING_EMOTIONS, actingLabel, criteriaAverage, type CriteriaScores, type ImpressionSnapshot, type ViewingEmotion } from '@/lib/movie-impressions';
import './movie-impressions.css';

type Props = { movieId: number; category: string; signedIn: boolean; overall: number; auth: () => void; rate: (criteria: CriteriaScores) => Promise<boolean> };
export default function MovieImpressions(props: Props) {
  // Remount on identity/movie change; no previous account's answers or drafts survive.
  return <ImpressionEditor key={`${props.movieId}:${props.signedIn}`} {...props} />;
}
function ImpressionEditor({ movieId, category, signedIn, overall, auth, rate }: Props) {
  const [snapshot, setSnapshot] = useState<ImpressionSnapshot | null>(null);
  const [draft, setDraft] = useState<Partial<CriteriaScores>>({});
  const [emotions, setEmotions] = useState<ViewingEmotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const alive = useRef(true);
  const request = useRef<AbortController | null>(null);
  const ready = RATING_CRITERIA.every(c => typeof draft[c.id] === 'number');
  const average = ready ? criteriaAverage(draft as CriteriaScores) : null;
  const load = async (initialize = false) => {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    try {
      const r = await fetch(`/api/impressions?movieId=${movieId}`, { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || 'Не удалось загрузить впечатления');
      if (!alive.current) return;
      setSnapshot(data); setLoadError('');
      if (initialize) { setDraft(data.mine || {}); setEmotions(data.emotions); }
    } catch (e) {
      if (!controller.signal.aborted && alive.current) setLoadError(e instanceof Error ? e.message : 'Не удалось загрузить впечатления');
    } finally { if (!controller.signal.aborted && alive.current) setLoading(false); }
  };
  useEffect(() => {
    alive.current = true;
    // load only commits state after the network promise resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(true);
    return () => { alive.current = false; request.current?.abort(); };
    // Editor is keyed by movie and account identity at the call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = async (kind: 'rating' | 'emotions') => {
    if (!signedIn) { auth(); return; }
    if (lock.current || !snapshot || loading || loadError) return;
    lock.current = true; setBusy(true); setNotice('');
    try {
      if (kind === 'rating') {
        if (!ready) return;
        const ok = await rate(draft as CriteriaScores);
        if (!alive.current) return;
        if (!ok) { setNotice('Оценка не сохранена. Твои изменения остались в форме.'); return; }
      } else {
        const r = await fetch('/api/impressions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ movieId, emotions }), signal: AbortSignal.timeout(15000) });
        if (!r.ok) { const data = await r.json(); throw Error(data.error || 'Не удалось сохранить впечатления'); }
      }
      if (alive.current) { setNotice(kind === 'rating' ? 'Оценка сохранена' : 'Впечатления сохранены'); await load(); }
    } catch (e) { if (alive.current) setNotice(e instanceof Error ? e.message : 'Не удалось сохранить'); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  };
  return <div className="movie-impressions" aria-busy={busy || loading}>
    <header><span className="eyebrow">ТВОЙ ВЗГЛЯД</span><h2>Из чего складывается оценка</h2><p>Пять равных критериев. Итог считаем автоматически, впечатления — отдельно.</p></header>
    {loading && <p role="status">Загружаем оценки и впечатления…</p>}
    {loadError && <div role="alert" className="impression-error"><p>{loadError}</p><button className="outline-btn" disabled={busy} onClick={() => { setLoading(true); void load(!snapshot); }}>Повторить загрузку</button></div>}
    {!!overall && !snapshot?.mine && <p className="impression-legacy">Твоя прежняя общая оценка: <b>{overall.toFixed(1)} / 10</b>. Она сохранена. Баллы по критериям появятся, только когда ты заполнишь их сам.</p>}
    <div className="impression-score-layout">
      <fieldset disabled={busy || loading || !!loadError || !signedIn} className="impression-criteria"><legend>Оцени все пять критериев</legend>
        {RATING_CRITERIA.map(c => <label key={c.id}><span><b>{c.id === 'acting' ? actingLabel(category) : c.label}</b><small>{c.hint}</small></span><select aria-label={c.id === 'acting' ? actingLabel(category) : c.label} value={draft[c.id] ?? ''} onChange={e => setDraft(previous => ({ ...previous, [c.id]: e.target.value ? Number(e.target.value) : undefined }))}><option value="">—</option>{Array.from({ length: 19 }, (_, i) => 1 + i / 2).map(n => <option key={n} value={n}>{n.toFixed(1)}</option>)}</select></label>)}
      </fieldset>
      <div className="impression-total"><span>Твоя итоговая оценка</span><output aria-live="polite">{average?.toFixed(1) ?? '—'}<small> / 10</small></output><p>{ready ? 'Среднее пяти критериев · равный вес' : `${RATING_CRITERIA.filter(c => draft[c.id] !== undefined).length} из 5 критериев заполнено`}</p><button className="primary-btn" disabled={signedIn && (!ready || busy || loading || !!loadError)} onClick={() => void save('rating')}>{signedIn ? busy ? 'Сохраняем…' : 'Сохранить оценку' : 'Войти и оценить'}</button></div>
    </div>
    {snapshot && <details className="impression-community"><summary>Как оценили зрители · подробных оценок: {snapshot.detailedCount}</summary><p>Старые общие оценки входят в рейтинг фильма, но не в средние по критериям.</p>{RATING_CRITERIA.map(c => <div className="impression-average" key={c.id}><span>{c.id === 'acting' ? actingLabel(category) : c.label}</span><meter min="0" max="10" value={snapshot.averages[c.id] ?? 0} aria-label={`Среднее: ${c.label}`} /><b>{snapshot.averages[c.id] == null ? '—' : Number(snapshot.averages[c.id]).toFixed(1)}</b></div>)}</details>}
    <section className="impression-emotions" aria-label="Впечатления после просмотра"><h3>Что осталось после просмотра?</h3><p>Выбери до трёх впечатлений. Это не оценка качества и не влияет на рейтинг.</p><div className="impression-emotion-options" role="group" aria-label="Выбери до трёх впечатлений">{VIEWING_EMOTIONS.map(e => <button type="button" key={e.id} aria-pressed={emotions.includes(e.id)} disabled={busy || loading || !!loadError || (signedIn && emotions.length === 3 && !emotions.includes(e.id))} onClick={() => { if (!signedIn) { auth(); return; } setEmotions(previous => previous.includes(e.id) ? previous.filter(id => id !== e.id) : [...previous, e.id].slice(0, 3)); }}><span aria-hidden="true">{e.icon}</span>{e.label}</button>)}</div><button className="outline-btn" disabled={signedIn && (busy || loading || !!loadError)} onClick={() => void save('emotions')}>{signedIn ? emotions.length ? 'Сохранить впечатления' : 'Убрать мои впечатления' : 'Войти и поделиться впечатлениями'}</button>
      {snapshot && <div className="impression-emotion-summary"><h4>Общая картина · участников: {snapshot.emotionCount}</h4>{!snapshot.emotionCount ? <p>Впечатлений пока нет. Здесь появится голос зрителей, а не предположение по жанру.</p> : <><p>Доля участников, выбравших впечатление. Можно выбрать несколько, поэтому сумма может быть больше 100%.</p>{VIEWING_EMOTIONS.map(e => { const count = snapshot.emotionVotes[e.id] || 0; return <div className="impression-average" key={e.id}><span>{e.icon} {e.label}</span><meter min="0" max={snapshot.emotionCount} value={count} aria-label={e.label} /><b>{Math.round(count / snapshot.emotionCount * 100)}% <small>({count})</small></b></div>; })}</>}</div>}
    </section>
    <p role="status" aria-live="polite">{notice}</p>
  </div>;
}
