import type { TrailerSource } from './trailers';

export const TRAILER_PREVIEW_START_TIMEOUT = 6000;

/** A loaded iframe is not proof of playback. Keep the poster until the media
 * reports playing, and tear down blocked/stalled previews after a bounded wait. */
export function connectTrailerPreview(
  media: HTMLVideoElement | HTMLIFrameElement,
  source: Pick<TrailerSource, 'kind' | 'url'>,
  visible: (value: boolean) => void,
  stop: () => void,
  events: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
): () => void {
  let disposed = false;
  let playing = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const clear = () => {
    clearTimeout(timeout);
    timeout = undefined;
  };
  const fail = () => {
    if (disposed) return;
    disposed = true;
    clear();
    visible(false);
    stop();
  };
  const wait = () => {
    if (disposed) return;
    playing = false;
    visible(false);
    // Repeated buffering messages must not extend the deadline indefinitely.
    if (timeout === undefined)
      timeout = setTimeout(fail, TRAILER_PREVIEW_START_TIMEOUT);
  };
  const play = () => {
    if (disposed) return;
    clear();
    playing = true;
    visible(true);
  };
  wait();

  if (source.kind === 'video') {
    const video = media as HTMLVideoElement;
    const listeners = {
      playing: play,
      waiting: wait,
      stalled: wait,
      pause: fail,
      ended: fail,
      error: fail,
    };
    for (const [name, listener] of Object.entries(listeners))
      video.addEventListener(name, listener);
    video.muted = true;
    void video.play().catch(fail);
    return () => {
      disposed = true;
      clear();
      for (const [name, listener] of Object.entries(listeners))
        video.removeEventListener(name, listener);
      video.pause();
    };
  }

  const frame = media as HTMLIFrameElement;
  const origin = new URL(source.url).origin;
  if (origin !== 'https://rutube.ru') {
    fail();
    return clear;
  }
  const command = (type: string) => {
    frame.contentWindow?.postMessage(JSON.stringify({ type, data: {} }), origin);
  };
  const start = () => {
    if (disposed) return;
    // Autoplay URL flags alone are not reliable. Never request play before mute.
    command('player:mute');
    command('player:play');
  };
  const message = (event: MessageEvent) => {
    if (disposed || event.origin !== origin || !frame.contentWindow ||
        event.source !== frame.contentWindow) return;
    let payload: unknown = event.data;
    if (typeof payload === 'string') {
      if (payload.length > 8192) return;
      try { payload = JSON.parse(payload); } catch { return; }
    }
    if (!payload || typeof payload !== 'object') return;
    const { type, data } = payload as { type?: unknown; data?: { state?: unknown } };
    if (type === 'player:ready') start();
    if (type === 'player:error' || type === 'player:playComplete') fail();
    if (type !== 'player:changeState') return;
    const state = data?.state;
    if (state === 'playing') play();
    else if (state === 'buffering') wait();
    else if (['pause', 'paused', 'stopped', 'completed', 'error', 'lockScreenOn'].includes(String(state))) {
      if (playing || (state !== 'pause' && state !== 'paused')) fail();
      else wait();
    }
  };
  events.addEventListener('message', message as EventListener);
  frame.addEventListener('load', start);
  frame.addEventListener('error', fail);
  return () => {
    disposed = true;
    clear();
    events.removeEventListener('message', message as EventListener);
    frame.removeEventListener('load', start);
    frame.removeEventListener('error', fail);
    command('player:pause');
  };
}
