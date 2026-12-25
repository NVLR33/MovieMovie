'use client';

import { useId } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ExternalLink,
  MonitorPlay,
  Play,
} from 'lucide-react';
import { playbackSource } from '@/lib/playback-source';
import { trailerSource } from '@/lib/trailers';
import MaterialPlayer from './material-player';

/** Presentation only: the parent retains auth, persistence and diary semantics. */
export function DetailDiaryStatus({
  watched,
  saved,
}: {
  watched: boolean;
  saved: boolean;
}) {
  const Icon = watched ? CheckCircle2 : saved ? Bookmark : null;
  return (
    <span
      className="detail-ticket-status"
      data-state={watched ? 'watched' : saved ? 'saved' : 'unmarked'}
    >
      {Icon && <Icon size={16} aria-hidden="true" />}
      {watched ? 'Просмотр отмечен' : saved ? 'В желаемом' : 'Ещё не отмечено'}
    </span>
  );
}

export default function MaterialActionGroups({
  title,
  playbackUrl,
  watchUrl,
  trailerUrl,
  watched,
  watchedPending = false,
  onTrailer,
  onWatched,
}: {
  title: string;
  playbackUrl?: string | null;
  watchUrl?: string | null;
  trailerUrl?: string | null;
  watched: boolean;
  watchedPending?: boolean;
  onTrailer: () => void;
  onWatched: () => void;
}) {
  const helpId = useId();
  const hasPlayback = !!playbackSource(playbackUrl);
  const hasTrailer = !!trailerSource(trailerUrl);
  return (
    <div className="detail-actions">
      {(hasPlayback || watchUrl || hasTrailer) && (
        <div
          className="detail-viewing-actions"
          role="group"
          aria-label="Просмотр и трейлер"
        >
          <span className="detail-action-caption" aria-hidden="true">
            Просмотр
          </span>
          {(hasPlayback || watchUrl) && (
            <div className="detail-play-actions">
              <MaterialPlayer url={playbackUrl} title={title} />
              {watchUrl && (
                <a
                  className="watch-external"
                  href={watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MonitorPlay size={17} aria-hidden="true" /> Где посмотреть
                  ещё <ExternalLink size={15} aria-hidden="true" />
                </a>
              )}
            </div>
          )}
          {hasTrailer && (
            <button
              type="button"
              className="outline-btn detail-trailer-button"
              aria-haspopup="dialog"
              onClick={onTrailer}
            >
              <Play size={16} aria-hidden="true" /> Трейлер
            </button>
          )}
        </div>
      )}
      <div
        className="detail-diary-actions"
        role="group"
        aria-label="Отметка в дневнике"
      >
        <span className="detail-action-caption" aria-hidden="true">
          В дневник
        </span>
        <button
          type="button"
          className={`outline-btn detail-watch-toggle ${watched ? 'watched-done' : ''}`}
          aria-pressed={watched}
          aria-busy={watchedPending}
          disabled={watchedPending}
          aria-describedby={helpId}
          onClick={onWatched}
        >
          <CheckCircle2 size={17} aria-hidden="true" />
          {watched ? 'Просмотрено' : 'Я посмотрел'}
        </button>
        <p className="detail-action-help" id={helpId}>
          Отметь просмотр вручную — запуск видео не меняет дневник.
        </p>
      </div>
    </div>
  );
}
