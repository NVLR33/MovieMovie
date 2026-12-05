'use client';
import { useEffect, useRef, useState } from 'react';
import { Bug, X } from 'lucide-react';
import { trapDialogFocus } from '@/lib/dialog-focus';
import { REPORT_KINDS } from '@/lib/issue-reports';
import './issue-reports.css';

type Props = { signedIn: boolean; auth: () => void; movie?: { id: number; title: string }; compact?: boolean; en?: boolean };
export default function IssueReportButton({ signedIn, auth, movie, compact, en }: Props) {
  const [open, setOpen] = useState(false);
  const label = movie ? 'Нашли ошибку?' : en ? 'Report a bug' : 'Сообщить о баге';
  return <><button type="button" className={`issue-report-trigger ${compact ? 'issue-report-compact' : ''}`} aria-label={label} title={label} aria-haspopup="dialog" onClick={() => signedIn ? setOpen(true) : auth()}><Bug size={17} aria-hidden="true" /><span>{label}</span></button>{open && signedIn && <ReportForm movie={movie} close={() => setOpen(false)} />}</>;
}
function ReportForm({ movie, close }: { movie?: Props['movie']; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), pending = useRef(false), nonce = useRef(crypto.randomUUID());
  const [kind, setKind] = useState(movie ? 'metadata' : 'functionality'), [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [savedId, setSavedId] = useState<number | null>(null);
  useEffect(() => {
    const el = dialog.current!, previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    el.showModal(); document.body.style.overflow = 'hidden';
    return () => { el.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog className="issue-report-dialog" ref={dialog} onKeyDown={trapDialogFocus} aria-labelledby="issue-report-title" onCancel={e => { e.preventDefault(); if (!pending.current) close(); }} onClick={e => { if (e.target === e.currentTarget && !pending.current) close(); }}>
    <form onSubmit={async e => {
      e.preventDefault(); if (pending.current || savedId) return;
      pending.current = true; setBusy(true); setError('');
      try {
        const r = await fetch('/api/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ movieId: movie?.id ?? null, kind, description, pagePath: window.location.pathname, submissionId: nonce.current }), signal: AbortSignal.timeout(20000) });
        const data = await r.json(); if (!r.ok) throw Error(data.error || 'Не удалось отправить заявку');
        setSavedId(data.id);
      } catch (e) { setError(e instanceof Error ? e.message : 'Нет соединения. Попробуй ещё раз.'); }
      finally { pending.current = false; setBusy(false); }
    }}>
      <header><h2 id="issue-report-title">{savedId ? 'Спасибо, что помогаете!' : movie ? 'Ошибка в тайтле' : 'Сообщить о баге'}</h2><button type="button" className="square-btn" aria-label="Закрыть сообщение об ошибке" disabled={busy} onClick={close}><X size={20} /></button></header>
      {savedId ? <div role="status"><p>Заявка <b>#{savedId}</b> отправлена. Администраторы и модераторы проверят её.</p><button type="button" className="primary-btn" onClick={close}>Готово</button></div> : <>
        <p>{movie ? `Тайтл: ${movie.title}. ` : ''}Опиши, что пошло не так, как повторить ошибку и какого результата ты ожидал.</p>
        <p className="issue-report-privacy">Приложим адрес текущей страницы без параметров. Заявку увидит только команда сайта. Не указывай пароли и другие личные данные.</p>
        <label>Тип ошибки<select aria-label="Тип ошибки" value={kind} disabled={busy} onChange={e => { setKind(e.target.value); nonce.current = crypto.randomUUID(); }}>{Object.entries(REPORT_KINDS).filter(([id]) => movie || id !== 'metadata').map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></label>
        <label>Описание ошибки<textarea aria-label="Описание ошибки" autoFocus required minLength={10} maxLength={3000} rows={6} disabled={busy} value={description} onChange={e => { setDescription(e.target.value); nonce.current = crypto.randomUUID(); }} placeholder="Например: на телефоне нажимаю «Смотреть трейлер», но видео не запускается…" /></label>
        <small>{description.length} / 3000 · минимум 10 символов</small>
        {error && <p role="alert" className="issue-report-error">{error} Текст остался в форме.</p>}
        <div className="issue-report-actions"><button type="button" className="outline-btn" disabled={busy} onClick={close}>Отмена</button><button className="primary-btn" disabled={busy || description.trim().length < 10}>{busy ? 'Отправляем…' : 'Отправить заявку'}</button></div>
      </>}
    </form>
  </dialog>;
}
