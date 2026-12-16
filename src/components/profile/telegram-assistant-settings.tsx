"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Check, ExternalLink, RefreshCw, Send } from "lucide-react";

type Snapshot = {
  retentionAvailable: boolean;
  streakReminder: boolean;
  ratingAnniversary: boolean;
  socialDiscovery: boolean;
  shareReviews: boolean;
  miniAppUrl: string | null;
  dailyQuiz: boolean;
  available: boolean;
  url: string | null;
  linked: boolean;
  connected: boolean;
  enabled: boolean;
  siteNotifications: boolean;
  friendRatings: boolean;
  shareRatings: boolean;
};
export default function TelegramAssistantSettings() {
  const [data, setData] = useState<Snapshot | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const pending = useRef(false),
    request = useRef<AbortController | null>(null),
    mounted = useRef(false);
  const load = useCallback(async (body?: Record<string, unknown>) => {
    if (pending.current) return;
    pending.current = true;
    const abort = new AbortController();
    request.current = abort;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/telegram", {
        method: body ? "POST" : "GET",
        cache: "no-store",
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
      });
      const value = await response.json();
      if (!response.ok)
        throw new Error(value.error || "Не удалось загрузить настройки бота");
      if (mounted.current && !abort.signal.aborted) {
        setData(value);
        if (body) setNotice("Настройки бота сохранены");
      }
    } catch (e) {
      if (mounted.current && !abort.signal.aborted)
        setError(
          e instanceof Error && e.name === "TimeoutError"
            ? "Сервер отвечает слишком долго. Обнови статус: изменение могло успеть сохраниться."
            : e instanceof Error
              ? e.message
              : "Ошибка соединения",
        );
    } finally {
      if (request.current === abort) {
        pending.current = false;
        if (mounted.current) setBusy(false);
      }
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    const initial = setTimeout(() => void load(), 0);
    const reload = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", reload);
    return () => {
      mounted.current = false;
      clearTimeout(initial);
      request.current?.abort();
      pending.current = false;
      document.removeEventListener("visibilitychange", reload);
    };
  }, [load]);
  return (
    <section
      className="telegram-assistant-settings"
      aria-labelledby="telegram-assistant-title"
      aria-busy={busy}
    >
      <header>
        <span className="eyebrow">
          <Send size={16} /> КИНО В КАРМАНЕ
        </span>
        <h2 id="telegram-assistant-title">Твой Telegram-ассистент</h2>
        <p>
          Отложить историю на вечер — прямо из чата. Важное с сайта — рядом,
          если ты этого хочешь.
        </p>
      </header>
      <div className="telegram-assistant-benefits">
        <span>
          <Send size={18} /> Пришли название → выбери фильм → «Буду смотреть»
        </span>
        <span>
          <Bell size={18} /> Ответы, друзья и рекомендации с колокольчика
        </span>
        <span>
          <Check size={18} /> Твой список и случайный выбор на вечер
        </span>
      </div>
      <p>
        Вход через Telegram и уведомления — разные вещи. Сначала привяжи
        Telegram выше, затем открой бота и нажми «Старт». Бот не создаст второй
        профиль. Уведомления включаются отдельно, старую историю не присылаем.
      </p>
      {error && (
        <p role="alert" className="telegram-assistant-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">Загружаем настройки…</p>}
      {data && (
        <>
          <p className="telegram-assistant-status">
            {!data.available
              ? "Бот ещё не настроен администратором. Настройки появятся после подключения доставки."
              : !data.linked
                ? "Сначала подключи способ входа Telegram выше."
                : !data.connected
                  ? "Telegram привязан. Осталось нажать «Старт» в чате бота."
                  : data.enabled
                    ? "Уведомления включены"
                    : "Уведомления на паузе. Поиск и список доступны в боте."}
          </p>
          {data.available && data.linked && data.url && (
            <a
              className="primary-btn"
              href={data.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Открыть бота <ExternalLink size={16} />
            </a>
          )}
          {data.miniAppUrl && data.linked && (
            <a
              className="outline-btn"
              href={data.miniAppUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Открыть Mini App <ExternalLink size={16} />
            </a>
          )}
          {data.connected && (
            <fieldset disabled={busy || !data.available}>
              <legend>Что разрешить ассистенту</legend>
              <p>
                Умные напоминания — отдельная подписка: максимум одно в день и
                три за семь дней, только с 09:00 до 22:00 по часовому поясу
                квиза. Эти лимиты не относятся к ответам на команды и другим
                подпискам.
              </p>
              {(
                [
                  [
                    "enabled",
                    "Получать уведомления в Telegram",
                    "Общий выключатель. Только новые события; сайт продолжит хранить уведомления как раньше.",
                  ],
                  [
                    "siteNotifications",
                    "Дублировать колокольчик сайта",
                    "Ответы на комментарии, заявки, рекомендации и другие уведомления. Не личные переписки.",
                  ],
                  [
                    "friendRatings",
                    "Присылать новые оценки друзей",
                    "Только принятые друзья, которые разрешили делиться оценками.",
                  ],
                  ...(data.retentionAvailable
                    ? [
                        [
                          "streakReminder",
                          "Напоминать о стрике просмотров",
                          "Реальные дни просмотров UTC. Оценка или клик стрик не продлевают.",
                        ],
                        [
                          "ratingAnniversary",
                          "Годовщины моих 10/10",
                          "Только известные даты оценок: старым оценкам даты не приписываем.",
                        ],
                        [
                          "socialDiscovery",
                          "Комментарии друзей с близкими оценками",
                          "От 10 общих оценок, сходство от 85%. Только после согласия обоих.",
                        ],
                        [
                          "shareReviews",
                          "Разрешить друзьям пуши о моих новых комментариях",
                          "Сравнение оценок и ссылка, без текста комментария/спойлеров. Также нужно разрешить делиться оценками.",
                        ],
                      ] as const
                    : []),
                  [
                    "shareRatings",
                    "Делиться моими новыми оценками с друзьями",
                    "Отдельное согласие: первая оценка появится в уведомлениях друзей на сайте и у подписанных на бота. Правки и старая история не рассылаются.",
                  ],
                ] as const
              ).map(([key, label, description]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={data[key]}
                    onChange={(e) =>
                      void load({
                        action: "preference",
                        key,
                        value: e.target.checked,
                      })
                    }
                  />
                  <span>
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                </label>
              ))}
              {data.miniAppUrl && (
                <label>
                  <input
                    type="checkbox"
                    checked={data.dailyQuiz}
                    onChange={(e) =>
                      void load({
                        action: "preference",
                        key: "dailyQuiz",
                        value: e.target.checked,
                      })
                    }
                  />
                  <span>
                    <strong>Ежедневный квиз в Telegram</strong>
                    <small>
                      Одна общая попытка в чате и Mini App. Время и часовой пояс
                      настраиваются в приложении.
                    </small>
                  </span>
                </label>
              )}
            </fieldset>
          )}
          <p className="telegram-assistant-footnote">
            Личные сообщения не пересылаются. Бот не запрашивает пароль и коды
            входа. Прочитанное на сайте до отправки пропускается. Команды:
            /help, /watchlist, /random, /settings, /stop, /disconnect.
            Отключение не удаляет способ входа Telegram; уже отправленное
            сообщение отозвать нельзя.
          </p>
          {data.connected && (
            <button
              type="button"
              className="outline-btn"
              disabled={busy}
              onClick={() => void load({ action: "disconnect" })}
            >
              Отключить уведомления и публикацию оценок
            </button>
          )}
        </>
      )}
      <button
        type="button"
        className="outline-btn"
        disabled={busy}
        onClick={() => void load()}
      >
        <RefreshCw size={15} /> Обновить статус бота
      </button>
    </section>
  );
}
