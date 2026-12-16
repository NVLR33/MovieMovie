'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { Film } from '@/lib/data';
import MaterialCover from '../movie/material-cover';
import { ROULETTE_WINNER_INDEX } from '@/lib/roulette';

export type ReelDraw = {
  items: Film[];
  winner: Film;
  phase: 'spinning' | 'done';
  serial: number;
};
export const POSTER_SPIN_MS = 5400;
const SLOTS = Array.from({ length: 13 }, (_, index) => index - 6);
const mod = (n: number, length: number) => ((n % length) + length) % length;

/** A bounded viewport traverses the entire pool, without mounting a catalogue of images. */
export default function PosterReel({
  pool,
  draw,
  en,
}: {
  pool: Film[];
  draw: ReelDraw | null;
  en: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  const activeSerial = useRef<number | null>(null);
  const spinStarted = useRef<number | null>(null);
  const repaint = useRef<(() => void) | null>(null);
  const [base, setBase] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const items = draw?.items.length ? draw.items : pool;
  // Recycled edge cards must be positioned in the same commit, before the browser paints.
  useLayoutEffect(() => { repaint.current?.(); }, [base, items]);
  useEffect(() => {
    const node = root.current;
    if (!node || !items.length) return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false,
      hidden = document.hidden,
      frame = 0,
      last = 0,
      currentBase = Math.floor(position.current);
    let step = 180;
    if (draw && activeSerial.current !== draw.serial) {
      activeSerial.current = draw.serial;
      spinStarted.current = null;
      position.current = 0;
    }
    if (draw?.phase === 'done') position.current = ROULETTE_WINNER_INDEX;
    const paint = () => {
      const nextBase = Math.floor(position.current);
      if (nextBase !== currentBase) {
        currentBase = nextBase;
        setBase(nextBase);
      }
      node.querySelectorAll<HTMLElement>('[data-reel-slot]').forEach((card) => {
        // Absolute track positions stay continuous even while React commits a new window.
        const distance = Number(card.dataset.reelIndex) - position.current;
        const away = Math.abs(distance);
        card.style.transform = `translate3d(${distance * step}px,${distance * distance * 6}px,${-away * 35}px) rotate(${distance * 5}deg) scale(${1 - Math.min(0.3, away * 0.045)})`;
        card.style.opacity = String(Math.max(0.12, 1 - away * 0.17));
      });
    };
    repaint.current = paint;
    const measure = () => {
      step = Math.max(108, Math.min(205, node.clientWidth / 5.3));
      node.style.setProperty('--reel-card', `${step * 0.84}px`);
      node.style.setProperty(
        '--reel-height',
        `${Math.max(240, step * 0.84 * 1.5 + 90)}px`,
      );
      paint();
    };
    const tick = (time: number) => {
      if (spinStarted.current === null) spinStarted.current = time;
      const delta = last ? Math.min(time - last, 64) : 0;
      last = time;
      if (draw?.phase === 'spinning') {
        const t = media.matches
          ? 1
          : Math.min(1, (time - spinStarted.current) / POSTER_SPIN_MS);
        position.current = ROULETTE_WINNER_INDEX * (t * t * (3 - 2 * t));
      } else if (
        !draw &&
        visible &&
        !hidden &&
        !paused &&
        !media.matches &&
        pool.length > 1
      ) {
        position.current += delta / 4500;
      }
      paint();
      if (
        ((!draw && pool.length > 1) || draw?.phase === 'spinning') &&
        !hidden &&
        visible &&
        !media.matches &&
        (!paused || !!draw)
      )
        frame = requestAnimationFrame(tick);
    };
    const resume = () => {
      cancelAnimationFrame(frame);
      last = 0;
      frame = requestAnimationFrame(tick);
    };
    const changed = () => {
      setReduced(media.matches);
      resume();
    };
    const visibility = () => {
      hidden = document.hidden;
      resume();
    };
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      resume();
    });
    const resize = new ResizeObserver(measure);
    setBase(Math.floor(position.current));
    setReduced(media.matches);
    measure();
    observer.observe(node);
    resize.observe(node);
    media.addEventListener('change', changed);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelAnimationFrame(frame);
      repaint.current = null;
      observer.disconnect();
      resize.disconnect();
      media.removeEventListener('change', changed);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [draw, items, paused, pool.length]);
  return (
    <div className="poster-reel-shell" data-phase={draw?.phase ?? 'idle'}>
      <div className="poster-reel" ref={root} aria-hidden="true">
        <div className="poster-reel-glow" />
        {items.length > 0 &&
          (pool.length === 1 ? [0] : SLOTS).map((slot) => {
            const index = base + slot;
            const film = items[mod(index, items.length)];
            return (
              <div
                className="poster-reel-card"
                data-reel-slot={slot}
                data-reel-index={index}
                data-film-id={film.id}
                key={index}
              >
                <MaterialCover film={film} preview={false} badges={false} />
                <span className="poster-reel-title">{film.title}</span>
              </div>
            );
          })}
        <div className="poster-reel-target">
          <i />
          <span>{en ? 'YOUR NEXT STORY' : 'ТВОЯ СЛЕДУЮЩАЯ ИСТОРИЯ'}</span>
        </div>
      </div>
      {!draw && pool.length > 1 && !reduced && (
        <button
          type="button"
          className="poster-reel-pause"
          aria-pressed={paused}
          title={
            paused
              ? en
                ? 'Resume the ribbon'
                : 'Продолжить движение'
              : en
                ? 'Pause the ribbon'
                : 'Приостановить движение'
          }
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? <Play size={13} /> : <Pause size={13} />}
          <span>
            {paused
              ? en
                ? 'Resume the ribbon'
                : 'Продолжить движение'
              : en
                ? 'Pause the ribbon'
                : 'Приостановить движение'}
          </span>
        </button>
      )}
    </div>
  );
}
