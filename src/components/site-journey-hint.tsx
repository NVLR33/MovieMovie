'use client';
import Link from 'next/link';
import { Compass, X } from 'lucide-react';
import { journeyHint } from '@/lib/welcome-journey';
import { updateJourney, useJourneyPreferences } from './journey-preferences';

/** Opt-in, in document flow. Never an overlay, focus trap, timer or action interceptor. */
export default function SiteJourneyHint({ page }: { page: string }) {
  const state = useJourneyPreferences();
  const hint = journeyHint(page);
  if (!hint || !state.hints || state.dismissed.includes(page)) return null;
  return (
    <aside className="site-journey-hint" aria-label="Подсказка путеводителя">
      <Compass size={19} aria-hidden="true" />
      <div>
        <strong>{hint.title}</strong>
        <p>{hint.text}</p>
        <Link href={hint.href}>{hint.label} →</Link>
        <button
          type="button"
          onClick={() =>
            updateJourney((current) => ({ ...current, hints: false }))
          }
        >
          Выключить подсказки
        </button>
      </div>
      <button
        type="button"
        className="journey-hint-close"
        aria-label="Скрыть эту подсказку"
        onClick={() =>
          updateJourney((current) => ({
            ...current,
            dismissed: [...current.dismissed, page],
          }))
        }
      >
        <X size={16} />
      </button>
    </aside>
  );
}
