"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CircleHelp,
  Flag,
  Flame,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { Film } from "@/lib/data";
import type { User } from "../app/app-types";
import {
  arcadeRules,
  buildArcadeSession,
  normalizeCinemaTitle,
  parseArcadeRecords,
  type ArcadePuzzle,
} from "@/lib/cinema-arcade";
import { gameModes } from "@/lib/cinema-practice";
import { GameLobby, PlayNavigation, PracticeDialog } from "./cinema-play";
import { ArcadeBoard, type ArcadeOutcome } from "./arcade-boards";

type Session = {
  mode: string;
  questions: ArcadePuzzle[];
  index: number;
  outcomes: ArcadeOutcome[];
  review: boolean;
  serial: number;
};
const subscribe = (callback: () => void) => {
  window.addEventListener("storage", callback);
  window.addEventListener("arcade-records", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("arcade-records", callback);
  };
};
const readStorage = (key: string) => {
  try {
    return localStorage.getItem(key) || "{}";
  } catch {
    return "{}";
  }
};
export default function CinemaArcade({
  films,
  action,
  user,
  auth,
  go,
}: {
  films: Film[];
  action: (p: Record<string, unknown>, s?: string) => Promise<boolean>;
  user: Pick<User, "id"> | null;
  auth: () => void;
  go: (href: string) => void;
}) {
  const [session, setSession] = useState<Session | null>(null),
    [hinted, setHinted] = useState(false),
    [error, setError] = useState(""),
    [confirmExit, setConfirmExit] = useState(false);
  const [saving, setSaving] = useState(false),
    [saved, setSaved] = useState<"idle" | "saved" | "failed">("idle");
  const busy = useRef(false),
    serial = useRef(0),
    endLock = useRef(false),
    nextButton = useRef<HTMLButtonElement>(null),
    heading = useRef<HTMLHeadingElement>(null),
    exitHeading = useRef<HTMLHeadingElement>(null),
    errorRef = useRef<HTMLParagraphElement>(null);
  const key = `mg_arcade_v2:${user?.id || "guest"}`;
  const rawRecords = useSyncExternalStore(
    subscribe,
    () => readStorage(key),
    () => "{}",
  );
  const records = useMemo(() => parseArcadeRecords(rawRecords), [rawRecords]);
  const dictionary = useMemo(
    () => new Set(films.map((f) => normalizeCinemaTitle(f.title))),
    [films],
  );
  const question = session?.questions[session.index],
    outcome = session?.outcomes[session.index];
  const mode = gameModes.find((m) => m.id === session?.mode);
  const score = session?.outcomes.filter((o) => o.won).length || 0;
  const finished = !!session && session.index === session.questions.length;
  const roundKey = session ? `${session.serial}-${session.index}` : "";
  useEffect(() => {
    if (roundKey) {
      const target = confirmExit ? exitHeading.current : heading.current;
      target?.focus({ preventScroll: true });
      target?.closest("dialog")?.scrollTo({ top: 0 });
    }
  }, [roundKey, confirmExit]);
  useEffect(() => {
    if (outcome && !confirmExit) nextButton.current?.focus();
  }, [outcome, confirmExit]);
  function start(id: string, review?: ArcadePuzzle[]) {
    if (busy.current) return;
    const questions = review || buildArcadeSession(films, id);
    if (!questions.length) {
      setError(
        "Для этого режима недостаточно данных каталога. Нужны подходящие названия, разные годы, оценки или непересекающиеся группы жанров. Попробуй другой режим.",
      );
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    setError("");
    setHinted(false);
    setConfirmExit(false);
    setSaved("idle");
    endLock.current = false;
    setSession({
      mode: id,
      questions,
      index: 0,
      outcomes: [],
      review: !!review,
      serial: ++serial.current,
    });
  }
  function complete(won: boolean, attempts = 1) {
    setSession((current) =>
      !current || current.outcomes[current.index]
        ? current
        : {
            ...current,
            outcomes: [
              ...current.outcomes,
              { won, assisted: hinted, attempts },
            ],
          },
    );
  }
  async function persist(current: Session) {
    if (!user || busy.current || saved === "saved" || current.review) return;
    busy.current = true;
    setSaving(true);
    try {
      const ok = await action(
        {
          action: "game",
          game: current.mode,
          score: current.outcomes.filter((o) => o.won).length,
        },
        "Результат тренировки сохранён",
      );
      setSaved(ok ? "saved" : "failed");
    } catch {
      setSaved("failed");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  function next() {
    if (!session || !outcome || busy.current) return;
    if (session.index + 1 < session.questions.length) {
      setSession({ ...session, index: session.index + 1 });
      setHinted(false);
      return;
    }
    if (endLock.current) return;
    endLock.current = true;
    setSession({ ...session, index: session.questions.length });
    if (!session.review) {
      const points = session.outcomes.filter((o) => o.won).length,
        total = session.questions.length;
      try {
        const latest = parseArcadeRecords(readStorage(key)),
          old = latest[session.mode];
        const better =
          !old ||
          points / total > old.best / old.total ||
          (points / total === old.best / old.total && total > old.total);
        latest[session.mode] = {
          played: Math.min(999999, (old?.played || 0) + 1),
          best: better ? points : old.best,
          total: better ? total : old.total,
        };
        localStorage.setItem(key, JSON.stringify(latest));
        window.dispatchEvent(new Event("arcade-records"));
      } catch {
        /* Device records are optional; a blocked storage must not interrupt a game. */
      }
      void persist(session);
    }
  }
  function close() {
    if (busy.current) return;
    if (confirmExit) {
      setConfirmExit(false);
      return;
    }
    if (session && !finished) {
      setConfirmExit(true);
      return;
    }
    setSession(null);
    setConfirmExit(false);
  }
  const streak = (() => {
    let n = 0;
    for (const answer of [...(session?.outcomes || [])].reverse()) {
      if (!answer.won) break;
      n++;
    }
    return n;
  })();
  const missed =
    session?.questions.filter((_, i) => !session.outcomes[i]?.won) || [];
  return (
    <section className="cinema-games cinema-arcade">
      <PlayNavigation active="games" go={go} />
      {error && (
        <p ref={errorRef} className="practice-error" role="alert" tabIndex={-1}>
          {error}
        </p>
      )}
      <GameLobby start={start} busy={saving} records={records} />
      {session && mode && (
        <PracticeDialog
          close={close}
          busy={saving}
          label={mode.name}
          className="arcade-dialog"
        >
          <div className={`arcade-session arcade-mode-${mode.id}`}>
            <header className="arcade-session-header">
              <div>
                <span className="eyebrow">
                  КИНОРАДАР /{" "}
                  {session.review
                    ? "РАЗБОР ОШИБОК"
                    : arcadeRules[mode.id].mechanic.toLocaleUpperCase()}
                </span>
                <h2>{mode.name}</h2>
              </div>
              <span className="arcade-session-score">
                <Sparkles size={16} />
                {score} / {session.questions.length}
              </span>
            </header>
            {confirmExit && (
              <section
                className="arcade-exit"
                aria-labelledby="arcade-exit-title"
              >
                <Flag size={38} />
                <h3 id="arcade-exit-title" ref={exitHeading} tabIndex={-1}>
                  Прервём сеанс?
                </h3>
                <p>
                  Незавершённый результат не попадёт в историю. Можно продолжить
                  с этого же задания.
                </p>
                <div>
                  <button
                    className="primary-btn"
                    type="button"
                    autoFocus
                    onClick={() => setConfirmExit(false)}
                  >
                    Продолжить игру
                  </button>
                  <button
                    className="outline-btn"
                    type="button"
                    onClick={() => {
                      setSession(null);
                      setConfirmExit(false);
                    }}
                  >
                    Выйти без сохранения
                  </button>
                </div>
              </section>
            )}
            <div className="arcade-play-content" hidden={confirmExit}>
              {finished ? (
                <section className="arcade-results game-result">
                  <span className="arcade-result-emblem">
                    <Flag size={38} />
                  </span>
                  <span className="eyebrow">
                    {session.review
                      ? "ПОВТОРЕНИЕ — ТОЖЕ КИНОМАГИЯ"
                      : "ТВОЙ ФИНАЛЬНЫЙ КАДР"}
                  </span>
                  <h3 ref={heading} tabIndex={-1}>
                    {score === session.questions.length
                      ? "Чистое попадание."
                      : score > session.questions.length / 2
                        ? "Отличное киночутьё."
                        : "Теперь ты знаешь больше."}
                  </h3>
                  <div className="arcade-result-number">
                    {score}
                    <span> / {session.questions.length}</span>
                  </div>
                  <p>
                    Верных решений: {score}. Без подсказок:{" "}
                    {
                      session.outcomes.filter((o) => o.won && !o.assisted)
                        .length
                    }
                    . Никакой гонки со временем.
                  </p>
                  <div
                    className="arcade-round-receipt"
                    aria-label="Результаты заданий"
                  >
                    {session.outcomes.map((o, i) => (
                      <span
                        key={i}
                        data-won={o.won}
                        title={`${i + 1}: ${o.won ? "верно" : "ошибка"}${o.assisted ? ", с подсказкой" : ""}`}
                      >
                        {o.won ? (
                          <CheckCircle2 size={17} />
                        ) : (
                          <XCircle size={17} />
                        )}
                        <small>
                          {i + 1}
                          {o.assisted ? " · ?" : ""}
                        </small>
                      </span>
                    ))}
                  </div>
                  <p role="status" className="arcade-save-status">
                    {session.review
                      ? "Это разбор: новая запись в историю не создаётся."
                      : !user
                        ? "Войди, чтобы сохранять результаты тренировок в аккаунте."
                        : saved === "saved"
                          ? "Результат сохранён. XP за тренировку не начисляется."
                          : saved === "failed"
                            ? "Результат не сохранён. Можно повторить отправку."
                            : "Сохраняем результат…"}
                  </p>
                  {saved === "failed" && (
                    <button
                      type="button"
                      className="outline-btn"
                      disabled={saving}
                      onClick={() => void persist(session)}
                    >
                      Повторить сохранение
                    </button>
                  )}
                  <div className="arcade-result-actions">
                    {missed.length > 0 && (
                      <button
                        type="button"
                        className="primary-btn"
                        disabled={saving}
                        onClick={() => start(mode.id, missed)}
                      >
                        Разобрать ошибки · {missed.length}
                        <ArrowRight size={17} />
                      </button>
                    )}
                    <button
                      type="button"
                      className={missed.length ? "outline-btn" : "primary-btn"}
                      disabled={saving}
                      onClick={() => start(mode.id)}
                    >
                      <RotateCcw size={17} />
                      Новый сеанс
                    </button>
                    <button
                      type="button"
                      className="text-link"
                      disabled={saving}
                      onClick={() => setSession(null)}
                    >
                      К другим играм
                    </button>
                    {!user && (
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => {
                          setSession(null);
                          auth();
                        }}
                      >
                        Войти в аккаунт
                        <ArrowUpRight size={15} />
                      </button>
                    )}
                  </div>
                  <details className="arcade-review">
                    <summary>Ответы и факты этого сеанса</summary>
                    {session.questions.map((q, i) => (
                      <div key={q.id}>
                        <b>
                          {i + 1}.{" "}
                          {q.kind === "quiz" && q.mode === "story"
                            ? "История без названия"
                            : q.prompt}
                        </b>
                        <p>{q.explanation}</p>
                      </div>
                    ))}
                  </details>
                </section>
              ) : (
                question && (
                  <>
                    <div className="arcade-progress-row">
                      <span>
                        ЗАДАНИЕ {session.index + 1} / {session.questions.length}
                      </span>
                      <span>
                        {streak > 1 ? (
                          <>
                            <Flame size={14} />
                            {streak} подряд
                          </>
                        ) : (
                          "Без таймера · без XP"
                        )}
                      </span>
                    </div>
                    <div
                      className="arcade-progress"
                      aria-label="Прогресс сеанса"
                    >
                      {session.questions.map((_, i) => (
                        <span
                          key={i}
                          data-current={i === session.index || undefined}
                          data-result={
                            session.outcomes[i]
                              ? session.outcomes[i].won
                                ? "won"
                                : "lost"
                              : undefined
                          }
                        />
                      ))}
                    </div>
                    <section className="arcade-question" key={roundKey}>
                      <h3 ref={heading} tabIndex={-1}>
                        {question.mode === "story"
                          ? "Кто скрывается за этой историей?"
                          : question.prompt}
                      </h3>
                      <p className="arcade-instruction">
                        {arcadeRules[mode.id].instruction}
                      </p>
                      {session.questions.length < 5 && (
                        <p className="arcade-short-note">
                          Короткий сеанс: {session.questions.length} разных
                          заданий. Не повторяем их ради количества.
                        </p>
                      )}
                      <ArcadeBoard
                        puzzle={question}
                        done={!!outcome}
                        hinted={hinted}
                        finish={complete}
                        dictionary={dictionary}
                      />
                      {hinted &&
                        question.kind === "quiz" &&
                        question.mode !== "poster" &&
                        question.mode !== "story" && (
                          <p className="arcade-hint">{question.hint}</p>
                        )}
                      {!outcome ? (
                        <div className="arcade-question-tools">
                          <button
                            type="button"
                            disabled={hinted}
                            onClick={() => setHinted(true)}
                          >
                            <CircleHelp size={16} />
                            {hinted
                              ? "Подсказка открыта"
                              : question.mode === "poster"
                                ? "Проявить постер"
                                : question.mode === "story"
                                  ? "Открыть сюжет"
                                  : "Подсказка"}
                          </button>
                          <button
                            type="button"
                            onClick={() => complete(false, 0)}
                          >
                            Не знаю — узнать ответ
                            <ArrowRight size={15} />
                          </button>
                        </div>
                      ) : (
                        <div
                          className={`arcade-feedback ${outcome.won ? "is-correct" : "is-wrong"} game-next`}
                          role="status"
                        >
                          <div>
                            {outcome.won ? (
                              <CheckCircle2 size={23} />
                            ) : (
                              <CircleHelp size={23} />
                            )}
                            <div>
                              <b>
                                {outcome.won
                                  ? "Есть попадание!"
                                  : "Забираем новый факт."}
                                {outcome.assisted ? " · с подсказкой" : ""}
                              </b>
                              <p>{question.explanation}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="primary-btn"
                            ref={nextButton}
                            onClick={next}
                          >
                            {session.index + 1 === session.questions.length
                              ? "Результат"
                              : "Следующий вопрос"}
                            <ArrowRight size={16} />
                          </button>
                        </div>
                      )}
                    </section>
                  </>
                )
              )}
            </div>
          </div>
        </PracticeDialog>
      )}
    </section>
  );
}
