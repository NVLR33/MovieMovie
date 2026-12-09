/** Lazy official VK player API; never loaded just because a card exists. */
export type VkPreviewPlayer = {
  mute(): void; play(): void; pause(): void; destroy(): void; getState(): string;
  on(name: string, callback: (data?: { time?: number }) => void): void;
  off(name: string, callback: (data?: { time?: number }) => void): void;
};
export type VkPreviewAPI = { VideoPlayer(frame: HTMLIFrameElement): VkPreviewPlayer };
let pending: Promise<VkPreviewAPI> | undefined;
export function loadVkPreviewAPI(): Promise<VkPreviewAPI> {
  const api = () => (window as Window & { VK?: VkPreviewAPI }).VK;
  if (api()?.VideoPlayer) return Promise.resolve(api()!);
  if (pending) return pending;
  pending = new Promise<VkPreviewAPI>((resolve, reject) => {
    const script = document.createElement('script');
    const finish = (error?: Error) => {
      clearTimeout(timeout); script.onload = null; script.onerror = null;
      if (error) { script.remove(); reject(error); } else resolve(api()!);
    };
    const timeout = setTimeout(() => finish(new Error('VK player API timeout')), 10000);
    script.src = 'https://vk.com/js/api/videoplayer.js'; script.async = true;
    script.onload = () => finish(api()?.VideoPlayer ? undefined : new Error('VK player API unavailable'));
    script.onerror = () => finish(new Error('VK player API unavailable'));
    document.head.append(script);
  }).catch(error => { pending = undefined; throw error; });
  return pending;
}
