import { loadVkPreviewAPI, type VkPreviewAPI, type VkPreviewPlayer } from './trailer-vk-api';
import type { TrailerSource } from './trailers';

let youtubePreviewId = 0;
export const TRAILER_PREVIEW_START_TIMEOUT = 12000;
export const TRAILER_PREVIEW_STALL_TIMEOUT = 6000;

/** A loaded iframe is not proof of playback. Keep the poster until the media
 * reports playing, and tear down blocked/stalled previews after a bounded wait. */
export function connectTrailerPreview(
  media: HTMLVideoElement | HTMLIFrameElement,
  source: Pick<TrailerSource, 'kind' | 'url'>,
  visible: (value: boolean) => void,
  stop: () => void,
  events: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
  loadVk: () => Promise<VkPreviewAPI> = loadVkPreviewAPI,
): () => void {
  let disposed = false;
  let hasPlayed = false;
  let lastTime: number | undefined;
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
    visible(false);
    // Repeated buffering messages must not extend the deadline indefinitely.
    if (timeout === undefined)
      timeout = setTimeout(fail, hasPlayed ? TRAILER_PREVIEW_STALL_TIMEOUT : TRAILER_PREVIEW_START_TIMEOUT);
  };
  const play = () => {
    if (disposed) return;
    clear();
    hasPlayed = true;
    visible(true);
  };
  wait();

  if (source.kind === 'video') {
    const video = media as HTMLVideoElement;
    // A cached/autoplaying video can begin before React's effect subscribes to
    // `playing`. Advancing native media time is independent playback evidence.
    const progress = () => {
      if (disposed || video.paused || video.ended || !Number.isFinite(video.currentTime)) return;
      if (lastTime !== undefined && video.currentTime > lastTime) play();
      lastTime = video.currentTime;
    };
    const listeners = {
      playing: play,
      timeupdate: progress,
      waiting: wait,
      // stalled describes a network fetch, not necessarily playback: a video
      // with buffered data can continue advancing without a new playing event.
      stalled: () => { if (!hasPlayed || video.paused || video.readyState < 3) wait(); },
      // Some browsers report an initial pause while selecting/loading a source.
      // Keep the bounded startup attempt alive, just as the original native player did.
      pause: () => { if (hasPlayed) fail(); },
      ended: fail,
      error: fail,
    };
    for (const [name, listener] of Object.entries(listeners))
      video.addEventListener(name, listener);
    video.defaultMuted = true;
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
  if (origin === 'https://vk.com') {
    let player: VkPreviewPlayer | undefined;
    const start = () => { if (!disposed && player) { try { player.mute(); player.play(); } catch { fail(); } } };
    const progress = (data?: { time?: number }) => {
      if (disposed || typeof data?.time !== 'number' || !Number.isFinite(data.time) || data.time < 0) return;
      if (lastTime !== undefined && data.time > lastTime) play();
      lastTime = data.time;
    };
    const paused = () => { if (hasPlayed) fail(); else wait(); };
    const listeners = { inited: start, started: play, resumed: play, timeupdate: progress, paused, ended: fail, error: fail };
    const release = () => {
      if (!player) return;
      try { for (const [name, callback] of Object.entries(listeners)) player.off(name, callback); player.pause(); player.destroy(); } catch { /* Provider cleanup cannot break unmount. */ }
      player = undefined;
    };
    void loadVk().then(api => {
      if (disposed) return;
      try {
        player = api.VideoPlayer(frame);
        for (const [name, callback] of Object.entries(listeners)) player.on(name, callback);
        if (player.getState() !== 'uninited') start();
      } catch { release(); fail(); }
    }).catch(fail);
    return () => { disposed = true; clear(); release(); };
  }
  if (origin === 'https://www.youtube-nocookie.com') {
    if (!frame.id) frame.id = `mg-cover-youtube-${++youtubePreviewId}`;
    const command = (func: string, args: unknown[] = []) => frame.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), origin);
    let ready = false;
    const start = () => {
      if (disposed) return;
      frame.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: frame.id }), origin);
      command('addEventListener', ['onStateChange']); command('addEventListener', ['onError']);
      command('mute'); command('playVideo');
    };
    const state = (value: unknown) => {
      if (value === 1) play();
      else if (value === 3) wait();
      else if (value === 0 || value === 2) { if (hasPlayed) fail(); else wait(); }
    };
    const message = (event: MessageEvent) => {
      if (disposed || event.origin !== origin || event.source !== frame.contentWindow || !frame.contentWindow) return;
      let payload: unknown = event.data;
      if (typeof payload === 'string') { if (payload.length > 8192) return; try { payload = JSON.parse(payload); } catch { return; } }
      if (!payload || typeof payload !== 'object') return;
      const data = payload as { event?: string; info?: unknown };
      if (data.event === 'onReady') { ready = true; start(); }
      if (data.event === 'onError') fail();
      if (data.event === 'onStateChange') state(data.info);
      if (data.event === 'infoDelivery' && data.info && typeof data.info === 'object') {
        const info = data.info as { playerState?: unknown; currentTime?: unknown };
        if (info.playerState !== undefined) state(info.playerState);
        if (!disposed && typeof info.currentTime === 'number' && Number.isFinite(info.currentTime) && info.currentTime >= 0) {
          if (lastTime !== undefined && info.currentTime > lastTime && info.playerState !== 2 && info.playerState !== 0) play();
          lastTime = info.currentTime;
        }
      }
    };
    events.addEventListener('message', message as EventListener); frame.addEventListener('load', start); frame.addEventListener('error', fail);
    start();
    const handshake = setInterval(() => { if (!disposed && !ready && !hasPlayed) start(); }, 500);
    return () => {
      disposed = true; clear(); clearInterval(handshake);
      events.removeEventListener('message', message as EventListener); frame.removeEventListener('load', start); frame.removeEventListener('error', fail);
      command('pauseVideo');
    };
  }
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
    const { type, data } = payload as { type?: unknown; data?: { state?: unknown; time?: unknown } };
    if (type === 'player:ready' || type === 'player:init') start();
    // Some player versions omit changeState on native autoplay. Advancing
    // currentTime is also playback evidence; ready/load/a fixed timestamp isn't.
    if (type === 'player:currentTime' && typeof data?.time === 'number' &&
        Number.isFinite(data.time) && data.time >= 0) {
      if (lastTime !== undefined && data.time > lastTime) play();
      lastTime = data.time;
    }
    if (type === 'player:error' || type === 'player:playComplete') fail();
    if (type !== 'player:changeState') return;
    const state = data?.state;
    if (state === 'playing') play();
    else if (state === 'buffering') wait();
    else if (['pause', 'paused', 'stopped', 'completed', 'error', 'lockScreenOn'].includes(String(state))) {
      // Initial stopped/paused reports can arrive before native autoplay.
      if (hasPlayed || !['pause', 'paused', 'stopped'].includes(String(state))) fail();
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
