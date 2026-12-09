'use client';
import {
  seriesPosterLabel,
  type SeriesPosterFilm,
} from '@/lib/series-poster';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
} from 'react';
import { createPortal } from 'react-dom';
import { Play, X, ExternalLink } from 'lucide-react';
import DirectTrailerFrame from './direct-trailer-frame';
import { needsIsolatedTrailerDocument } from '@/lib/direct-trailer-document';
import { trailerSource, trailerPreviewUrl, type TrailerSource } from '@/lib/trailers';
import { invalidateTrailerAutoplayCache, trailerAutoplayEnabled, TRAILER_AUTOPLAY_EVENT, TRAILER_AUTOPLAY_KEY } from '@/lib/trailer-autoplay-preference';
import { connectTrailerPreview } from '@/lib/trailer-preview-playback';

function mayPreview() {
  return (
    trailerAutoplayEnabled() &&
    document.visibilityState === 'visible' &&
    matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !(navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection?.saveData
  );
}
/** Dwell-only, muted, bounded preview. No video/provider requests before deliberate desktop hover. */
export function TrailerSurface({
  trailerUrl,
  film,
  className = '',
  children,
  onPointerEnter,
  onPointerLeave,
  ...props
}: ComponentPropsWithoutRef<'span'> & {
  trailerUrl?: string | null;
  film?: SeriesPosterFilm;
}) {
  const serial = seriesPosterLabel(film);
  const source = trailerSource(trailerUrl),
    [activeUrl, setActiveUrl] = useState<string | null>(null),
    surface = useRef<HTMLSpanElement>(null),
    cardTarget = useRef<HTMLElement | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    session = useRef<object>({});
  const active = !!source && activeUrl === source.url;
  const stopPreview = useCallback(() => setActiveUrl(null), []);
  const leave = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setActiveUrl(null);
  }, []);
  const sourceUrl = source?.url, hoverable = source?.hover;
  const enter = useCallback((pointerType: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pointerType !== 'mouse' || !hoverable || !sourceUrl || !mayPreview()) return;
    timer.current = setTimeout(() => {
      if (!mayPreview()) return;
      window.dispatchEvent(new CustomEvent('mg-trailer-preview', { detail: session.current }));
      setActiveUrl(sourceUrl);
    }, 650);
  }, [hoverable, sourceUrl]);
  useEffect(() => {
    // In catalog list/journal layouts most of the card is text. The entire
    // film card is the hover target; standalone covers keep their own target.
    const card = surface.current?.closest<HTMLElement>('.film-card') ?? null;
    cardTarget.current = card;
    if (!card) return;
    const over = (event: PointerEvent) => enter(event.pointerType);
    card.addEventListener('pointerenter', over);
    card.addEventListener('pointerleave', leave);
    return () => {
      card.removeEventListener('pointerenter', over);
      card.removeEventListener('pointerleave', leave);
      cardTarget.current = null;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [enter, leave]);
  useEffect(() => {
    if (!source?.hover) return;
    const stop = () => {
      if (timer.current) clearTimeout(timer.current);
      setActiveUrl(null);
    };
    const stored = (event: StorageEvent) => { if (event.key === TRAILER_AUTOPLAY_KEY || event.key === null) { invalidateTrailerAutoplayCache(); stop(); } };
    const other = (event: Event) => {
      if ((event as CustomEvent).detail !== session.current) stop();
    };
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    document.addEventListener('visibilitychange', stop);
    window.addEventListener('blur', stop);
    window.addEventListener(TRAILER_AUTOPLAY_EVENT, stop);
    window.addEventListener('storage', stored);
    window.addEventListener('mg-trailer-preview', other);
    media.addEventListener('change', stop);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', stop);
      window.removeEventListener('blur', stop);
      window.removeEventListener(TRAILER_AUTOPLAY_EVENT, stop);
      window.removeEventListener('storage', stored);
      window.removeEventListener('mg-trailer-preview', other);
      media.removeEventListener('change', stop);
    };
  }, [source?.hover, source?.url]);
  useEffect(() => {
    if (!active) return;
    const stop = () => setActiveUrl(null);
    document.addEventListener('scroll', stop, true);
    const timeout = setTimeout(stop, 20000);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('scroll', stop, true);
    };
  }, [active]);
  return (
    <span
      {...props}
      ref={surface}
      className={className}
      data-series={serial ? 'true' : undefined}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        if (!cardTarget.current) enter(event.pointerType);
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
        if (!cardTarget.current) leave();
      }}
    >
      {children}
      {source && (
        <span
          className="trailer-indicator"
          aria-hidden="true"
          title="Есть трейлер"
        >
          <Play size={18} />
        </span>
      )}
      {active && source?.hover && (
        <HoverTrailerPreview key={source.url} source={source} stop={stopPreview} />
      )}
    </span>
  );
}
/** Pending media stays transparent: a spinner or a provider play button must
 * never replace the poster. onLoad is only a handshake, not a ready signal. */
function HoverTrailerPreview({ source, stop }: { source: TrailerSource; stop: () => void }) {
  const { kind, url } = source;
  const video = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const media = kind === 'video' ? video.current : frame.current;
    if (!media) return;
    return connectTrailerPreview(media, { kind, url }, setPlaying, stop);
  }, [kind, url, stop]);
  return (
    <span className="trailer-preview" data-playing={playing} aria-hidden="true">
      {needsIsolatedTrailerDocument(source.url) ? (
        <DirectTrailerFrame key={source.url} url={source.url} preview visible={setPlaying} stop={stop} />
      ) : source.kind === 'video' ? (
        <video ref={video} src={source.url} autoPlay muted playsInline preload="none" />
      ) : (
        <iframe
          ref={frame}
          title="Трейлер без звука"
          src={trailerPreviewUrl(source, location.origin)}
          tabIndex={-1}
          allow="autoplay; encrypted-media"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
      {playing && <small>Трейлер · без звука</small>}
    </span>
  );
}

export function TrailerDialog({
  url,
  title,
  close,
}: {
  url: string;
  title: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    source = trailerSource(url);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  if (!source) return null;
  return createPortal(
    <dialog
      className="trailer-dialog"
      ref={ref}
      aria-label={`Трейлер: ${title}`}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const b = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < b.left ||
            event.clientX > b.right ||
            event.clientY < b.top ||
            event.clientY > b.bottom
          )
            close();
        }
      }}
    >
      <header>
        <h2>Трейлер · {title}</h2>
        <button
          type="button"
          autoFocus
          aria-label="Закрыть трейлер"
          onClick={close}
        >
          <X size={20} />
        </button>
      </header>
      {needsIsolatedTrailerDocument(source.url) ? (
        <DirectTrailerFrame key={source.url} url={source.url} />
      ) : source.kind === 'video' ? (
        <video src={source.url} controls playsInline preload="metadata" />
      ) : (
        <iframe
          title={`Трейлер: ${title}`}
          src={source.url}
          allow="fullscreen; picture-in-picture"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-presentation"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
      <p>
        Если плеер недоступен,{' '}
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          открой источник <ExternalLink size={13} />
        </a>
        . Автоматический звук отключён.
      </p>
    </dialog>,
    document.body,
  );
}
