'use client';
import { useSyncExternalStore } from 'react';
import { browserStorage } from './browser-preferences';
export const TRAILER_AUTOPLAY_KEY = 'mg_trailer_autoplay';
export const TRAILER_AUTOPLAY_EVENT = 'moviemovie:trailer-autoplay';
let memory: boolean | undefined;
export function invalidateTrailerAutoplayCache() { memory = undefined; }
export const trailerAutoplayEnabled = () => memory ?? browserStorage.getItem(TRAILER_AUTOPLAY_KEY) !== 'false';
function subscribe(callback: () => void) {
  const stored = (event: StorageEvent) => {
    if (event.key === TRAILER_AUTOPLAY_KEY || event.key === null) { memory = undefined; callback(); }
  };
  window.addEventListener(TRAILER_AUTOPLAY_EVENT, callback);
  window.addEventListener('storage', stored);
  return () => { window.removeEventListener(TRAILER_AUTOPLAY_EVENT, callback); window.removeEventListener('storage', stored); };
}
export function setTrailerAutoplay(value: boolean) {
  memory = value; browserStorage.setItem(TRAILER_AUTOPLAY_KEY, String(value));
  window.dispatchEvent(new Event(TRAILER_AUTOPLAY_EVENT));
}
export function useTrailerAutoplayPreference() {
  return [useSyncExternalStore(subscribe, trailerAutoplayEnabled, () => true), setTrailerAutoplay] as const;
}
