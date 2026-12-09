"use client";
import { cinemaYearSlides } from "./cinema-year-slides";
import {
  CINEMA_YEAR_CHAPTERS,
  cinemaYearStep,
  cinemaYears,
} from "@/lib/cinema-year";
import { trapDialogFocus } from "@/lib/dialog-focus";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type TouchEvent,
} from "react";

import {
  Clapperboard,
  Film,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Share2,
  X,
} from "lucide-react";

/* ============================================
   TYPES
============================================ */

type WrappedMovie = {
  id: number;
  title: string;
  poster: string | null;
};

type WrappedGenre = {
  name: string;
  count: number;
};

export type WrappedData = {
  year: number;
  username: string;

  watches: number;
  uniqueMovies: number;

  minutes: number;
  hours: number;
  days: number;

  topGenres: WrappedGenre[];

  months: number[];

  bestMonth: {
    name: string;
    count: number;
  } | null;

  averageRating: number | null;
  ratingsCount: number;

  bestMovie: {
    id: number;
    title: string;
    poster: string | null;
    rating: number;
  } | null;

  challengesCompleted: number;
  challengeXP: number;

  posters: WrappedMovie[];

  hasData: boolean;
};

type Props = {
  onClose: () => void;
  onShare?: (data: WrappedData, slide: number) => void;
  initialYear?: number;
  initialSlide?: number;
  onYearChange?: (year: number) => void;
};

const TOTAL_SLIDES = 9;

export default function WrappedExperience({
  onClose,
  onShare,
  initialYear,
  initialSlide = 0,
  onYearChange,
}: Props) {
  const [data, setData] = useState<WrappedData | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [step, setStep] = useState(cinemaYearStep(initialSlide));
  const [revision, setRevision] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [year, setYear] = useState(initialYear ?? new Date().getUTCFullYear());

  const [availableYears] = useState(() => {
    const current = new Date().getUTCFullYear();
    return cinemaYears(current);
  });

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const changeYear = (value: number) => {
    setYear(value);
    onYearChange?.(value);
  };

  /* ============================================
     DATA LOADING
  ============================================ */

  useEffect(() => {
    const controller = new AbortController();

    async function loadWrapped() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(`/api/wrapped?year=${year}`, {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          if (response.status === 401) {
            throw new Error("Войди в аккаунт, чтобы увидеть свой киногод.");
          }

          throw new Error("Не удалось загрузить итоги. Попробуй ещё раз.");
        }

        const result: WrappedData = await response.json();

        if (!controller.signal.aborted) {
          setData(result);
          setStep(cinemaYearStep(initialSlide));
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : "Произошла ошибка загрузки.",
          );
          setData(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadWrapped();

    return () => {
      controller.abort();
    };
  }, [year, revision, initialSlide]);

  /* ============================================
     YEARS
  ============================================ */

  /* ============================================
     NAVIGATION
  ============================================ */

  const next = useCallback(() => {
    setStep((current) => Math.min(current + 1, TOTAL_SLIDES - 1));
  }, []);

  const previous = useCallback(() => {
    setStep((current) => Math.max(current - 1, 0));
  }, []);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        document.querySelector(".wshare-backdrop[open]")
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('select,input,textarea,[contenteditable="true"]')
      )
        return;
      if (event.key === "ArrowRight") {
        next();
      }

      if (event.key === "ArrowLeft") {
        previous();
      }
    }

    window.addEventListener("keydown", handleKey);

    return () => {
      window.removeEventListener("keydown", handleKey);
    };
  }, [next, previous, onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  function handleTouchStart(event: TouchEvent<HTMLDialogElement>) {
    touchStart.current = null;
    if (
      event.target instanceof Element &&
      event.target.closest("button,select,input,a")
    )
      return;
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDialogElement>) {
    if (touchStart.current === null) return;

    const end = event.changedTouches[0]?.clientX;

    if (end === undefined) return;

    const difference = touchStart.current.x - end;
    const vertical = Math.abs(
      (event.changedTouches[0]?.clientY ?? touchStart.current.y) -
        touchStart.current.y,
    );

    if (Math.abs(difference) > 55 && Math.abs(difference) > vertical) {
      if (difference > 0) {
        next();
      } else {
        previous();
      }
    }

    touchStart.current = null;
  }

  /* ============================================
     LOADING / ERROR
  ============================================ */

  if (loading) {
    return (
      <dialog
        ref={dialogRef}
        className="ww-root ww-cinema-story ww-poster-story"
        aria-label="Мой киногод"
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
        onKeyDown={trapDialogFocus}
      >
        <button className="ww-close" onClick={onClose} aria-label="Закрыть">
          <X size={21} />
        </button>

        <div className="ww-center">
          <Loader2 className="ww-spinner" size={42} />

          <h2>Монтируем твой киногод...</h2>

          <p role="status">Собираем лучшие моменты.</p>
        </div>
      </dialog>
    );
  }

  if (error || !data) {
    return (
      <dialog
        ref={dialogRef}
        className="ww-root ww-cinema-story ww-poster-story"
        aria-label="Мой киногод"
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
        onKeyDown={trapDialogFocus}
      >
        <div className="ww-center">
          <Clapperboard size={48} />

          <h2>Что-то пошло не по сценарию</h2>

          <p role="alert">{error || "Не удалось загрузить статистику."}</p>

          <button
            className="ww-button"
            onClick={() => setRevision((value) => value + 1)}
          >
            Повторить загрузку
          </button>
          <button className="ww-button ww-button-ghost" onClick={onClose}>
            Вернуться к обзору
          </button>
        </div>
      </dialog>
    );
  }

  /* ============================================
     EMPTY YEAR
  ============================================ */

  if (!data.hasData) {
    return (
      <dialog
        ref={dialogRef}
        className="ww-root ww-cinema-story ww-poster-story"
        aria-label="Мой киногод"
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
        onKeyDown={trapDialogFocus}
      >
        <button className="ww-close" onClick={onClose} aria-label="Закрыть">
          <X size={21} />
        </button>

        <div className="ww-center">
          <div className="ww-mini-label">
            <span className="brand-name">moviemovie</span> / WRAPPED {year}
          </div>

          <Film size={58} />

          <h1>Пока без титров.</h1>

          <p>
            В {year} году ещё нет отмеченных просмотров. Добавь просмотренные
            фильмы, и здесь появится твоя история.
          </p>

          <div className="ww-year-row">
            <select
              value={year}
              onChange={(e) => changeYear(Number(e.target.value))}
              aria-label="Выбрать год"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button className="ww-button" onClick={onClose}>
              К обзору
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </dialog>
    );
  }

  const slides = cinemaYearSlides(data, {
    next,
    replay: () => setStep(0),
    close: onClose,
    share: onShare ? () => onShare(data, step) : undefined,
  });

  /* ============================================
     RENDER
  ============================================ */

  return (
    <dialog
      ref={dialogRef}
      className="ww-root ww-cinema-story ww-poster-story"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={trapDialogFocus}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        touchStart.current = null;
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`moviemovie Wrapped ${data.year}`}
    >
      {/* Top progress */}

      <div className="ww-topbar">
        <div className="ww-progress">
          {Array.from({ length: TOTAL_SLIDES }).map((_, index) => (
            <button
              key={index}
              className={
                index === step
                  ? "ww-progress-item active"
                  : index < step
                    ? "ww-progress-item completed"
                    : "ww-progress-item"
              }
              onClick={() => setStep(index)}
              aria-label={`Глава ${index + 1}: ${CINEMA_YEAR_CHAPTERS[index].title}`}
              aria-current={index === step ? "step" : undefined}
            >
              <span />
            </button>
          ))}
        </div>

        <div className="ww-top-actions">
          <span className="ww-brand">
            moviemovie <small>/ КИНОГОД</small>
          </span>
          <span className="ww-chapter-title" aria-live="polite">
            {CINEMA_YEAR_CHAPTERS[step].title}
          </span>
          {onShare && (
            <button
              className="ww-share-shortcut"
              onClick={() => onShare(data, step)}
              aria-label="Создать карточку этой главы"
            >
              <Share2 size={18} />
              <span>Карточка</span>
            </button>
          )}

          <select
            className="ww-year-select"
            value={year}
            onChange={(event) => changeYear(Number(event.target.value))}
            aria-label="Выбрать год"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            className="ww-top-close"
            onClick={onClose}
            aria-label="Закрыть Wrapped"
          >
            <X size={21} />
          </button>
        </div>
      </div>

      {/* Slides */}

      <div className="ww-stage">
        <div className="ww-slide-animation" key={`${year}-${step}`}>
          {slides[step]}
        </div>
      </div>

      {/* Navigation */}

      <div className="ww-navigation">
        <button
          onClick={previous}
          disabled={step === 0}
          aria-label="Предыдущий экран"
        >
          <ChevronLeft size={25} />
        </button>

        <span>
          {String(step + 1).padStart(2, "0")}
          <span className="ww-nav-divider">/</span>
          {String(TOTAL_SLIDES).padStart(2, "0")}
        </span>

        <button
          onClick={next}
          disabled={step === TOTAL_SLIDES - 1}
          aria-label="Следующий экран"
        >
          <ChevronRight size={25} />
        </button>
      </div>

      {/* Desktop navigation zones */}

      {step > 0 && (
        <button
          className="ww-side-zone ww-side-left"
          onClick={previous}
          aria-label="Назад"
        >
          <ArrowLeft size={24} />
        </button>
      )}

      {step < TOTAL_SLIDES - 1 && (
        <button
          className="ww-side-zone ww-side-right"
          onClick={next}
          aria-label="Далее"
        >
          <ArrowRight size={24} />
        </button>
      )}
    </dialog>
  );
}
