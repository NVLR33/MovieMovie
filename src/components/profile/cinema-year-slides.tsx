"use client";

import type { CSSProperties, ReactNode } from "react";
import {
  ArrowRight,
  Check,
  Clapperboard,
  Film,
  Heart,
  RotateCcw,
  Share2,
  Sparkles,
  Star,
  Ticket,
  Trophy,
} from "lucide-react";
import type { WrappedData } from "./wrapped-experience";
import MaterialCover from "../movie/material-cover";
import { wrappedPosterSource } from "@/lib/wrapped-poster";
import { YEARBOOK_SCENERY, yearbookMatrix } from "@/lib/yearbook-scene";

const number = (value: number) =>
  value.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
const months = [
  "Янв",
  "Фев",
  "Мар",
  "Апр",
  "Май",
  "Июн",
  "Июл",
  "Авг",
  "Сен",
  "Окт",
  "Ноя",
  "Дек",
];
type Movie = { id: number; title: string; poster: string | null };
function Poster({
  movie,
  className = "",
  style,
}: {
  movie?: Movie | null;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={`ww-poster ${className}`}
      style={style}
      title={movie?.title || "Пока без фаворита"}
    >
      <MaterialCover
        film={movie ? { ...movie, poster: wrappedPosterSource(movie) } : {}}
        style={{ width: "100%" }}
        alt={movie?.title || ""}
        badges={false}
        preview={false}
      >
        <span className="wrapped-poster-caption">
          {movie?.title || "Место для твоего фаворита"}
        </span>
      </MaterialCover>
    </div>
  );
}
function Edition({
  index,
  year,
  children,
}: {
  index: number;
  year: number;
  children: ReactNode;
}) {
  return (
    <header className="ybs-edition">
      <span>
        {String(index).padStart(2, "0")} / {children}
      </span>
      <span>ЛИЧНЫЙ АРХИВ · {year}</span>
    </header>
  );
}
function Seal({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`ybs-seal ${className}`}>{children}</div>;
}
function Barcode() {
  return <div className="ybs-barcode" aria-hidden="true" />;
}
type Scene =
  | "cover"
  | "time"
  | "collection"
  | "genres"
  | "critic"
  | "premiere"
  | "rhythm"
  | "quests"
  | "end";
function CinematicSet({
  scene,
  movie,
}: {
  scene: Scene;
  movie?: Movie | null;
}) {
  const poster = wrappedPosterSource(movie);
  const scenery =
    scene === "time" || scene === "genres"
      ? YEARBOOK_SCENERY.portal
      : YEARBOOK_SCENERY.reel;
  const Prop =
    scene === "quests"
      ? Trophy
      : scene === "critic"
        ? Star
        : scene === "end"
          ? Heart
          : Clapperboard;
  return (
    <div
      className={`yba-set yba-set-${scene}`}
      aria-hidden="true"
      style={
        {
          "--yba-scenery": `url(${JSON.stringify(scenery)})`,
          "--yba-poster": poster ? `url(${JSON.stringify(poster)})` : "none",
        } as CSSProperties
      }
    >
      <div className="yba-scenery" />
      <div className="yba-movie-light" />
      <div className="yba-floor" />
      <div className="yba-orb">
        <i />
        <i />
        <Film />
      </div>
      <Prop className="yba-prop" strokeWidth={0.5} />
      <div className="yba-perforation" />
      <span className="yba-registration yba-registration-top">+</span>
      <span className="yba-registration yba-registration-bottom">+</span>
      <span className="yba-edge-label">MM / PERSONAL PICTURE ARCHIVE</span>
    </div>
  );
}
function WatchMatrix({ value }: { value: number }) {
  const { unit, cells } = yearbookMatrix(value);
  return (
    <div className="yba-watch-matrix">
      <div className="yba-matrix-cells" aria-hidden="true">
        {cells.map((fill, index) => (
          <i
            key={index}
            style={{ "--fill": `${fill * 100}%` } as CSSProperties}
          >
            <Film />
            <span>
              <Film />
            </span>
          </i>
        ))}
      </div>
      <span className="yba-matrix-legend">
        Масштаб: {number(unit)} на ячейку · остаток показан частично
      </span>
    </div>
  );
}
function folio(value: number) {
  return String(value).padStart(2, "0");
}

/** Nine genuinely different editorial layouts. Data, navigation and export remain owned by the dialog. */
export function cinemaYearSlides(
  data: WrappedData,
  actions: {
    next: () => void;
    replay: () => void;
    close: () => void;
    share?: () => void;
  },
) {
  const genres = data.topGenres.slice(0, 5),
    maxGenre = Math.max(...genres.map((item) => item.count), 1);
  const maxMonth = Math.max(...data.months, 1);
  const rating = data.averageRating === null ? "—" : number(data.averageRating);
  const posters = data.posters.slice(0, 5);
  const repeats = Math.max(0, data.watches - data.uniqueMovies);
  return [
    <section
      className="ww-slide ww-intro ybs-cover"
      key="intro"
      aria-labelledby="ybs-intro-title"
    >
      <CinematicSet scene="cover" movie={data.bestMovie || posters[0]} />
      <Edition index={1} year={data.year}>
        ВХОД В ТВОЮ КИНОВСЕЛЕННУЮ
      </Edition>
      <div className="ybs-cover-layout">
        <div className="ybs-cover-copy">
          <p className="ybs-overline">ТВОЯ ПЕРСОНАЛЬНАЯ КИНОВСЕЛЕННАЯ</p>
          <h1 id="ybs-intro-title">
            ТВОЙ ГОД.
            <br />
            <em>КАК КИНО.</em>
          </h1>
          <p className="ybs-lede">
            Не алгоритм. Не чужие топы.
            <br />
            История, которую выбрал ты.
          </p>
          <button className="ybs-button" onClick={actions.next}>
            Смотреть историю <ArrowRight size={18} />
          </button>
        </div>
        <div className="ybs-cover-art">
          <span className="ybs-outline-year" aria-hidden="true">
            {data.year}
          </span>
          <div className="ybs-poster-fan">
            {posters.map((movie, index) => (
              <Poster
                movie={movie}
                key={`${movie.id}-${index}`}
                style={{ "--i": index, "--n": posters.length } as CSSProperties}
              />
            ))}
          </div>
          <Seal>
            <Clapperboard size={23} />
            <span>
              В ГЛАВНОЙ
              <br />
              РОЛИ — ТЫ
            </span>
          </Seal>
        </div>
      </div>
      <footer className="ybs-cover-credit">
        <span>ПЕРСОНАЛЬНЫЙ ПОКАЗ</span>
        <strong>@{data.username}</strong>
        <span>moviemovie original</span>
      </footer>
    </section>,

    <section
      className="ww-slide ww-time ybs-time"
      key="time"
      aria-labelledby="ybs-time-title"
    >
      <CinematicSet scene="time" movie={data.bestMovie || posters[0]} />
      <Edition index={2} year={data.year}>
        БИЛЕТ В ДРУГИЕ МИРЫ
      </Edition>
      <div className="ybs-ticket-layout">
        <div className="ybs-ticket-copy">
          <span className="ybs-overline">МАРШРУТ: ИЗ ПОВСЕДНЕВНОСТИ</span>
          <h2 id="ybs-time-title">
            У тебя был <br />
            <em>
              другой часовой <br />
              пояс.
            </em>
          </h2>
          <p className="ybs-lede">
            Приключения, диалоги и финальные титры. Всё это — твоё время в кино.
          </p>
        </div>
        <div className="ybs-ticket">
          <div className="ybs-ticket-main">
            <div className="ybs-ticket-head">
              <Ticket size={25} />
              <span>БЕЗ ОБРАТНОГО БИЛЕТА</span>
            </div>
            <strong className="ybs-ticket-number">{number(data.hours)}</strong>
            <span className="ybs-ticket-unit">ЧАСОВ В ДРУГИХ МИРАХ</span>
            <div className="ybs-ticket-route">
              <span>
                ОТКУДА<b>ОБЫЧНЫЙ ВЕЧЕР</b>
              </span>
              <ArrowRight />
              <span>
                КУДА<b>КУДА УГОДНО</b>
              </span>
            </div>
          </div>
          <div className="ybs-ticket-stub">
            <span>
              ≈ {number(data.days)} суток
              <br />
              <small>по хронометражу каталога</small>
            </span>
            <Barcode />
            <b>{data.year} / MM</b>
          </div>
        </div>
      </div>
      <p className="ybs-source">
        {number(data.minutes)} минут · Время рассчитано по длительности
        материалов в каталоге.
      </p>
    </section>,

    <section
      className="ww-slide ww-watches ybs-collection"
      key="watches"
      aria-labelledby="ybs-watches-title"
    >
      <CinematicSet scene="collection" movie={data.bestMovie || posters[0]} />
      <Edition index={3} year={data.year}>
        КОЛЛЕКЦИЯ ВПЕЧАТЛЕНИЙ
      </Edition>
      <div className="ybs-collection-layout">
        <div className="ybs-collection-copy">
          <h2 id="ybs-watches-title">
            Твои планы
            <br />
            на вечер?
          </h2>
          <div className="ybs-count-lockup">
            <strong>{number(data.watches)}</strong>
            <span>
              ОТМЕТОК
              <br />
              «ПРОСМОТРЕНО»
            </span>
          </div>
          <p className="ybs-lede">
            Каждая — ещё одна история в твоей коллекции.
          </p>
          <WatchMatrix value={data.watches} />
          <div className="ybs-collection-totals">
            <span>
              <b>{number(data.uniqueMovies)}</b> уникальных материалов
            </span>
            <span>
              <b>{number(repeats)}</b> повторных отметок
            </span>
          </div>
        </div>
        <div className="ybs-contact-sheet">
          <div className="ybs-contact-top">
            <Film size={17} />
            <span>ИЗ ТВОЕГО КИНОДНЕВНИКА</span>
          </div>
          <div className="ybs-contact-posters">
            {posters.map((movie, index) => (
              <div key={`${movie.id}-${index}`}>
                <Poster movie={movie} />
                <small>
                  {folio(index + 1)} / {movie.title}
                </small>
              </div>
            ))}
          </div>
          <div className="ybs-contact-bottom">
            KEEP THE GOOD SCENES <Heart size={15} />
          </div>
        </div>
      </div>
    </section>,

    <section
      className="ww-slide ww-genres ybs-genres"
      key="genres"
      aria-labelledby="ybs-genres-title"
    >
      <CinematicSet scene="genres" movie={data.bestMovie || posters[0]} />
      <Edition index={4} year={data.year}>
        ПОРТРЕТ ТВОЕГО ВКУСА
      </Edition>
      <div className="ybs-genre-layout">
        <div className="ybs-genre-copy">
          <span className="ybs-overline">ТЕБЯ ТЯНУЛО В ЭТУ СТОРОНУ</span>
          <div className="ybs-orbit" aria-hidden="true">
            <div />
            <Sparkles size={52} />
            <span>
              ТВОЯ
              <br />
              КИНООРБИТА
            </span>
          </div>
          <h2 id="ybs-genres-title">{genres[0]?.name || "Вне жанров"}</h2>
          <p className="ybs-lede">
            {genres[0]
              ? `${number(genres[0].count)} отметок с этим жанром. Вот где была твоя точка притяжения.`
              : "В каталоге пока недостаточно жанровых данных."}
          </p>
        </div>
        <div
          className="ybs-genre-ranking"
          aria-label="Самые просматриваемые жанры"
        >
          {genres.map((genre, index) => (
            <div
              className="ybs-genre-rank"
              key={genre.name}
              style={
                {
                  "--weight": `${Math.max(12, (genre.count / maxGenre) * 100)}%`,
                  "--rank": index,
                } as CSSProperties
              }
            >
              <span>{folio(index + 1)}</span>
              <b>{genre.name}</b>
              <strong>{number(genre.count)}</strong>
            </div>
          ))}
          <p className="ybs-source">
            Один материал может относиться к нескольким жанрам.
          </p>
        </div>
      </div>
    </section>,

    <section
      className="ww-slide ww-ratings ybs-critic"
      key="ratings"
      aria-labelledby="ybs-ratings-title"
    >
      <CinematicSet scene="critic" movie={data.bestMovie || posters[0]} />
      <Edition index={5} year={data.year}>
        МЕСТО В ЖЮРИ ЗАНЯТО
      </Edition>
      <div className="ybs-critic-layout">
        <div className="ybs-review">
          <div className="ybs-review-masthead">
            THE PERSONAL REVIEW <Star size={18} />
          </div>
          <span className="ybs-overline">
            НЕЗАВИСИМАЯ РЕДАКЦИЯ ИЗ ОДНОГО ЧЕЛОВЕКА
          </span>
          <h2 id="ybs-ratings-title">
            {data.averageRating === null ? (
              <>
                Без цифр.
                <br />С чувствами.
              </>
            ) : (
              <>
                В кино главное —<br />
                <em>твоё мнение.</em>
              </>
            )}
          </h2>
          <p className="ybs-lede">
            {data.averageRating === null
              ? "Не каждой истории нужна оценка. Иногда достаточно того, что она осталась с тобой."
              : `Текущие оценки есть у ${number(data.ratingsCount)} материалов из просмотренных в этом году.`}
          </p>
          <div className="ybs-review-signature">
            <span>ГЛАВНЫЙ КРИТИК</span>
            <b>@{data.username}</b>
          </div>
        </div>
        <div className="ybs-rating-seal">
          <Star size={34} strokeWidth={1.5} />
          <strong>{rating}</strong>
          <span>
            {data.averageRating === null
              ? "ПОКА БЕЗ ОЦЕНОК"
              : "СРЕДНЯЯ ОЦЕНКА / 10"}
          </span>
          <div className="ybs-rating-ticks" aria-hidden="true">
            {Array.from({ length: 10 }, (_, index) => (
              <i
                key={index}
                className={
                  data.averageRating !== null &&
                  index < Math.round(data.averageRating)
                    ? "filled"
                    : ""
                }
              />
            ))}
          </div>
        </div>
      </div>
      <p className="ybs-source">
        Это текущие оценки просмотренных материалов, а не только оценки,
        поставленные в {data.year} году.
      </p>
    </section>,

    <section
      className="ww-slide ww-best ybs-premiere"
      key="best"
      aria-labelledby="ybs-best-title"
    >
      <CinematicSet scene="premiere" movie={data.bestMovie || posters[0]} />
      <Edition index={6} year={data.year}>
        ЛИЧНАЯ ПРЕМЬЕРА ГОДА
      </Edition>
      <div className="ybs-premiere-layout">
        <div className="ybs-marquee">
          <div className="ybs-marquee-label">
            <Star size={14} fill="currentColor" /> МОЙ ВЫБОР{" "}
            <Star size={14} fill="currentColor" />
          </div>
          <Poster movie={data.bestMovie} />
          <div className="ybs-marquee-footer">moviemovie PICTURE HOUSE</div>
          {data.bestMovie && (
            <Seal>
              <Star size={20} fill="currentColor" />
              <strong>{number(data.bestMovie.rating)}</strong>
              <span>МОЯ ОЦЕНКА</span>
            </Seal>
          )}
        </div>
        <div className="ybs-premiere-copy">
          <span className="ybs-overline">
            {data.bestMovie
              ? "ИЗ ВСЕХ ИСТОРИЙ — ЭТА."
              : "ТВОЙ ФАВОРИТ ЕЩЁ ВПЕРЕДИ"}
          </span>
          <h2 id="ybs-best-title">
            {data.bestMovie?.title || "Главная роль пока свободна."}
          </h2>
          <p className="ybs-lede">
            {data.bestMovie
              ? "Один из материалов с твоей самой высокой текущей оценкой среди просмотренных за год. Не общий рейтинг. Твой выбор."
              : "Среди просмотренного пока нет оценённого фаворита. Он появится здесь, когда ты поставишь свою первую оценку."}
          </p>
          {data.bestMovie && (
            <div className="ybs-laurels" aria-hidden="true">
              <span>❧</span>
              <b>
                ОСОБОЕ МЕСТО
                <br />В ТВОЁМ КИНОГОДЕ
              </b>
              <span>❧</span>
            </div>
          )}
        </div>
      </div>
    </section>,

    <section
      className="ww-slide ww-months ybs-rhythm"
      key="months"
      aria-labelledby="ybs-months-title"
    >
      <CinematicSet scene="rhythm" movie={data.bestMovie || posters[0]} />
      <Edition index={7} year={data.year}>
        ДВЕНАДЦАТЬ ТРЕКОВ ГОДА
      </Edition>
      <div className="ybs-rhythm-heading">
        <div>
          <span className="ybs-overline">НА ПОЛНОЙ ГРОМКОСТИ</span>
          <h2 id="ybs-months-title">
            {data.bestMonth?.name || "Твой ритм"}
            <em> — на репите.</em>
          </h2>
        </div>
        <div className="ybs-month-sticker">
          <strong>{number(data.bestMonth?.count || 0)}</strong>
          <span>
            ОТМЕТОК В<br />
            САМОМ АКТИВНОМ МЕСЯЦЕ
          </span>
        </div>
      </div>
      <div
        className="ybs-equalizer"
        role="img"
        aria-label={`Отметки просмотра по месяцам: ${months.map((month, index) => `${month}: ${data.months[index] || 0}`).join(", ")}`}
      >
        {months.map((month, index) => (
          <div
            className={`ybs-eq-column ${data.months[index] === maxMonth ? "peak" : ""}`}
            key={month}
          >
            <strong>{number(data.months[index] || 0)}</strong>
            <div className="ybs-eq-track">
              <div
                style={{
                  height: `${((data.months[index] || 0) / maxMonth) * 100}%`,
                }}
              />
            </div>
            <span>{month}</span>
          </div>
        ))}
      </div>
      <div className="ybs-rhythm-footer">
        <span>
          <i /> ТВОЙ ГОД · СТОРОНА A / B
        </span>
        <p className="ybs-source">
          По датам отметок «Просмотрено», которые могут отличаться от реальных
          дат просмотра.
        </p>
      </div>
    </section>,

    <section
      className="ww-slide ww-challenges ybs-quests"
      key="challenges"
      aria-labelledby="ybs-quests-title"
    >
      <CinematicSet scene="quests" movie={data.bestMovie || posters[0]} />
      <Edition index={8} year={data.year}>
        ЗА ПРЕДЕЛАМИ ТИТРОВ
      </Edition>
      <div className="ybs-quest-layout">
        <div className="ybs-quest-copy">
          <span className="ybs-overline">ДОПОЛНИТЕЛЬНАЯ СЮЖЕТНАЯ ЛИНИЯ</span>
          <h2 id="ybs-quests-title">
            {data.challengesCompleted > 0 ? (
              <>
                Смотреть.
                <br />
                Пробовать.
                <br />
                <em>Проходить.</em>
              </>
            ) : (
              <>
                Новый квест?
                <br />
                <em>Всё впереди.</em>
              </>
            )}
          </h2>
          <p className="ybs-lede">
            {data.challengesCompleted > 0
              ? "Ты выходил за рамки привычного. Вот сколько заданий дошло до финальных титров."
              : "В этом году ещё нет завершённых челленджей. Истории не заканчиваются — задания можно оставить на следующий сеанс."}
          </p>
        </div>
        <div className="ybs-quest-pass">
          <div className="ybs-pass-top">
            <Trophy size={27} />
            <span>
              EXTRA SCENES
              <br />
              CHALLENGE PASS
            </span>
          </div>
          <strong className="ybs-pass-number">
            {number(data.challengesCompleted)}
          </strong>
          <span>ЧЕЛЛЕНДЖЕЙ ЗАВЕРШЕНО</span>
          <div className="ybs-pass-xp">
            <Sparkles size={21} />
            <strong>+{number(data.challengeXP)} XP</strong>
          </div>
          <div className="ybs-pass-bottom">
            <span>ЛИЧНОЕ ДОСТИЖЕНИЕ / {data.year}</span>
            <Barcode />
          </div>
        </div>
      </div>
    </section>,

    <section
      className="ww-slide ww-final ybs-end"
      key="final"
      aria-labelledby="ybs-final-title"
    >
      <CinematicSet scene="end" movie={data.bestMovie || posters[0]} />
      <Edition index={9} year={data.year}>
        ПРОДОЛЖЕНИЕ СЛЕДУЕТ
      </Edition>
      <div className="ybs-ending-layout">
        <div className="ybs-ending-copy">
          <Heart className="ybs-end-heart" size={48} fill="currentColor" />
          <h2 id="ybs-final-title">
            Титры идут. <br />
            <em>Ты остаёшься.</em>
          </h2>
          <p className="ybs-lede">
            Спасибо, что прожил эти истории с нами. Сохрани свой год — или
            просто оставь его себе.
          </p>
        </div>
        <div className="ybs-ending-receipt ww-final-card">
          <div className="ybs-receipt-brand">
            moviemovie<small>ОДИН ГОД. ТВОЙ МОНТАЖ.</small>
          </div>
          <div className="ww-final-user">@{data.username}</div>
          <dl className="ybs-receipt-stats">
            <div>
              <dt>Отметок просмотра</dt>
              <dd>{number(data.watches)}</dd>
            </div>
            <div>
              <dt>Часов в других мирах</dt>
              <dd>{number(data.hours)}</dd>
            </div>
            <div>
              <dt>Средняя оценка</dt>
              <dd>{rating}</dd>
            </div>
            <div>
              <dt>Жанр года</dt>
              <dd>{genres[0]?.name || "Вне жанров"}</dd>
            </div>
          </dl>
          <div className="ww-final-posters">
            {posters.map((movie, index) => (
              <Poster movie={movie} key={`${movie.id}-${index}`} />
            ))}
          </div>
          <div className="ybs-receipt-total">
            <span>ВПЕЧАТЛЕНИЯ</span>
            <b>БЕСЦЕННЫ</b>
          </div>
          <Barcode />
          <small className="ybs-receipt-note">
            {data.year} · СОХРАНЯЙ ХОРОШИЕ СЦЕНЫ
          </small>
        </div>
      </div>
      <div className="ww-final-actions ybs-end-actions">
        {actions.share && (
          <button className="ybs-button" onClick={actions.share}>
            <Share2 size={18} />
            Забрать свой киногод
          </button>
        )}
        <button
          className="ybs-button ybs-button-quiet"
          onClick={actions.replay}
        >
          <RotateCcw size={17} />
          Ещё раз
        </button>
        <button className="ybs-button ybs-button-quiet" onClick={actions.close}>
          Завершить <Check size={17} />
        </button>
      </div>
    </section>,
  ];
}
