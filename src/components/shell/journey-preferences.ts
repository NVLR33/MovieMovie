'use client';
import { useSyncExternalStore } from 'react';
import { browserStorage } from '@/lib/browser-preferences';
import {
  EMPTY_JOURNEY,
  JOURNEY_KEY,
  parseJourney,
  type JourneyState,
} from '@/lib/welcome-journey';
const event = 'moviemovie:journey-preferences';
let fallback: string | null = null;
let lastRaw: string | null | undefined;
let lastState = EMPTY_JOURNEY;
function snapshot() {
  const raw = fallback ?? browserStorage.getItem(JOURNEY_KEY);
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastState = parseJourney(raw);
  }
  return lastState;
}
function subscribe(callback: () => void) {
  const storage = (e: StorageEvent) => {
    if (e.key === JOURNEY_KEY || e.key === null) {
      fallback = null;
      callback();
    }
  };
  window.addEventListener(event, callback);
  window.addEventListener('storage', storage);
  return () => {
    window.removeEventListener(event, callback);
    window.removeEventListener('storage', storage);
  };
}
export function updateJourney(change: (state: JourneyState) => JourneyState) {
  const next = parseJourney(JSON.stringify(change(snapshot())));
  fallback = JSON.stringify(next);
  browserStorage.setItem(JOURNEY_KEY, fallback);
  window.dispatchEvent(new Event(event));
}
export function useJourneyPreferences() {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY_JOURNEY);
}
