'use client';

import { useSyncExternalStore } from 'react';
import { browserStorage } from '@/lib/browser-preferences';
import {
  CURSOR_PREFERENCE_EVENT,
  CURSOR_STORAGE_KEY,
  isCursorChoice,
  parseCursorPreference,
  type CursorChoice,
} from '@/lib/cursor-collection';
let memory: CursorChoice | undefined;
function snapshot(): CursorChoice {
  return (
    memory ?? parseCursorPreference(browserStorage.getItem(CURSOR_STORAGE_KEY))
  );
}
function subscribe(callback: () => void) {
  const stored = (event: StorageEvent) => {
    if (event.key === CURSOR_STORAGE_KEY || event.key === null) {
      memory = undefined;
      callback();
    }
  };
  window.addEventListener(CURSOR_PREFERENCE_EVENT, callback);
  window.addEventListener('storage', stored);
  return () => {
    window.removeEventListener(CURSOR_PREFERENCE_EVENT, callback);
    window.removeEventListener('storage', stored);
  };
}
export function setCursorPreference(value: CursorChoice) {
  if (typeof window === 'undefined') return;
  memory = isCursorChoice(value) ? value : 'system';
  browserStorage.setItem(CURSOR_STORAGE_KEY, memory);
  window.dispatchEvent(new Event(CURSOR_PREFERENCE_EVENT));
}
export function useCursorPreference() {
  return [
    useSyncExternalStore(subscribe, snapshot, () => 'system' as const),
    setCursorPreference,
  ] as const;
}
