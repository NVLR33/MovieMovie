import type { VkPreviewAPI } from '../../../src/lib/trailer-vk-api';
export function vkPreviewFixture() {
  const calls: string[] = [], listeners = new Map<string, (data?: {time?:number}) => void>();
  const api: VkPreviewAPI = { VideoPlayer: () => ({
    on: (name, callback) => { listeners.set(name, callback); }, off: name => { listeners.delete(name); },
    mute: () => { calls.push('mute'); }, play: () => { calls.push('play'); }, pause: () => { calls.push('pause'); },
    destroy: () => { calls.push('destroy'); }, getState: () => 'uninited',
  }) };
  return { api, calls, listeners, emit: (name: string) => listeners.get(name)?.() };
}
