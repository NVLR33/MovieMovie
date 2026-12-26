'use client';

import { useEffect } from 'react';
import { useCursorPreference } from '@/hooks/use-cursor-preference';

/** Native CSS cursors: no mousemove handlers, overlays, animation loop or hidden OS pointer. */
export default function CinemaCursor() {
  const [choice] = useCursorPreference();
  useEffect(() => {
    const root = document.documentElement;
    if (choice === 'system') delete root.dataset.cinemaCursor;
    else root.dataset.cinemaCursor = choice;
    return () => {
      delete root.dataset.cinemaCursor;
    };
  }, [choice]);
  return null;
}
