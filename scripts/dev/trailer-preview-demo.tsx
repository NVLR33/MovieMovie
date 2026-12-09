import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import DirectTrailerFrame from '../../src/components/movie/direct-trailer-frame';
import { needsIsolatedTrailerDocument } from '../../src/lib/direct-trailer-document';
import MaterialCover from '../../src/components/movie/material-cover';
import { useTrailerAutoplayPreference } from '../../src/lib/trailer-autoplay-preference';
import { trailerSource } from '../../src/lib/trailers';
import {
  readTrailerBrowserConditions, rutubeDiagnosticEvent, trailerDiagnosticReport,
  type TrailerBrowserConditions, type TrailerDiagnosticEntry, type TrailerDiagnosticEvent,
} from '../../src/lib/trailer-preview-diagnostics';

const TABOO = 'https://rutube.ru/play/embed/de17d4d3524324074959a01196931304';
// Existing production reference; this demo does not assert current availability.
const DIRECT = 'https://www.kino-teatr.ru/video/32676/video_32676_058a.mp4';
const conditionsLabels: Record<keyof TrailerBrowserConditions, string> = {
  visible: 'Вкладка видима', desktopPointer: 'Мышь и поддержка наведения',
  reducedMotion: 'Уменьшение движения (блокирует превью)', saveData: 'Экономия трафика (блокирует превью)',
  autoplayPermission: 'Autoplay разрешён родительской страницей',
};
function Demo() {
  const [autoplay, setAutoplay] = useTrailerAutoplayPreference();
  const localMP4 = location.protocol === 'https:' ? new URL('/sample-trailer.mp4', location.href).href : null;
  const [draft, setDraft] = useState(TABOO);
  const [url, setUrl] = useState(TABOO);
  const [manual, setManual] = useState(false);
  const [status, setStatus] = useState('Наведи мышь на обложку и подержи');
  const [conditions, setConditions] = useState<TrailerBrowserConditions | null>(null);
  const [entries, setEntries] = useState<TrailerDiagnosticEntry[]>([]);
  const [copyStatus, setCopyStatus] = useState('');
  const area = useRef<HTMLDivElement>(null);
  const manualArea = useRef<HTMLDivElement>(null);
  const began = useRef(0);
  const lastTimeLog = useRef(0);
  const videoSamples = useRef(new WeakMap<HTMLVideoElement, number>());
  const lastPhase = useRef('idle');
  const source = trailerSource(url);
  const log = useCallback((scope: TrailerDiagnosticEntry['scope'], event: TrailerDiagnosticEvent) => {
    const entry = { ...event, scope, atMs: Math.round(performance.now() - began.current) };
    setEntries(previous => [...previous.slice(-59), entry]);
  }, []);

  useEffect(() => {
    began.current = performance.now();
    const wired = new Map<HTMLVideoElement, () => void>();
    const refreshConditions = () => setConditions(readTrailerBrowserConditions());
    const refresh = () => {
      const previews = [...area.current!.querySelectorAll('.trailer-preview')];
      const preview = previews.find(node => node.getAttribute('data-playing') === 'true') ?? previews[0];
      const phase = preview?.getAttribute('data-playing') === 'true' ? 'playing' : preview ? 'pending' : 'idle';
      if (phase !== lastPhase.current) {
        lastPhase.current = phase; log('cover', { type: `preview:${phase}` });
      }
      setStatus(preview?.getAttribute('data-playing') === 'true'
        ? 'Обложка: плеер сообщил о воспроизведении'
        : preview ? 'Обложка: ждём воспроизведения…' : 'Превью остановлено. Для повтора убери мышь и наведи снова.');
      const videos: { video: HTMLVideoElement; scope: 'cover' | 'manual' }[] = [];
      for (const [root, scope] of [[area.current!, 'cover'], [manualArea.current!, 'manual']] as const) {
        for (const video of root.querySelectorAll('video')) videos.push({ video, scope });
        for (const frame of root.querySelectorAll<HTMLIFrameElement>('.trailer-direct-frame')) {
          const video = frame.contentDocument?.querySelector('video');
          if (video) videos.push({ video, scope });
        }
      }
      for (const { video, scope } of videos) {
        if (wired.has(video)) continue;
        const listen = (event: Event) => {
          if (event.type === 'timeupdate') {
            const previous = videoSamples.current.get(video) ?? -Infinity;
            if (performance.now() - previous < 1000) return;
            videoSamples.current.set(video, performance.now());
          }
          log(scope, {
            type: `video:${event.type}`,
            ...(event.type === 'timeupdate' ? { time: Math.round(video.currentTime * 10) / 10 } : {}),
            ...(event.type === 'error' ? { code: String(video.error?.code ?? 'unknown') } : {}),
          });
        };
        const names = ['loadstart', 'loadedmetadata', 'canplay', 'playing', 'waiting', 'stalled', 'pause', 'ended', 'error', 'timeupdate'];
        names.forEach(name => video.addEventListener(name, listen));
        wired.set(video, () => names.forEach(name => video.removeEventListener(name, listen)));
        if (video.error) log(scope, { type: 'video:error', code: String(video.error.code) });
      }
      for (const [video, cleanup] of wired) if (!video.isConnected || (video.ownerDocument !== document && !video.ownerDocument.defaultView?.frameElement?.isConnected)) { cleanup(); wired.delete(video); }
    };
    const observer = new MutationObserver(refresh);
    // srcdoc children are a different document and are not seen by the outer observer.
    document.addEventListener('load', refresh, true);
    const receive = (event: MessageEvent) => {
      const frames = [
        ...area.current!.querySelectorAll<HTMLIFrameElement>('iframe'),
        ...manualArea.current!.querySelectorAll<HTMLIFrameElement>('iframe'),
      ];
      for (const frame of frames) {
        const value = rutubeDiagnosticEvent(event, frame);
        if (!value) continue;
        // A bounded report needs progress samples, not every 100ms tick.
        if (value.type === 'player:currentTime') {
          if (performance.now() - lastTimeLog.current < 1000) return;
          lastTimeLog.current = performance.now();
        }
        log(area.current!.contains(frame) ? 'cover' : 'manual', value);
      }
    };
    const lifecycle = (event: Event) => { refreshConditions(); log('page', { type: event.type }); };
    const pointer = () => { refreshConditions(); log('cover', { type: 'pointerenter' }); };
    const element = area.current!;
    observer.observe(element, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-playing'] });
    observer.observe(manualArea.current!, { childList: true, subtree: true });
    element.addEventListener('pointerenter', pointer);
    window.addEventListener('message', receive);
    window.addEventListener('blur', lifecycle);
    window.addEventListener('focus', lifecycle);
    document.addEventListener('visibilitychange', lifecycle);
    // Scheduled rather than changing React state synchronously in the effect.
    const initial = setTimeout(refreshConditions, 0);
    return () => {
      document.removeEventListener('load', refresh, true);
      clearTimeout(initial); observer.disconnect(); wired.forEach(cleanup => cleanup());
      element.removeEventListener('pointerenter', pointer);
      window.removeEventListener('message', receive);
      window.removeEventListener('blur', lifecycle);
      window.removeEventListener('focus', lifecycle);
      document.removeEventListener('visibilitychange', lifecycle);
    };
  }, [log]);

  const choose = (value: string) => {
    const selected = trailerSource(value);
    if (!selected?.hover) return setStatus('Нужна ссылка MP4/WebM, YouTube, Rutube или VK.');
    setManual(false); setUrl(value); setDraft(value); setEntries([]); setCopyStatus('');
    began.current = performance.now(); lastTimeLog.current = 0;
    setStatus('Источник выбран. Наведи мышь на обложку.');
  };
  const report = () => JSON.stringify(trailerDiagnosticReport(source, readTrailerBrowserConditions(), entries), null, 2);
  let manualUrl = source?.url ?? '';
  if (source?.kind === 'embed') {
    const link = new URL(source.url);
    link.searchParams.set('autoplay', 'false'); link.searchParams.set('autostartmute', 'true');
    manualUrl = link.href;
  }
  return <main>
    <p className="eyebrow">ДИАГНОСТИКА В ТВОЕЙ СЕТИ · БАЗА НЕ МЕНЯЕТСЯ</p>
    <h1>Почему не запускается трейлер?</h1>
    <p>Сравним локальный тестовый MP4, внешний MP4 из каталога и Rutube. Локальный ролик — движущаяся тестовая таблица, а не трейлер фильма.
      Проверяем и автопревью, и обычный плеер. Никаких имитаций или автоматической отправки отчётов.</p>
    <div className="demo-actions">
      <button disabled={!localMP4} onClick={() => { if (localMP4) choose(localMP4); }}>0. Локальный MP4 · тест обложки</button>
      <button onClick={() => choose(TABOO)}>1. Rutube · Табу</button>
      <button onClick={() => choose(DIRECT)}>2. MP4 · 7 психопатов</button>
    </div>
    <p className="note">Локальный MP4 доступен на HTTPS-версии стенда. Он загружается с самого стенда, без внешнего видеохостинга; при наведении должен двигаться без клика.</p>
    <label><input type="checkbox" role="switch" checked={autoplay} onChange={event => setAutoplay(event.target.checked)} /> Автозапуск трейлеров при наведении</label>
    <section aria-label="Условия запуска">
      <h2>Условия запуска</h2>
      <p className="note">На телефоне, при экономии трафика или уменьшении движения наведение намеренно отключено.
        Проверка разрешения autoplay — подсказка, а не доказательство запуска или блокировки конкретного ролика.</p>
      <ul>{conditions && Object.entries(conditions).map(([key, value]) =>
        <li key={key}>{conditionsLabels[key as keyof TrailerBrowserConditions]}: <b>{value === null ? 'неизвестно' : value ? 'да' : 'нет'}</b></li>)}</ul>
    </section>
    <h2>А. Наведение на обложку</h2>
    <div ref={area} className="demo-cards">
      {[130, 210].map(width => <article key={width} style={{ width }}>
        <MaterialCover className="demo-cover" film={{ trailerUrl: url, poster: url === TABOO ? 'https://www.kino-teatr.ru/movie/posters/big/6/4/124146.jpg' : '' }} badges={false}>
          {url !== TABOO && <span className="demo-poster">{url === DIRECT ? '7 психопатов' : url === localMP4 ? 'Локальный тестовый MP4' : 'Тестовый источник'}</span>}
        </MaterialCover>
        <b>{width} px · наведи на 650 мс</b>
      </article>)}
    </div>
    <p role="status">{status}</p>
    <h2>Б. Обычный плеер — запуск кликом</h2>
    <p>Открой плеер и нажми его кнопку воспроизведения. Здесь ошибка провайдера не скрывается постером.</p>
    <div className="demo-actions"><button onClick={() => {
      setManual(value => !value); log('manual', { type: manual ? 'closed' : 'opened' });
    }}>{manual ? 'Закрыть обычный плеер' : 'Открыть обычный плеер'}</button></div>
    <div ref={manualArea} className="demo-manual">
      {manual && source && (needsIsolatedTrailerDocument(source.url)
        ? <DirectTrailerFrame key={url} url={source.url} />
        : source.kind === 'video' ? <video key={url} src={source.url} controls muted playsInline preload="metadata" />
        : <iframe key={url} title="Обычный плеер для диагностики" src={manualUrl}
            allow="autoplay; encrypted-media; fullscreen" allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-presentation"
            referrerPolicy="strict-origin-when-cross-origin" onLoad={() => log('manual', { type: 'iframe:load' })} />)}
    </div>
    <details><summary>Проверить другую ссылку</summary>
      <form onSubmit={event => { event.preventDefault(); choose(draft); }}>
        <label htmlFor="url">MP4/WebM, YouTube, Rutube или VK</label>
        <input id="url" type="url" value={draft} onChange={event => setDraft(event.target.value)} />
        <button>Выбрать</button>
      </form>
    </details>
    <h2>Результат для разбора</h2>
    <p>Если MP4 играет, а Rutube нет — проблема связана с внешним плеером/его доступностью.
      Если Rutube работает только кликом — отдельно исследуем автозапуск.
      Без этих результатов причину не объявляем найденной.</p>
    <div className="demo-actions">
      <button onClick={async () => {
        try { await navigator.clipboard.writeText(report()); setCopyStatus('Отчёт скопирован. Его можно прислать в чат.'); }
        catch { setCopyStatus('Копирование недоступно. Скачай отчёт кнопкой рядом.'); }
      }}>Скопировать отчёт</button>
      <button onClick={() => {
        const href = URL.createObjectURL(new Blob([report()], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = href; link.download = 'trailer-diagnostics.json'; link.click();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
      }}>Скачать отчёт</button>
    </div>
    <p aria-live="polite">{copyStatus}</p>
    <pre aria-label="Журнал диагностики">{entries.length ? entries.map(entry => `${entry.atMs}ms ${entry.scope} ${entry.type}${entry.state ? ` ${entry.state}` : ''}${entry.time === undefined ? '' : ` ${entry.time}s`}${entry.code === undefined ? '' : ` code=${entry.code}`}`).join('\n') : 'Событий пока нет. Начни проверку.'}</pre>
    <p className="note">Отчёт содержит только условия запуска и последние 60 событий.
      Без cookies, данных аккаунта, адреса страницы и полного URL видео. Он не отправляется автоматически.
      Ошибка с кодом, временная недоступность и отсутствие событий не означают одно и то же.</p>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Demo />);
