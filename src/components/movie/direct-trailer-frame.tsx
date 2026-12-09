'use client';
import { useEffect, useRef, useState } from 'react';
import { directTrailerDocument } from '@/lib/direct-trailer-document';
import { connectTrailerPreview } from '@/lib/trailer-preview-playback';

/** An isolated media document gives this video's requests a no-referrer policy
 * without changing the page policy (which would break other iframe providers).
 * No downloads/proxying on our server, no blob fetch/CORS requirement. */
export default function DirectTrailerFrame({ url, preview = false, visible, stop }: {
  url: string;
  preview?: boolean;
  visible?: (playing: boolean) => void;
  stop?: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    let release: (() => void) | undefined;
    const connect = () => {
      const video = element.contentDocument?.querySelector('video');
      if (!video) return;
      release?.();
      if (preview && visible && stop) {
        release = connectTrailerPreview(video, { kind: 'video', url }, visible, stop);
      } else {
        const error = () => setFailed(true);
        video.addEventListener('error', error);
        if (video.error) error();
        release = () => { video.removeEventListener('error', error); video.pause(); };
      }
    };
    element.addEventListener('load', connect);
    connect(); // The document may already be loaded when the effect subscribes.
    return () => { element.removeEventListener('load', connect); release?.(); };
  }, [url, preview, visible, stop]);
  return <>
    <iframe ref={frame} className="trailer-direct-frame" title={preview ? 'Трейлер без звука' : 'MP4-трейлер'}
      srcDoc={directTrailerDocument(url, preview)} sandbox="allow-same-origin" allow="autoplay; fullscreen; picture-in-picture"
      referrerPolicy="no-referrer" tabIndex={preview ? -1 : undefined} allowFullScreen={!preview} />
    {!preview && failed && <p role="alert">Не удалось загрузить MP4 с источника. Можно открыть источник по ссылке ниже.</p>}
  </>;
}
