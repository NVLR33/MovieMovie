'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/** One site-wide, scroll-driven control. No animation loop or React render per pixel. */
export default function CinemaBackTop({ en = false }: { en?: boolean }) {
  const [visible, setVisible] = useState(false);
  const progressCircle = useRef<SVGCircleElement>(null);
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const length = document.documentElement.scrollHeight - window.innerHeight;
      const progress =
        length > 0
          ? Math.min(100, Math.max(0, (window.scrollY / length) * 100))
          : 0;
      // SVG pathLength normalizes these numeric attributes to 0–100. A CSS
      // calc(number) for stroke-dashoffset is not interoperable across browsers.
      progressCircle.current?.setAttribute(
        'stroke-dashoffset',
        String(100 - progress),
      );
      setVisible(window.scrollY > Math.max(280, window.innerHeight * 0.5));
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    // Results, expanded sections and route changes can change the document without a scroll.
    const observer = new ResizeObserver(queue);
    observer.observe(document.body);
    observer.observe(document.documentElement);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, []);
  return (
    <button
      type="button"
      className="cinema-back-top"
      hidden={!visible}
      aria-label={en ? 'Back to top' : 'Наверх'}
      onClick={() => {
        document.getElementById('main-content')?.focus({ preventScroll: true });
        window.scrollTo({
          top: 0,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        });
      }}
    >
      <svg className="back-top-reel" viewBox="0 0 60 60" aria-hidden="true">
        <circle className="back-top-track" cx="30" cy="30" r="27" />
        <circle
          ref={progressCircle}
          className="back-top-progress"
          strokeDasharray="100 100"
          strokeDashoffset="100"
          cx="30"
          cy="30"
          r="27"
          pathLength="100"
        />
        {[0, 60, 120, 180, 240, 300].map((angle) => (
          <rect
            key={angle}
            x="28"
            y="8"
            width="4"
            height="5"
            rx="1"
            transform={`rotate(${angle} 30 30)`}
          />
        ))}
      </svg>
      <ArrowUp className="back-top-arrow" size={20} aria-hidden="true" />
      <span className="back-top-caption">{en ? 'REWIND' : 'К НАЧАЛУ'}</span>
      <span className="back-top-tooltip" aria-hidden="true">
        {en ? 'Back to the first frame' : 'К первому кадру'}
      </span>
    </button>
  );
}
