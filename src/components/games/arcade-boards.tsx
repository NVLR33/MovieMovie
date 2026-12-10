"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, ArrowDown, Check, Delete, RotateCcw } from "lucide-react";
import MaterialCover from "../movie/material-cover";
import {
  cinemaLetterFeedback,
  matchesCinemaGroup,
  moveCinemaTitle,
  normalizeCinemaTitle,
  type ArcadePuzzle,
  type LetterMark,
} from "@/lib/cinema-arcade";

export type ArcadeOutcome = {
  won: boolean;
  assisted: boolean;
  attempts: number;
};
type Props = {
  puzzle: ArcadePuzzle;
  done: boolean;
  hinted: boolean;
  finish: (won: boolean, attempts?: number) => void;
  dictionary: ReadonlySet<string>;
};
const markNames: Record<LetterMark, string> = {
  exact: "на месте",
  present: "есть в другом месте",
  absent: "нет в названии",
};
/** Modal-scoped shortcuts also work when focus is on the question heading or a just-disabled key. */
function useBoardKeys(
  handler: (event: KeyboardEvent) => void,
  disabled: boolean,
) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const board = ref.current,
        dialog = board?.closest("dialog");
      if (
        disabled ||
        !board?.getClientRects().length ||
        !dialog?.open ||
        event.defaultPrevented
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest('input,textarea,select,[contenteditable="true"]')
      )
        return;
      if (
        document.activeElement !== document.body &&
        document.activeElement?.closest("dialog") !== dialog
      )
        return;
      handler(event);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [handler, disabled]);
  return ref;
}
function Cover({ id, poster }: { id: number; poster?: string }) {
  return (
    <MaterialCover
      film={{ poster: poster || "", title: "Загадочная история" }}
      data-movie-id={id}
      preview={false}
      badges={false}
      alt="Постер без названия"
      className="arcade-cover-image"
    />
  );
}
export function ArcadeBoard(props: Props) {
  switch (props.puzzle.kind) {
    case "word":
      return <WordBoard {...props} />;
    case "letters":
      return <LettersBoard {...props} />;
    case "anagram":
      return <AnagramBoard {...props} />;
    case "timeline":
      return <TimelineBoard {...props} />;
    case "duel":
      return <DuelBoard {...props} />;
    case "groups":
      return <GroupsBoard {...props} />;
    default:
      return <QuizBoard {...props} />;
  }
}
function QuizBoard({ puzzle: p, done, hinted, finish }: Props) {
  const [choice, setChoice] = useState("");
  const choose = (value: string) => {
    if (done || choice) return;
    setChoice(value);
    finish(value === p.answer);
  };
  const shortcut = (e: KeyboardEvent) => {
    if (
      e.target instanceof HTMLInputElement ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.repeat
    )
      return;
    const index = Number(e.key) - 1;
    if (Number.isInteger(index) && p.options?.[index]) {
      e.preventDefault();
      choose(p.options[index]);
    }
  };
  const board = useBoardKeys(shortcut, done);
  return (
    <div className="arcade-quiz" ref={board}>
      {p.poster && (
        <div
          className="arcade-mystery-poster"
          data-revealed={hinted || done || undefined}
        >
          <Cover id={p.movieId} poster={p.poster} />
          <span>
            {hinted || done ? "Постер проявлен" : "Постер в расфокусе"}
          </span>
        </div>
      )}
      {p.mode === "story" && (
        <blockquote className="arcade-story">
          {hinted || done
            ? p.prompt
            : p.prompt.slice(0, 160) + (p.prompt.length > 160 ? "…" : "")}
        </blockquote>
      )}
      <div className="arcade-choices game-options">
        {p.options?.map((option, i) => (
          <button
            type="button"
            key={option}
            disabled={done}
            data-state={
              done
                ? option === p.answer
                  ? "correct"
                  : choice === option
                    ? "wrong"
                    : undefined
                : undefined
            }
            className={
              done && option === p.answer
                ? "correct"
                : done && choice === option
                  ? "incorrect"
                  : ""
            }
            onClick={() => choose(option)}
          >
            <span className="arcade-answer-key">{i + 1}</span>
            <b>{option}</b>
            {done && option === p.answer && (
              <Check size={18} aria-label="Правильный ответ" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
function WordBoard({ puzzle: p, done, hinted, finish, dictionary }: Props) {
  const [guesses, setGuesses] = useState<string[]>([]),
    [input, setInput] = useState(""),
    [error, setError] = useState("");
  const target = normalizeCinemaTitle(p.answer),
    size = target.length;
  function submit() {
    if (done) return;
    const guess = normalizeCinemaTitle(input);
    if (guess.length !== size) {
      setError(`В названии должно быть ${size} букв и цифр, без пробелов.`);
      return;
    }
    if (!dictionary.has(guess)) {
      setError(
        "Такого названия нет в каталоге. Попробуй другое — попытка не потрачена.",
      );
      return;
    }
    if (guesses.includes(guess)) {
      setError("Это название уже проверяли. Попытка не потрачена.");
      return;
    }
    const next = [...guesses, guess];
    setGuesses(next);
    setInput("");
    setError("");
    if (guess === target || next.length === 6)
      finish(guess === target, next.length);
  }
  return (
    <div className="arcade-word-board">
      <p className="arcade-board-note">
        {size} букв и цифр · {p.hint}
      </p>
      <div
        className="arcade-word-grid"
        aria-label="Шесть попыток угадать название"
      >
        {Array.from({ length: 6 }, (_, row) => {
          const word = guesses[row] || "",
            marks = word ? cinemaLetterFeedback(target, word) : [];
          return (
            <div
              key={row}
              className="arcade-word-row"
              style={{ gridTemplateColumns: `repeat(${size},minmax(0,1fr))` }}
              aria-label={
                word
                  ? `Попытка ${row + 1}: ${[...word].map((ch, i) => `${ch} — ${markNames[marks[i]]}`).join(", ")}`
                  : `Попытка ${row + 1}: пусто`
              }
            >
              {Array.from({ length: size }, (_, i) => (
                <span key={i} data-mark={marks[i]} aria-hidden="true">
                  {word[i] ||
                    (row === guesses.length && !done
                      ? normalizeCinemaTitle(input)[i]
                      : "")}
                </span>
              ))}
            </div>
          );
        })}
      </div>
      <div className="arcade-letter-legend">
        <span>■ На месте</span>
        <span>■ Есть в названии</span>
        <span>□ Нет</span>
      </div>
      {hinted && (
        <p className="arcade-hint">
          Первая буква: {target[0]}. Название:{" "}
          {p.answer.trim().split(/\s+/).length} слов(а).
        </p>
      )}
      {!done && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="arcade-input-form"
        >
          <label htmlFor="arcade-word-input">
            Название из каталога
            <input
              id="arcade-word-input"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={100}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setError("");
              }}
              placeholder={`${size} букв и цифр`}
            />
          </label>
          <button
            type="submit"
            className="primary-btn"
            disabled={!input.trim()}
          >
            Проверить
          </button>
        </form>
      )}
      <p className="arcade-inline-status" role="status">
        {error || `${guesses.length} / 6 попыток`}
      </p>
    </div>
  );
}
function LettersBoard({ puzzle: p, done, hinted, finish }: Props) {
  const [guessed, setGuessed] = useState<string[]>([]);
  const target = normalizeCinemaTitle(p.answer),
    opened = [...guessed];
  const misses = guessed.filter((ch) => !target.includes(ch)).length;
  const alphabet = [
    ...((/[А-Я]/.test(target) ? "АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ" : "") +
      (/[A-Z]/.test(target) ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ" : "") +
      (/[0-9]/.test(target) ? "0123456789" : "")),
  ];
  const choose = (letter: string) => {
    if (done || opened.includes(letter)) return;
    const next = [...opened, letter];
    setGuessed([...guessed, letter]);
    const won = [...target].every((ch) => next.includes(ch));
    if (won || misses + (!target.includes(letter) ? 1 : 0) >= 6)
      finish(won, guessed.length + 1);
  };
  const board = useBoardKeys((e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    const ch = normalizeCinemaTitle(e.key);
    if (ch.length === 1 && alphabet.includes(ch)) {
      e.preventDefault();
      choose(ch);
    }
  }, done);
  return (
    <div className="arcade-letters-board" ref={board}>
      <p className="arcade-board-note">{p.hint}</p>
      <div
        className="arcade-life-track"
        aria-label={`Осталось ошибок: ${6 - misses} из 6`}
      >
        {Array.from({ length: 6 }, (_, i) => (
          <i key={i} data-lost={i < misses || undefined} />
        ))}
      </div>
      <div className="arcade-title-mask" aria-label="Загаданное название">
        {p.answer
          .toLocaleUpperCase("ru-RU")
          .split(/\s+/)
          .map((word, i) => (
            <span className="arcade-masked-word" key={i}>
              {[...word].map((ch, j) => {
                const n = normalizeCinemaTitle(ch),
                  visible = !n || opened.includes(n) || done;
                return (
                  <span
                    key={j}
                    data-open={(!!n && visible) || undefined}
                    aria-label={!n ? ch : visible ? ch : "скрытая буква"}
                  >
                    {visible ? ch : "·"}
                  </span>
                );
              })}
            </span>
          ))}
      </div>
      {hinted && (
        <p className="arcade-hint">
          Первая буква: {target[0]}. Найди её на клавиатуре. Эта попытка
          отмечена как игра с подсказкой.
        </p>
      )}
      <div className="arcade-keyboard" role="group" aria-label="Выбрать букву">
        {alphabet.map((ch) => (
          <button
            type="button"
            key={ch}
            disabled={done || opened.includes(ch)}
            data-mark={
              opened.includes(ch)
                ? target.includes(ch)
                  ? "exact"
                  : "absent"
                : undefined
            }
            onClick={() => choose(ch)}
          >
            {ch}
          </button>
        ))}
      </div>
      <p className="arcade-inline-status" role="status">
        {misses
          ? `Промахов: ${misses} / 6`
          : "Можно нажимать буквы на клавиатуре."}
      </p>
    </div>
  );
}
function AnagramBoard({ puzzle: p, done, hinted, finish }: Props) {
  const [selected, setSelected] = useState<number[]>([]),
    [input, setInput] = useState(""),
    [tries, setTries] = useState(0),
    [error, setError] = useState("");
  const target = normalizeCinemaTitle(p.answer),
    value = normalizeCinemaTitle(input);
  function check() {
    if (done) return;
    if (value.length !== target.length) {
      setError("Используй все буквы названия. Проверка не потрачена.");
      return;
    }
    const next = tries + 1;
    setTries(next);
    if (value === target || next === 3) finish(value === target, next);
    else {
      setError("Пока не сошлось. Попробуй другой порядок.");
      setInput("");
      setSelected([]);
    }
  }
  return (
    <div className="arcade-anagram-board">
      <p className="arcade-board-note">{p.hint}</p>
      <div className="arcade-anagram-answer" aria-label="Собираемое название">
        {Array.from({ length: target.length }, (_, i) => (
          <span key={i}>{value[i] || "·"}</span>
        ))}
      </div>
      <div
        className="arcade-tile-bank"
        role="group"
        aria-label="Буквы названия"
      >
        {p.tiles?.map((ch, i) => (
          <button
            key={i}
            type="button"
            disabled={
              done || selected.includes(i) || value.length >= target.length
            }
            aria-label={`Буква ${ch}, плитка ${i + 1}`}
            onClick={() => {
              setSelected([...selected, i]);
              setInput(value + ch);
              setError("");
            }}
          >
            {ch}
          </button>
        ))}
      </div>
      <div className="arcade-edit-tools">
        <button
          type="button"
          disabled={done || !value}
          onClick={() => {
            setInput(value.slice(0, -1));
            setSelected(selected.slice(0, -1));
          }}
        >
          <Delete size={16} />
          Убрать букву
        </button>
        <button
          type="button"
          disabled={done || !value}
          onClick={() => {
            setInput("");
            setSelected([]);
          }}
        >
          <RotateCcw size={15} />
          Заново
        </button>
      </div>
      {hinted && (
        <p className="arcade-hint">
          Начало названия: {target.slice(0, 2)}. Всего {target.length} букв и
          цифр.
        </p>
      )}
      {!done && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
          className="arcade-input-form"
        >
          <label htmlFor="arcade-anagram-input">
            Или введи название
            <input
              id="arcade-anagram-input"
              value={input}
              autoComplete="off"
              spellCheck={false}
              maxLength={100}
              onChange={(e) => {
                setSelected([]);
                setInput(e.target.value);
                setError("");
              }}
            />
          </label>
          <button className="primary-btn" type="submit" disabled={!value}>
            Проверить
          </button>
        </form>
      )}
      <p className="arcade-inline-status" role="status">
        {error || `${tries} / 3 проверки`}
      </p>
    </div>
  );
}
function TimelineBoard({ puzzle: p, done, hinted, finish }: Props) {
  const [order, setOrder] = useState(p.titles!.map((t) => t.id));
  const sorted = [...p.titles!].sort((a, b) => a.year - b.year);
  return (
    <div className="arcade-timeline-board">
      <p className="arcade-board-note">Раньше ↑ · Позже ↓</p>
      {hinted && (
        <p className="arcade-hint">
          Самая ранняя премьера — {sorted[0].year}. Самая поздняя —{" "}
          {sorted.at(-1)!.year}.
        </p>
      )}
      <ol className="arcade-timeline">
        {order.map((id, i) => {
          const film = p.titles!.find((t) => t.id === id)!;
          return (
            <li key={id}>
              <span className="arcade-position">{i + 1}</span>
              <b>
                {film.title}
                {done && (
                  <small>
                    {film.year}
                    {sorted[i].id === id ? " · на своём месте" : ""}
                  </small>
                )}
              </b>
              <div>
                <button
                  type="button"
                  disabled={done || i === 0}
                  aria-label={`Поднять «${film.title}»`}
                  onClick={() => setOrder(moveCinemaTitle(order, i, i - 1))}
                >
                  <ArrowUp size={17} />
                </button>
                <button
                  type="button"
                  disabled={done || i === order.length - 1}
                  aria-label={`Опустить «${film.title}»`}
                  onClick={() => setOrder(moveCinemaTitle(order, i, i + 1))}
                >
                  <ArrowDown size={17} />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      {!done && (
        <button
          type="button"
          className="primary-btn"
          onClick={() => finish(order.every((id, i) => id === sorted[i].id))}
        >
          Проверить хронологию
        </button>
      )}
    </div>
  );
}
function DuelBoard({ puzzle: p, done, hinted, finish }: Props) {
  const [choice, setChoice] = useState<number | null>(null);
  return (
    <div className="arcade-duel-board">
      <div className="arcade-duel">
        {p.titles!.map((film, i) => (
          <button
            type="button"
            key={film.id}
            disabled={done}
            aria-label={`Выбрать «${film.title}»`}
            data-state={
              done
                ? film.title === p.answer
                  ? "correct"
                  : choice === film.id
                    ? "wrong"
                    : undefined
                : undefined
            }
            onClick={() => {
              setChoice(film.id);
              finish(film.title === p.answer);
            }}
          >
            <span className="arcade-duel-poster">
              <Cover id={film.id} poster={film.poster} />
              <span className="arcade-hidden-rating">
                {done
                  ? film.rating.toLocaleString("ru-RU", {
                      maximumFractionDigits: 1,
                    })
                  : "?"}
              </span>
            </span>
            <span className="arcade-duel-label">
              <small>{i === 0 ? "СЛЕВА" : "СПРАВА"}</small>
              <b>{film.title}</b>
            </span>
          </button>
        ))}
        <span className="arcade-versus" aria-hidden="true">
          VS
        </span>
      </div>
      {hinted && (
        <p className="arcade-hint">
          Разница оценок:{" "}
          {Math.abs(p.titles![0].rating - p.titles![1].rating).toLocaleString(
            "ru-RU",
            { maximumFractionDigits: 1 },
          )}
          . Ничьи в этой паре нет.
        </p>
      )}
    </div>
  );
}
function GroupsBoard({ puzzle: p, done, hinted, finish }: Props) {
  const [selected, setSelected] = useState<number[]>([]),
    [solved, setSolved] = useState<number[]>([]),
    [mistakes, setMistakes] = useState(0),
    [notice, setNotice] = useState("");
  const size = p.groups![0].ids.length,
    removed = solved.flatMap((i) => p.groups![i].ids);
  function check() {
    if (done || selected.length !== size) return;
    const group = matchesCinemaGroup(selected, p.groups!);
    if (group >= 0 && !solved.includes(group)) {
      const next = [...solved, group];
      setSolved(next);
      setSelected([]);
      setNotice("Группа найдена!");
      if (next.length === p.groups!.length) finish(true, mistakes + 1);
    } else {
      const next = mistakes + 1;
      setMistakes(next);
      setNotice(
        "Не все истории относятся к одному из двух жанров. Попробуй иначе.",
      );
      setSelected([]);
      if (next >= 3) finish(false, next);
    }
  }
  return (
    <div className="arcade-groups-board">
      <p className="arcade-board-note">
        {p.groups!.map((g) => g.label).join(" / ")} · по {size} истории
      </p>
      {solved.map((i) => (
        <div key={i} className="arcade-found-group">
          <b>{p.groups![i].label}</b>
          <span>
            {p
              .titles!.filter((f) => p.groups![i].ids.includes(f.id))
              .map((f) => f.title)
              .join(" · ")}
          </span>
        </div>
      ))}
      <div className="arcade-group-grid" role="group" aria-label="Поле связей">
        {p
          .titles!.filter((t) => !removed.includes(t.id))
          .map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={selected.includes(f.id)}
              disabled={
                done || (!selected.includes(f.id) && selected.length === size)
              }
              onClick={() => {
                setNotice("");
                setSelected(
                  selected.includes(f.id)
                    ? selected.filter((id) => id !== f.id)
                    : [...selected, f.id],
                );
              }}
            >
              {f.title}
            </button>
          ))}
      </div>
      {hinted && (
        <p className="arcade-hint">
          В группе «
          {p.groups!.find((_, i) => !solved.includes(i))?.label ||
            p.groups![0].label}
          » есть «
          {p.titles!.find(
            (t) =>
              t.id === p.groups!.find((_, i) => !solved.includes(i))?.ids[0],
          )?.title || p.answer}
          ».
        </p>
      )}
      {!done && (
        <div className="arcade-group-actions">
          <button
            type="button"
            className="outline-btn"
            disabled={!selected.length}
            onClick={() => setSelected([])}
          >
            Снять выбор
          </button>
          <button
            type="button"
            className="primary-btn"
            disabled={selected.length !== size}
            onClick={check}
          >
            Проверить группу · {selected.length}/{size}
          </button>
        </div>
      )}
      <p className="arcade-inline-status" role="status">
        {notice || `Найдено групп: ${solved.length}/2. Ошибки: ${mistakes}/3.`}
      </p>
    </div>
  );
}
