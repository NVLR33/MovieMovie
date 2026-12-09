'use client';
import { useEffect, useRef, useState } from 'react';
import type { Film } from '@/lib/data';
import type { ChoiceSnapshot } from '@/lib/shared-choice';
import { sessionPosition } from '@/lib/shared-cinema-session';
import { loadCinemaYouTube, type CinemaPlayer } from '@/lib/shared-cinema-youtube';
type Command = (action: string, extra?: Record<string, unknown>) => Promise<boolean>;
const title = (films: Film[], id: number) => films.find(film => film.id === id)?.title ?? `Тайтл №${id}`;

export function ProgrammeBuilder({ room, films, busy, command }: { room: ChoiceSnapshot; films: Film[]; busy: boolean; command: Command }) {
  const [ids, setIds] = useState(room.eligibleIds ?? []);
  const available = room.eligibleIds ?? [];
  const move = (index: number, offset: number) => setIds(current => { const next = [...current]; [next[index], next[index + offset]] = [next[index + offset], next[index]]; return next; });
  return <details className="shared-cinema-programme"><summary>Составить программу вечера</summary>
    <p>Вместо одного случайного фильма можно утвердить очередь из общего пересечения. Каждый тайтл уже одобрен всеми; порядок задаёт ведущий. Изменение общего пересечения обновляет этот черновик программы. Лимит времени комнаты относится к одному тайтлу, не ко всей программе.</p>
    <fieldset disabled={busy}><legend>Тайтлы программы</legend>{available.map(id => <label key={id}><input type="checkbox" checked={ids.includes(id)} onChange={event => setIds(current => event.target.checked ? [...current, id] : current.filter(item => item !== id))} />{title(films, id)}</label>)}</fieldset>
    <ol>{ids.map((id, index) => <li key={id}><span>{title(films, id)}</span><div className="shared-choice-actions"><button disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label={`Выше: ${title(films, id)}`}>Выше</button><button disabled={busy || index === ids.length - 1} onClick={() => move(index, 1)} aria-label={`Ниже: ${title(films, id)}`}>Ниже</button></div></li>)}</ol>
    <button className="primary-btn" disabled={busy || !ids.length} onClick={() => void command('programme', { movieIds: ids })}>Утвердить программу ({ids.length})</button>
  </details>;
}

function SynchronizedPlayer({ room }: { room: ChoiceSnapshot }) {
  const [connected, setConnected] = useState(false), [ready, setReady] = useState(false), [error, setError] = useState(''), [blocked, setBlocked] = useState(false), [waiting, setWaiting] = useState(false), [ended, setEnded] = useState(false);
  const container = useRef<HTMLDivElement>(null), player = useRef<CinemaPlayer | null>(null);
  const sample = useRef({ session: room.session!, serverNow: room.serverNow, received: 0 });
  useEffect(() => { sample.current = { session: room.session!, serverNow: room.serverNow, received: performance.now() }; }, [room.session, room.serverNow]);
  const apply = () => {
    const api = player.current;
    if (!api) return;
    const { session, serverNow, received } = sample.current;
    if (performance.now() - received > 6000 || document.visibilityState !== 'visible') { api.pauseVideo(); return; }
    const target = sessionPosition(session, serverNow + performance.now() - received);
    const duration = api.getDuration();
    if (duration > 0 && target >= duration) { api.pauseVideo(); setEnded(true); return; }
    setEnded(false);
    if (Math.abs(api.getCurrentTime() - target) > 2) api.seekTo(target, true);
    if (session.state === 'playing') { if (![1, 3].includes(api.getPlayerState())) api.playVideo(); }
    else if (api.getPlayerState() !== 2) api.pauseVideo();
  };
  useEffect(() => {
    if (!connected || !container.current) return;
    let cancelled = false;
    const timeout = setTimeout(() => { if (!cancelled) setError('Плеер не подтвердил готовность. Отключись и попробуй подключиться снова.'); }, 20000);
    const target = document.createElement('div'); container.current.replaceChildren(target);
    void loadCinemaYouTube().then(api => {
      if (cancelled) return;
      player.current = new api.Player(target, {
        videoId: room.session!.source!.split('/').at(-1)!, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
        playerVars: { enablejsapi: 1, origin: location.origin, playsinline: 1, rel: 0 },
        events: {
          onReady: () => { if (!cancelled) { clearTimeout(timeout); setReady(true); } },
          onError: event => { clearTimeout(timeout); player.current?.pauseVideo?.(); if (!cancelled) setError(`Плеер YouTube: ошибка ${event.data}. Проверь доступность видео, право встраивания и свой доступ. Общее состояние не означает, что видео у всех играет.`); },
          onAutoplayBlocked: () => { if (!cancelled) setBlocked(true); },
        },
      });
    }).catch(failure => { clearTimeout(timeout); if (!cancelled) setError((failure as Error).message); });
    return () => { cancelled = true; clearTimeout(timeout); player.current?.destroy(); player.current = null; };
    // Source changes remount this component; playback snapshots must not recreate the iframe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);
  useEffect(() => {
    if (!connected || !ready || error) return;
    const tick = () => {
      const stale = performance.now() - sample.current.received > 6000; setWaiting(stale);
      if (stale || document.visibilityState !== 'visible') player.current?.pauseVideo();
      else if (!blocked) apply();
    };
    tick(); const timer = setInterval(tick, 1000);
    window.addEventListener('focus', tick); document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); window.removeEventListener('focus', tick); document.removeEventListener('visibilitychange', tick); };
  });
  return <div className="shared-cinema-player">
    <p>Каждый подключается отдельно. YouTube получает сетевой запрос только после подключения; нужен собственный доступ к видео. Автозапуск и региональная доступность зависят от браузера и сервиса.</p>
    {!connected ? <button className="primary-btn" onClick={() => { setError(''); setConnected(true); }}>Подключить мой плеер</button> : <>
      <div className="shared-cinema-screen" ref={container} aria-label="Синхронизируемый плеер YouTube" />
      {!ready && !error && <p role="status">Подключаем API плеера…</p>}
      {ready && !error && <p role="status">Плеер подключён к общему времени. Проверка позиции раз в секунду; команды комнаты доставляются опросом, это не покадровая синхронизация.</p>}
      {ended && <p role="status">Достигнут конец видео. Следующий тайтл включает ведущий; автоматического перехода и отметки просмотра нет.</p>}
      {waiting && <p role="status">Нет свежего состояния комнаты больше 6 секунд. Локальное воспроизведение приостановлено до обновления.</p>}
      {blocked && <p role="status">Браузер запретил запуск. Нажми «Продолжить в моём плеере».</p>}
      {ready && <button onClick={() => { setBlocked(false); apply(); }}>Продолжить в моём плеере</button>}
      <button onClick={() => { setConnected(false); setReady(false); setBlocked(false); setError(''); }}>Отключить мой плеер</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
export default function SharedCinemaSession({ room, films, host, busy, healthy, command }: { room: ChoiceSnapshot; films: Film[]; host: boolean; busy: boolean; healthy: boolean; command: Command }) {
  const session = room.session!;
  const [sourceDraft, setSourceDraft] = useState({ value: '', revision: session.revision }), [position, setPosition] = useState('0');
  const sourceStale = !!sourceDraft.value && sourceDraft.revision !== session.revision;
  const send = (action: string, extra: Record<string, unknown> = {}) => command(action, { ...extra, sessionVersion: session.revision });
  const move = (index: number, offset: number) => { const ids = [...session.queueIds]; [ids[index], ids[index + offset]] = [ids[index + offset], ids[index]]; void send('queue_order', { movieIds: ids }); };
  return <section className="shared-cinema-session" aria-label="Общий просмотр">
    <h2>Программа вечера</h2>
    <ol>{session.queueIds.map((id, index) => <li key={id} aria-current={index === session.index ? 'step' : undefined}><span>{title(films, id)} {index < session.index ? '· пройдено в программе' : index === session.index ? '· сейчас' : ''}</span>
      {host && index > session.index && <div className="shared-choice-actions"><button disabled={busy || index === session.index + 1} aria-label={`Выше в очереди: ${title(films, id)}`} onClick={() => move(index, -1)}>Выше</button><button disabled={busy || index === session.queueIds.length - 1} aria-label={`Ниже в очереди: ${title(films, id)}`} onClick={() => move(index, 1)}>Ниже</button></div>}
    </li>)}</ol>
    <h3>Сейчас: {title(films, session.queueIds[session.index])}</h3>
    <p>Общее состояние: {session.state === 'playing' ? 'воспроизведение' : 'пауза'} · позиция снимка {Math.floor(sessionPosition(session, room.serverNow))} с. Управляет ведущий кнопками «для всех»; кнопки внутри YouTube действуют локально и сверяются с комнатой. Это состояние сервера, не подтверждение воспроизведения у каждого.</p>
    {host && <>
      <form onSubmit={event => { event.preventDefault(); if (!sourceStale) void command('source', { source: sourceDraft.value, sessionVersion: sourceDraft.revision }).then(saved => { if (saved) setSourceDraft({ value: '', revision: sourceDraft.revision + 1 }); }); }}><label>Ссылка YouTube для текущего тайтла<input type="url" required value={sourceDraft.value} onChange={event => setSourceDraft(current => ({ value: event.target.value, revision: current.value ? current.revision : session.revision }))} placeholder="https://www.youtube.com/watch?v=…" /></label><button disabled={busy || sourceStale}>Подключить источник для всех</button></form>
      {sourceStale && <p role="status">Сеанс изменился. Сбрось черновик источника, прежде чем задавать видео заново.</p>}
      <button disabled={busy} onClick={() => setSourceDraft({ value: '', revision: session.revision })}>Сбросить черновик источника</button>
      <p>Укажи именно нужное видео. Каталог не подтверждает соответствие источника, право просмотра или отсутствие рекламы. Для сериала выбери конкретную серию; автоматического перехода между сериями нет.</p>
      <div className="shared-choice-actions"><button disabled={busy || !session.source} onClick={() => void send('playback', { operation: 'play' })}>Играть для всех</button><button disabled={busy || !session.source} onClick={() => void send('playback', { operation: 'pause' })}>Пауза для всех</button><button disabled={busy || !session.source} onClick={() => void send('source', { source: null })}>Убрать общий источник</button></div>
      <form onSubmit={event => { event.preventDefault(); void send('playback', { operation: 'seek', position: Number(position) }); }}><label>Общая позиция, секунд<input type="number" min={0} max={86400} step={1} required value={position} onChange={event => setPosition(event.target.value)} /></label><button disabled={busy || !session.source}>Перемотать для всех</button></form>
      <button disabled={busy || session.index + 1 === session.queueIds.length} onClick={() => { if (confirm('Перейти к следующему тайтлу? У всех будет пауза, текущий источник сбросится. Отметка просмотра не добавляется.')) void send('next'); }}>Следующий тайтл</button>
    </>}
    {!healthy ? <p role="status">Связь с комнатой потеряна. Плеер отключён до успешного обновления.</p> : session.source ? <SynchronizedPlayer key={`${room.round}:${session.index}:${session.source}`} room={room} /> : <p>Ведущий ещё не указал источник. Переход к следующему тайтлу не подставляет трейлер или случайное видео.</p>}
    <p className="shared-choice-note">Скрытая вкладка локально приостанавливает плеер и сверяется при возвращении. Нет свежего состояния больше 6 секунд — локальная пауза. Никаких автоматических отметок просмотра, XP или переходов по окончании ролика. При обрыве связи локальный плеер отключается; после восстановления подключись снова. Для изменения состава программы нужна новая подготовка со сбросом ответов.</p>
  </section>;
}
