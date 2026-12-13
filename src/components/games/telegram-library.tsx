"use client";
import { useEffect, useMemo, useState, useRef } from "react";
import Image from "next/image";
import type { Film } from "@/lib/data";
import type { miniLibrary } from "@/lib/telegram-library-server";
type Library = Awaited<ReturnType<typeof miniLibrary>>;
type Call = <T>(body: Record<string, unknown>) => Promise<T>;
export default function TelegramLibrary({
  call,
  onUpdated,
  open,
}: {
  call: Call;
  onUpdated: () => Promise<unknown>;
  open: (url: string) => void;
}) {
  const [films, setFilms] = useState<Film[]>([]),
    [library, setLibrary] = useState<Library | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [genre, setGenre] = useState(""),
    [year, setYear] = useState(""),
    [limit, setLimit] = useState(24),
    [selected, setSelected] = useState<Film | null>(null),
    [rating, setRating] = useState("8"),
    [status, setStatus] = useState("");
  const pending = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    Promise.all([
      call<{ films: Film[] }>({ action: "catalogue" }),
      call<Library>({ action: "library" }),
    ])
      .then(([catalogue, own]) => {
        if (mounted.current) {
          setFilms(catalogue.films);
          setLibrary(own);
        }
      })
      .catch(() => {
        if (mounted.current)
          setError("Не удалось загрузить кино. Открой раздел заново.");
      });
    return () => {
      mounted.current = false;
    };
  }, [call]);
  const genres = useMemo(
    () =>
      [
        ...new Set(
          films.flatMap((f) =>
            f.genre
              .split(",")
              .map((g) => g.trim())
              .filter(Boolean),
          ),
        ),
      ].sort(),
    [films],
  );
  const years = useMemo(
    () => [...new Set(films.map((f) => f.year))].sort((a, b) => b - a),
    [films],
  );
  const shown = useMemo(
    () =>
      films.filter(
        (f) =>
          (!query.trim() ||
            `${f.title} ${f.originalTitle || ""} ${f.director || ""}`
              .toLocaleLowerCase()
              .includes(query.trim().toLocaleLowerCase())) &&
          (!genre ||
            f.genre
              .split(",")
              .map((g) => g.trim())
              .includes(genre)) &&
          (!year || f.year === Number(year)) &&
          (filter === "all" ||
            (filter === "bookmarks"
              ? library?.bookmarks
              : filter === "favorites"
                ? library?.favorites
                : library?.watches
            )?.includes(f.id)),
      ),
    [films, query, genre, year, filter, library],
  );
  const mutate = async (
    command: string,
    extra: Record<string, unknown> = {},
  ) => {
    if (pending.current || !selected) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const result = await call<{ library: Library }>({
        action: "film-action",
        command,
        movieId: selected.id,
        ...extra,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (mounted.current) {
        setLibrary(result.library);
        setStatus("Сохранено в общем профиле сайта.");
      }
      await onUpdated();
    } catch (e) {
      if (mounted.current)
        setError(e instanceof Error ? e.message : "Не удалось сохранить");
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <section className="tma-panel tma-library">
      <span className="tma-kicker">МОЁ КИНО · ОБЩАЯ ИСТОРИЯ</span>
      <h2>Кино под рукой</h2>
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      {!library && !error && (
        <p role="status">Загружаем каталог и твои списки…</p>
      )}
      {selected && library ? (
        <article className="tma-film-detail">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setSelected(null);
              setStatus("");
              setError("");
            }}
          >
            ← К каталогу
          </button>
          {selected.poster && (
            <Image
              unoptimized
              src={selected.poster}
              alt=""
              width={180}
              height={270}
            />
          )}
          <h3>{selected.title}</h3>
          <p>{selected.originalTitle}</p>
          <p>
            {selected.year} · {selected.category} · {selected.duration} мин ·{" "}
            {selected.ageRating || "Возраст не указан"}
          </p>
          <p>{selected.genre}</p>
          <p>Режиссёр: {selected.director || "Не указан"}</p>
          <p>{selected.description}</p>
          <div className="tma-actions">
            <button
              type="button"
              disabled={busy || library.watches.includes(selected.id)}
              onClick={() =>
                void mutate("bookmark", {
                  saved: !library.bookmarks.includes(selected.id),
                })
              }
            >
              {library.bookmarks.includes(selected.id)
                ? "Убрать из «Буду смотреть»"
                : "Буду смотреть"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void mutate(
                  library.favorites.includes(selected.id)
                    ? "unfavorite"
                    : "favorite",
                )
              }
            >
              {library.favorites.includes(selected.id)
                ? "Убрать из избранного"
                : "В избранное"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void mutate(
                  library.watches.includes(selected.id) ? "unwatch" : "watch",
                )
              }
            >
              {library.watches.includes(selected.id)
                ? "Снять отметку просмотра"
                : "Посмотрел"}
            </button>
          </div>
          <p>
            Моя оценка:{" "}
            {library.ratings.find((r) => r.movieId === selected.id)?.value ??
              "пока нет"}
            . Первое сохранение и награды общие с сайтом; повторная оценка не
            даёт дополнительные XP.
          </p>
          <label>
            Оценка
            <select
              aria-label="Моя оценка"
              value={rating}
              disabled={busy}
              onChange={(e) => setRating(e.target.value)}
            >
              {Array.from({ length: 20 }, (_, i) => (i + 1) / 2).map((n) => (
                <option key={n} value={n}>
                  {n}/10
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => void mutate("rate", { value: Number(rating) })}
          >
            Сохранить оценку
          </button>{" "}
          <button type="button" onClick={() => open(`/movie/${selected.id}`)}>
            Полная карточка на сайте ↗
          </button>
        </article>
      ) : (
        <>
          <div className="tma-library-filters">
            <label>
              Поиск
              <input
                type="search"
                aria-label="Поиск кино"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(24);
                }}
                placeholder="Название или режиссёр"
              />
            </label>
            <label>
              Мои списки
              <select
                aria-label="Мои списки"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setLimit(24);
                }}
              >
                <option value="all">Весь каталог</option>
                <option value="bookmarks">Буду смотреть</option>
                <option value="favorites">Избранное</option>
                <option value="watches">Посмотрел</option>
              </select>
            </label>
            <label>
              Жанр
              <select
                aria-label="Жанр кино"
                value={genre}
                onChange={(e) => {
                  setGenre(e.target.value);
                  setLimit(24);
                }}
              >
                <option value="">Все жанры</option>
                {genres.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label>
              Год
              <select
                aria-label="Год кино"
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                  setLimit(24);
                }}
              >
                <option value="">Все годы</option>
                {years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
          </div>
          <p aria-live="polite">Найдено: {shown.length}</p>
          <div className="tma-film-grid">
            {shown.slice(0, limit).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setSelected(f);
                  setRating(
                    String(
                      Math.round(
                        (library?.ratings.find((r) => r.movieId === f.id)
                          ?.value || 8) * 2,
                      ) / 2,
                    ),
                  );
                  setStatus("");
                }}
              >
                {f.poster && (
                  <Image
                    unoptimized
                    src={f.poster}
                    width={180}
                    height={270}
                    alt=""
                    loading="lazy"
                  />
                )}
                <strong>{f.title}</strong>
                <span>
                  {f.year} · {f.category}
                </span>
                {library?.bookmarks.includes(f.id) && <small>В списке</small>}
              </button>
            ))}
          </div>
          {shown.length > limit && (
            <button type="button" onClick={() => setLimit((n) => n + 24)}>
              Показать ещё
            </button>
          )}
        </>
      )}
    </section>
  );
}
