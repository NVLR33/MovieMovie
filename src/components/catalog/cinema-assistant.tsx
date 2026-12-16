"use client";
import { useRef, useState } from "react";
import { ArrowUpRight, Check, Search, Sparkles } from "lucide-react";
import { ASSISTANT_EXAMPLES } from "@/lib/cinema-assistant";
import type { CinemaAssistantResult } from "@/lib/cinema-assistant-server";
import MaterialCover from "../movie/material-cover";
export default function CinemaAssistant({
  open,
  auth,
  signedIn,
  onSaved,
}: {
  open: (id: number) => void;
  auth: () => void;
  signedIn: boolean;
  onSaved?: () => Promise<unknown>;
}) {
  const [text, setText] = useState(""),
    [result, setResult] = useState<CinemaAssistantResult | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const lock = useRef(false);
  const ask = async (value = text) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    setResult(null);
    setText(value);
    try {
      const r = await fetch("/api/cinema-assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "query", text: value }),
          signal: AbortSignal.timeout(20000),
        }),
        data = await r.json();
      if (!r.ok) throw Error(data.error || "Не удалось выполнить запрос");
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось выполнить запрос");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const confirm = async (id: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    // Consume the local button before the request too: a lost response must not invite a replay.
    setResult((current) =>
      current
        ? {
            ...current,
            matches: current.matches.map((m) => ({
              ...m,
              actions: m.actions.filter((a) => a.id !== id),
            })),
          }
        : current,
    );
    try {
      const r = await fetch("/api/cinema-assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "confirm", id }),
          signal: AbortSignal.timeout(25000),
        }),
        data = await r.json();
      if (!r.ok) throw Error(data.error || "Не удалось сохранить");
      setMessage(data.message);
      await onSaved?.();
    } catch (e) {
      setError(
        (e instanceof Error ? e.message : "Нет ответа от сервера") +
          " Проверь карточку фильма перед новым действием.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <section
      className="cinema-assistant"
      aria-label="Кинопомощник moviemovie"
      aria-busy={busy}
    >
      <header>
        <span className="eyebrow">
          <Sparkles size={15} /> КИНОПОМОЩНИК · ТЕКСТОВАЯ ВЕРСИЯ
        </span>
        <h2>Найти. Выбрать. Записать.</h2>
        <p>
          Скажи, какое кино ищешь или что уже посмотрел. Ничего не сохраняем без
          отдельного подтверждения.
        </p>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <label htmlFor="cinema-assistant-query">Твой запрос</label>
        <div className="ca-input">
          <input
            id="cinema-assistant-query"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Найти, выбрать или записать…"
            minLength={2}
            maxLength={800}
            required
            disabled={busy}
          />
          <button className="primary-btn" type="submit" disabled={busy}>
            <Search size={17} />
            {busy ? "Разбираю…" : "Помочь"}
          </button>
        </div>
      </form>
      <div className="ca-examples" aria-label="Примеры запросов">
        {ASSISTANT_EXAMPLES.map((example) => (
          <button
            type="button"
            key={example}
            disabled={busy}
            onClick={() => void ask(example)}
          >
            {example}
          </button>
        ))}
      </div>
      <p className="ca-disclaimer">
        Ищу по названиям, описаниям, жанрам и твоей библиотеке — только в нашем
        каталоге. Без внешних API и языковой модели. Голос, фото и запись
        прошлых дат пока не поддерживаются. Подготовленные действия действуют 10
        минут.
      </p>
      {!signedIn && (
        <button type="button" className="text-link" onClick={auth}>
          Войти для личных подборок и сохранения <ArrowUpRight size={14} />
        </button>
      )}
      {error && (
        <p role="alert" className="ca-error">
          {error}
        </p>
      )}
      <div role="status" aria-live="polite">
        {message && (
          <p className="ca-success">
            <Check size={16} />
            {message}
          </p>
        )}
        {result && <p>{result.message}</p>}
      </div>
      {result && (
        <>
          <ul className="ca-warnings">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <div className="ca-results">
            {result.matches.map(({ film, reasons, actions }) => (
              <article key={film.id}>
                <button
                  type="button"
                  className="ca-poster"
                  aria-label={`Открыть ${film.title}`}
                  onClick={() => open(film.id)}
                >
                  <MaterialCover film={film} preview={false} badges={false} />
                </button>
                <div className="ca-film">
                  <h3>
                    <button type="button" onClick={() => open(film.id)}>
                      {film.title} <ArrowUpRight size={15} />
                    </button>
                  </h3>
                  <p>
                    {film.year} · {film.category}
                    {film.duration > 0 ? ` · ${film.duration} мин` : ""}
                  </p>
                  <ul>
                    {reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                  {actions.find((a) => a.preview)?.preview && (
                    <blockquote>
                      <strong>Черновик отзыва · будет скрыт как спойлер</strong>
                      <p>{actions.find((a) => a.preview)!.preview}</p>
                      <small>
                        Чтобы исправить текст, отредактируй запрос и нажми
                        «Помочь» снова.
                      </small>
                    </blockquote>
                  )}
                  <div className="ca-actions">
                    {actions.map((a) => (
                      <button
                        type="button"
                        className="outline-btn small"
                        key={a.id}
                        disabled={busy}
                        onClick={() => void confirm(a.id)}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
