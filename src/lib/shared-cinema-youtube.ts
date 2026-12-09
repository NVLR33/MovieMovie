/** Official YouTube iframe API. Loaded only after this viewer explicitly connects. */
export type CinemaPlayer = {
  playVideo(): void; pauseVideo(): void; seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number; getDuration(): number; getPlayerState(): number; destroy(): void;
};
type Options = {
  videoId: string; host: string; width: string; height: string;
  playerVars: Record<string, string | number>;
  events: { onReady(): void; onError(event: { data: number }): void; onAutoplayBlocked(): void };
};
type YouTubeAPI = { Player: new (element: HTMLElement, options: Options) => CinemaPlayer };
type YouTubeWindow = Window & { YT?: YouTubeAPI; onYouTubeIframeAPIReady?: () => void };
let loading: Promise<YouTubeAPI> | undefined;
export function loadCinemaYouTube(): Promise<YouTubeAPI> {
  const win = window as YouTubeWindow;
  if (win.YT?.Player) return Promise.resolve(win.YT);
  if (loading) return loading;
  loading = new Promise<YouTubeAPI>((resolve, reject) => {
    const previous = win.onYouTubeIframeAPIReady;
    const script = document.createElement('script');
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true; clearTimeout(timeout);
      if (win.onYouTubeIframeAPIReady === ready) win.onYouTubeIframeAPIReady = previous;
      if (error) { script.remove(); reject(error); } else resolve(win.YT!);
    };
    const ready = () => { try { previous?.(); } finally { if (win.YT?.Player) finish(); } };
    const timeout = setTimeout(() => finish(new Error('YouTube не ответил. Проверь доступ к сервису и подключись повторно.')), 15000);
    win.onYouTubeIframeAPIReady = ready;
    script.src = 'https://www.youtube.com/iframe_api'; script.async = true;
    script.onerror = () => finish(new Error('Не удалось загрузить API YouTube. Синхронизация недоступна.'));
    document.head.append(script);
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}
