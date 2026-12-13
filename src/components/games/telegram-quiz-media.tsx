"use client";
import { useEffect, useState } from "react";
type Media = { id: number; title: string; theme: string; enabled: boolean };
export default function TelegramQuizMedia({
  call,
}: {
  call: <T>(body: Record<string, unknown>) => Promise<T>;
}) {
  const [media, setMedia] = useState<Media[]>([]),
    [movieId, setMovieId] = useState(""),
    [url, setUrl] = useState(""),
    [alt, setAlt] = useState(""),
    [rights, setRights] = useState(""),
    [theme, setTheme] = useState("Кино по кадрам"),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    call<{ media: Media[] }>({ action: "quiz-media-list" })
      .then((v) => {
        if (active) setMedia(v.media);
      })
      .catch(() => {
        if (active) setMessage("Медиатека недоступна. Проверь миграцию.");
      });
    return () => {
      active = false;
    };
  }, [call]);
  const change = async (body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await call(body);
      setMedia(
        (await call<{ media: Media[] }>({ action: "quiz-media-list" })).media,
      );
      setMessage(
        "Медиатека обновлена. Изменения используются в новых вопросах, сохранённые матчи не меняются.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="tma-media-admin">
      <p>
        Только проверенные кадры с разрешением на использование. Постер не
        выдаём за кадр. Публичный URL не должен содержать приватные ключи.
        Вопросы без изображений продолжают работать, пока медиатека пуста.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void change({
            action: "quiz-media-save",
            movieId: Number(movieId),
            url,
            alt,
            rights,
            theme,
            rightsConfirmed: confirmed,
          });
        }}
      >
        <label>
          ID фильма
          <input
            required
            type="number"
            min="1"
            value={movieId}
            onChange={(e) => setMovieId(e.target.value)}
          />
        </label>
        <label>
          HTTPS URL кадра
          <input
            required
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        <label>
          Доступное описание без названия фильма
          <input
            required
            minLength={10}
            maxLength={300}
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
          />
        </label>
        <label>
          Тематическая подборка
          <input
            required
            maxLength={80}
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
          />
        </label>
        <label>
          Источник и основание использования
          <input
            required
            minLength={10}
            maxLength={1000}
            value={rights}
            onChange={(e) => setRights(e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            required
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />{" "}
          Я проверил права, правильность кадра и доступное описание
        </label>
        <button type="submit" disabled={busy}>
          Добавить проверенный кадр
        </button>
      </form>
      {message && <p role="status">{message}</p>}
      <ul>
        {media.map((m) => (
          <li key={m.id}>
            {m.title} · {m.theme} · {m.enabled ? "Включён" : "Отключён"}{" "}
            {m.enabled && (
              <button
                disabled={busy}
                type="button"
                onClick={() =>
                  void change({ action: "quiz-media-disable", id: m.id })
                }
              >
                Отключить кадр {m.id}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
