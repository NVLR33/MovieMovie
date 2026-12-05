'use client';
import { useEffect, useRef, useState } from 'react';
import { REPORT_KINDS, REPORT_STATUSES, type IssueReport, type ReportStatus } from '@/lib/issue-reports';
import './issue-reports.css';
type Queue = { items: IssueReport[]; total: number; pages: number; counts: Partial<Record<ReportStatus, number>> };
function ReportCard({ report, reload, go }: { report: IssueReport; reload: () => void; go: (url: string) => void }) {
  const [status, setStatus] = useState(report.status), [note, setNote] = useState(report.note), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const pending = useRef(false);
  return <article className="issue-report-card">
    <header><h3>#{report.id} · {REPORT_KINDS[report.kind]}</h3><strong>{REPORT_STATUSES[report.status]}</strong></header>
    <p>{report.author || 'Удалённый аккаунт'} · {new Date(report.createdAt).toLocaleString('ru-RU')}</p>
    {report.movieTitle && <p>Тайтл: {report.movieId ? <button type="button" className="text-link" onClick={() => go(`/movie/${report.movieId}`)}>{report.movieTitle}</button> : report.movieTitle}</p>}
    <p className="issue-report-path">Страница: <button type="button" className="text-link" onClick={() => go(report.pagePath)}>{report.pagePath}</button></p>
    <p className="issue-report-description">{report.description}</p>
    {report.reviewer && <p>Последняя обработка: {report.reviewer} · {new Date(report.updatedAt).toLocaleString('ru-RU')}</p>}
    <form onSubmit={async e => {
      e.preventDefault(); if (pending.current) return;
      pending.current = true; setBusy(true); setError('');
      try {
        const r = await fetch('/api/reports', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: report.id, version: report.version, status, note }), signal: AbortSignal.timeout(20000) });
        const data = await r.json(); if (!r.ok) throw Error(data.error || 'Не удалось обработать заявку');
        reload();
      } catch (e) { setError(e instanceof Error ? e.message : 'Нет соединения'); }
      finally { pending.current = false; setBusy(false); }
    }}>
      <label>Статус заявки #{report.id}<select aria-label={`Статус заявки #${report.id}`} disabled={busy} value={status} onChange={e => setStatus(e.target.value as ReportStatus)}>{Object.entries(REPORT_STATUSES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label>Результат обработки #{report.id}<textarea aria-label={`Результат обработки #${report.id}`} rows={3} maxLength={1000} required={['resolved', 'dismissed'].includes(status)} minLength={['resolved', 'dismissed'].includes(status) ? 3 : undefined} disabled={busy} value={note} onChange={e => setNote(e.target.value)} placeholder="Что исправили или почему закрыли заявку. Внутренняя заметка команды." /></label>
      {error && <p role="alert" className="issue-report-error">{error}</p>}
      <button className="primary-btn" disabled={busy || (status === report.status && note === report.note)}>{busy ? 'Сохраняем…' : 'Сохранить обработку'}</button>
    </form>
  </article>;
}
export default function IssueReportsQueue({ go }: { go: (url: string) => void }) {
  const [status, setStatus] = useState('new'), [query, setQuery] = useState(''), [search, setSearch] = useState(''), [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [data, setData] = useState<Queue | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    // Reset the visible remote snapshot for this abortable request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true); setError('');
    fetch('/api/reports?' + new URLSearchParams({ status, q: search, page: String(page) }), { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]) }).then(async r => { const value = await r.json(); if (!r.ok) throw Error(value.error || 'Не удалось загрузить заявки'); return value; }).then(value => { if (!controller.signal.aborted) setData(value); }).catch(e => { if (!controller.signal.aborted) setError(e.message || 'Не удалось загрузить заявки'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [status, search, page, revision]);
  const reload = () => setRevision(v => v + 1);
  return <section className="issue-reports-queue" aria-label="Заявки об ошибках">
    <header><span className="eyebrow">ОБРАТНАЯ СВЯЗЬ</span><h2>Ошибки и баги</h2><p>Заявки видны только администраторам и модераторам. При закрытии укажи результат; изменения фиксируются в журнале действий.</p></header>
    <div className="issue-report-filters"><label>Фильтр статуса<select aria-label="Фильтр статуса" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="all">Все статусы</option>{Object.entries(REPORT_STATUSES).map(([id, label]) => <option key={id} value={id}>{label}{data?.counts[id as ReportStatus] ? ` · ${data.counts[id as ReportStatus]}` : ''}</option>)}</select></label><form onSubmit={e => { e.preventDefault(); setSearch(query.trim()); setPage(1); }}><label>Поиск заявок<input type="search" maxLength={150} value={query} onChange={e => setQuery(e.target.value)} placeholder="Номер, описание, тайтл или автор" /></label><button className="outline-btn">Найти</button></form><button type="button" className="outline-btn" onClick={reload}>Обновить очередь</button></div>
    {loading ? <p role="status">Загружаем заявки…</p> : error ? <p role="alert" className="issue-report-error">{error} <button type="button" onClick={reload}>Повторить загрузку</button></p> : data && <><p role="status">Найдено: {data.total}</p>{!data.items.length && <p>В этом разделе заявок пока нет.</p>}{data.items.map(report => <ReportCard key={`${report.id}:${report.version}`} report={report} reload={reload} go={go} />)}<nav className="issue-report-actions" aria-label="Страницы заявок"><button type="button" className="outline-btn" disabled={page === 1} onClick={() => setPage(v => v - 1)}>Назад</button><span>Страница {page} из {data.pages}</span><button type="button" className="outline-btn" disabled={page >= data.pages} onClick={() => setPage(v => v + 1)}>Далее</button></nav></>}
  </section>;
}
