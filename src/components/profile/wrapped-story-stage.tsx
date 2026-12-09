/* Blob URLs are already-rendered local PNGs; next/image cannot optimize them. */
/* eslint-disable @next/next/no-img-element */
"use client";
import { useEffect, useState, type ReactNode, type CSSProperties } from "react";
import {
  ArrowDownToLine,
  Loader2,
  RotateCcw,
  Share2,
  SlidersHorizontal,
} from "lucide-react";
import type { WrappedData } from "./wrapped-experience";
import { CINEMA_YEAR_CHAPTERS, cinemaYearCard } from "@/lib/cinema-year";
import { yearbookDirection, YEARBOOK_METHODS } from "@/lib/yearbook-direction";
import { renderYearbookArtwork } from "@/lib/yearbook-artwork";

type Artwork = { blob: Blob; missing: string[] };
const cache = new WeakMap<WrappedData, Map<number, Promise<Artwork>>>();
function artwork(data: WrappedData, step: number, retry = false) {
  let items = cache.get(data);
  if (!items) {
    items = new Map();
    cache.set(data, items);
  }
  if (retry) items.delete(step);
  let result = items.get(step);
  if (!result) {
    const missing: string[] = [];
    result = renderYearbookArtwork(
      data,
      "story",
      cinemaYearCard(step),
      "premiere",
      true,
      missing,
    ).then((blob) => ({ blob, missing }));
    items.set(step, result);
    result.catch(() => items!.delete(step));
  }
  return result;
}
function useArtwork(data: WrappedData, step: number, revision = 0) {
  const [state, setState] = useState<{
    key: string;
    data: WrappedData;
    url: string;
    art: Artwork | null;
    error: boolean;
  } | null>(null);
  useEffect(() => {
    let cancelled = false,
      url = "";
    if (step < 0 || step >= CINEMA_YEAR_CHAPTERS.length) return;
    void artwork(data, step, revision > 0)
      .then((art) => {
        if (cancelled) return;
        url = URL.createObjectURL(art.blob);
        setState({
          key: `${data.year}-${step}-${revision}`,
          data,
          url,
          art,
          error: false,
        });
      })
      .catch(() => {
        if (!cancelled)
          setState({
            key: `${data.year}-${step}-${revision}`,
            data,
            url: "",
            art: null,
            error: true,
          });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [data, step, revision]);
  return state?.data === data &&
    state.key === `${data.year}-${step}-${revision}`
    ? state
    : null;
}
function Peek({
  data,
  step,
  onSelect,
}: {
  data: WrappedData;
  step: number;
  onSelect: () => void;
}) {
  const image = useArtwork(data, step);
  if (step < 0 || step >= CINEMA_YEAR_CHAPTERS.length)
    return <div className="wr2-peek wr2-peek-empty" aria-hidden="true" />;
  return (
    <button
      className="wr2-peek"
      onClick={onSelect}
      aria-label={`Перейти: ${CINEMA_YEAR_CHAPTERS[step].title}`}
      tabIndex={-1}
    >
      {image?.url ? (
        <img src={image.url} alt="" />
      ) : (
        <span>{CINEMA_YEAR_CHAPTERS[step].title}</span>
      )}
    </button>
  );
}
export default function WrappedStoryStage({
  data,
  step,
  onStep,
  onCustomize,
  onClose,
  navigation,
}: {
  data: WrappedData;
  step: number;
  onStep: (step: number) => void;
  onCustomize?: () => void;
  onClose: () => void;
  navigation: ReactNode;
}) {
  const [retry, setRetry] = useState({ step: -1, revision: 0 });
  const revision = retry.step === step ? retry.revision : 0;
  const retryArtwork = () =>
    setRetry((current) => ({
      step,
      revision: current.step === step ? current.revision + 1 : 1,
    }));
  const [feedback, setFeedback] = useState({ step: -1, text: "" });
  const message = feedback.step === step ? feedback.text : "";
  const setMessage = (text: string) => setFeedback({ step, text });
  const active = useArtwork(data, step, revision),
    chapter = CINEMA_YEAR_CHAPTERS[step];
  const card = cinemaYearCard(step);
  const direction = yearbookDirection(
    cinemaYearCard(step),
    "premiere",
    data.topGenres[0]?.name || "",
  );
  function download() {
    if (!active?.art) return;
    const url = URL.createObjectURL(active.art.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `moviemovie-wrapped-${data.year}-${cinemaYearCard(step)}-story.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage("Скачивание PNG началось.");
  }
  async function share() {
    if (!active?.art) return;
    setMessage("");
    const file = new File(
      [active.art.blob],
      `moviemovie-${data.year}-${chapter.icon}.png`,
      { type: "image/png" },
    );
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Мой киногод ${data.year}`,
        });
      } else {
        setMessage(
          "Этот браузер не отправляет PNG напрямую. Скачай карточку или открой оформление.",
        );
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setMessage("Не удалось открыть меню отправки. PNG можно скачать.");
    }
  }
  return (
    <div
      className={`wr2-experience wr2-tone-${chapter.icon}`}
      style={
        {
          "--wr-party-color": direction.accent,
          "--wr-party-backdrop": direction.background,
        } as CSSProperties
      }
    >
      <div className="wr2-aurora" aria-hidden="true" />
      <div className="ww-stage wr2-stage">
        <Peek data={data} step={step - 1} onSelect={() => onStep(step - 1)} />
        <section
          className={`ww-slide ww-${chapter.icon} wr2-card`}
          aria-labelledby="wr2-card-heading"
          aria-busy={!active}
        >
          <h2 id="wr2-card-heading" className="wr2-sr-only">
            {chapter.title} — {chapter.note}
          </h2>
          {active?.url ? (
            <img
              key={active.url}
              className="wr2-card-image"
              src={active.url}
              alt={`Карточка «${chapter.title}» за ${data.year} год`}
            />
          ) : active?.error ? (
            <div className="wr2-render-state" role="alert">
              <p>Не удалось собрать карточку.</p>
              <button onClick={retryArtwork}>
                <RotateCcw size={18} />
                Повторить создание
              </button>
            </div>
          ) : (
            <div className="wr2-render-state" role="status">
              <Loader2 className="wr2-spinner" />
              Проявляем кадр…
            </div>
          )}
          <div className="wr2-sr-only">
            <p>{chapter.note}</p>
            <dl>
              <dt>Отметок просмотра</dt>
              <dd>{data.watches}</dd>
              <dt>Уникальных материалов</dt>
              <dd>{data.uniqueMovies}</dd>
              <dt>Часов по каталогу</dt>
              <dd>{data.hours}</dd>
              <dt>Любимый жанр</dt>
              <dd>{data.topGenres[0]?.name || "Нет данных"}</dd>
              <dt>Средняя текущая оценка</dt>
              <dd>{data.averageRating ?? "Нет оценок"}</dd>
            </dl>
            <p>
              Личная история @{data.username} за {data.year} год. Расчёт по
              длительности каталога, не таймер просмотра. Оценки — текущие на
              материалах выбранного года.
            </p>
            {card === "watches" && data.facts && (
              <p>
                Отметок отдельных историй: {data.facts.standaloneMarks}. Отметок
                сериальных материалов: {data.facts.episodicMarks}. Это отметки
                материалов, не число эпизодов.
              </p>
            )}
            {card === "genre" && (
              <ol>
                {data.topGenres.slice(0, 4).map((genre) => (
                  <li key={genre.name}>
                    {genre.name}: {genre.count}
                  </li>
                ))}
              </ol>
            )}
            {card === "first" && data.facts?.firstWatch && (
              <p>
                Первая отметка: {data.facts.firstWatch.title},{" "}
                {new Date(data.facts.firstWatch.date).toLocaleDateString(
                  "ru-RU",
                  { timeZone: "UTC" },
                )}
              </p>
            )}
            {card === "movie" && (
              <>
                <h3>Твой пьедестал по оценкам</h3>
                <ol>
                  {(
                    data.facts?.topRated ||
                    (data.bestMovie ? [data.bestMovie] : [])
                  )
                    .slice(0, 3)
                    .map((item) => (
                      <li key={item.id}>
                        {item.title}: {item.rating}
                      </li>
                    ))}
                </ol>
              </>
            )}
            {card === "runtime" && (
              <>
                <h3>По времени каталога</h3>
                <ol>
                  {data.facts?.topTime.map((item) => (
                    <li key={item.id}>
                      {item.title}: {item.minutes} минут
                    </li>
                  ))}
                </ol>
              </>
            )}
            {card === "months" && (
              <p>Отметки по месяцам: {data.months.join(", ")}</p>
            )}
            {card === "achievements" && (
              <p>
                Челленджей: {data.challengesCompleted}. Получено XP:{" "}
                {data.challengeXP}.{" "}
                {data.facts?.completedChallenges
                  .slice(0, 3)
                  .map((item) => item.title)
                  .join(", ")}
              </p>
            )}
          </div>
        </section>
        <Peek data={data} step={step + 1} onSelect={() => onStep(step + 1)} />
      </div>
      {navigation}
      <div className="wr2-action-dock">
        <div className="wr2-direct-actions">
          <button
            className="wr2-primary"
            disabled={!active?.art}
            onClick={share}
          >
            <Share2 size={17} />
            Поделиться
          </button>
          <button disabled={!active?.art} onClick={download}>
            <ArrowDownToLine size={17} />
            Скачать
          </button>
          {onCustomize && (
            <button
              onClick={onCustomize}
              aria-label="Оформить текущую карточку"
            >
              <SlidersHorizontal size={17} />
              <span>Оформление</span>
            </button>
          )}
        </div>
        <details key={step} className="wr2-method">
          <summary tabIndex={0}>Как считали</summary>
          <p>{YEARBOOK_METHODS[cinemaYearCard(step)]}</p>
        </details>
        {active?.art?.missing.length ? (
          <p className="wr2-notice" role="status">
            Не загрузились постеры: {active.art.missing.join(", ")}. Названия
            сохранены. <button onClick={retryArtwork}>Повторить</button>
          </p>
        ) : null}
        {message && (
          <p className="wr2-notice" role="status">
            {message}
          </p>
        )}
        {card === "summary" && (
          <div className="ww-final-actions wr2-final-actions">
            <button onClick={() => onStep(0)}>Ещё раз</button>
            <button onClick={onClose}>Завершить</button>
          </div>
        )}
      </div>
    </div>
  );
}
