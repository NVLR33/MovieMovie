"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  lazy,
  Suspense,
} from "react";
import Script from "next/script";
import Image from "next/image";
import ClearNotifications from "@/components/notifications/clear-notifications";
import {
  Bell,
  Gamepad2,
  LibraryBig,
  Swords,
  Sparkles,
  Settings2,
  ArrowUpRight,
  RefreshCw,
  Check,
  Send,
} from "lucide-react";
import { noticeHref } from "@/lib/notifications";
import { copyText } from "@/lib/browser-preferences";
import type { Film } from "@/lib/data";
import type {
  dailySnapshot,
  createDuel,
  duelHistory,
} from "@/lib/telegram-quiz-server";
const MediaAdmin = lazy(() => import("./telegram-quiz-media"));
const Library = lazy(() => import("./telegram-library"));
const Arcade = lazy(() => import("./cinema-arcade"));
type Daily = Awaited<ReturnType<typeof dailySnapshot>>;
type Duel = Awaited<ReturnType<typeof createDuel>>;
type Settings = {
  connected: boolean;
  enabled: boolean;
  siteNotifications: boolean;
  retentionAvailable: boolean;
  streakReminder: boolean;
  ratingAnniversary: boolean;
  socialDiscovery: boolean;
  shareReviews: boolean;
  friendRatings: boolean;
  shareRatings: boolean;
  dailyQuiz: boolean;
  quizTimezone: string;
  quizHour: number;
  url: string | null;
  available: boolean;
  linked: boolean;
};
type Boot = {
  user: { id: number; username: string; xp: number; isAdmin?: boolean };
  notices: {
    id: number;
    message: string;
    link: string | null;
    read: boolean;
    createdAt: string;
  }[];
  settings: Settings;
  duels: { id: string; phase: string }[];
};
type WebApp = {
  initData: string;
  colorScheme: "dark" | "light";
  ready: () => void;
  expand: () => void;
  openLink: (url: string) => void;
  openTelegramLink: (url: string) => void;
  onEvent: (name: string, cb: () => void) => void;
  offEvent: (name: string, cb: () => void) => void;
  BackButton: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  contentSafeAreaInset?: { top: number; bottom: number };
};
declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}
const tabs = [
  ["notices", "Входящие", Bell],
  ["library", "Моё кино", LibraryBig],
  ["daily", "Вопрос дня", Sparkles],
  ["duels", "Дуэль", Swords],
  ["arcade", "Аркада", Gamepad2],
  ["settings", "Настройки", Settings2],
] as const;
export default function TelegramMiniApp() {
  const [sdk, setSdk] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [boot, setBoot] = useState<Boot | null>(null),
    [tab, setTab] = useState<string>("notices"),
    [busy, setBusy] = useState(false),
    [daily, setDaily] = useState<Daily | null>(null),
    [duel, setDuel] = useState<Duel | null>(null),
    [films, setFilms] = useState<Film[] | null>(null),
    [now, setNow] = useState(0),
    [clockOffset, setClockOffset] = useState(0),
    [zone, setZone] = useState("Europe/Moscow"),
    [hour, setHour] = useState(9),
    [duelMeta, setDuelMeta] = useState<Awaited<
      ReturnType<typeof duelHistory>
    > | null>(null),
    [opponent, setOpponent] = useState(""),
    [topic, setTopic] = useState("mixed");
  const token = useRef(""),
    pending = useRef(false),
    tg = useRef<WebApp | null>(null),
    authenticated = useRef(false);
  const call = useCallback(
    async <T,>(body: Record<string, unknown>): Promise<T> => {
      const response = await fetch("/api/telegram/mini", {
        method: "POST",
        cache: "no-store",
        headers: {
          "content-type": "application/json",
          ...(token.current
            ? { authorization: `Bearer ${token.current}` }
            : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
      const value = await response.json();
      if (!response.ok)
        throw new Error(
          value.error ||
            "Не удалось выполнить действие. Обнови состояние перед повтором.",
        );
      return value;
    },
    [],
  );
  const refresh = useCallback(async () => {
    const b = await call<Boot>({ action: "bootstrap" });
    setBoot(b);
    setZone(b.settings.quizTimezone);
    setHour(b.settings.quizHour);
    return b;
  }, [call]);
  const run = async (task: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка соединения");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const updateDuel = useCallback((value: Duel) => {
    const clientNow = Date.now();
    setClockOffset(value.serverNow - clientNow);
    setNow(clientNow);
    setDuel(value);
  }, []);
  useEffect(() => {
    if (!sdk) return;
    const app = window.Telegram?.WebApp;
    if (!app?.initData) return;
    let active = true;
    tg.current = app;
    app.ready();
    app.expand();
    const theme = () => {
      document.documentElement.dataset.theme =
        app.colorScheme === "light" ? "light" : "dark";
      document.documentElement.style.setProperty(
        "--tma-safe-top",
        `${app.contentSafeAreaInset?.top || 0}px`,
      );
      document.documentElement.style.setProperty(
        "--tma-safe-bottom",
        `${app.contentSafeAreaInset?.bottom || 0}px`,
      );
    };
    theme();
    app.onEvent("themeChanged", theme);
    app.onEvent("contentSafeAreaChanged", theme);
    const init = async () => {
      try {
        const auth = await call<{
          token: string;
          startDuel: string | null;
          startDaily?: boolean;
        }>({
          action: "authenticate",
          initData: app.initData,
        });
        if (!active) return;
        history.replaceState(history.state, "", location.pathname);
        token.current = auth.token;
        authenticated.current = true;
        const b = await call<Boot>({ action: "bootstrap" });
        if (!active) return;
        setBoot(b);
        setZone(b.settings.quizTimezone);
        setHour(b.settings.quizHour);
        if (auth.startDaily) {
          const question = await call<Daily>({ action: "daily" });
          if (active) {
            setDaily(question);
            setTab("daily");
          }
        }
        if (auth.startDuel) {
          const match = await call<Duel>({
            action: "duel-join",
            duelId: auth.startDuel,
          });
          if (active) {
            updateDuel(match);
            setTab("duels");
          }
        }
      } catch (e) {
        if (active)
          setError(e instanceof Error ? e.message : "Не удалось войти");
      }
    };
    void init();
    return () => {
      active = false;
      token.current = "";
      authenticated.current = false;
      app.offEvent("themeChanged", theme);
      app.offEvent("contentSafeAreaChanged", theme);
    };
  }, [sdk, call, updateDuel]);
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (!authenticated.current)
        setError(
          (current) =>
            current ||
            "Открой приложение кнопкой в боте Telegram. Если оно уже открыто там — проверь соединение и запусти заново.",
        );
    }, 12000);
    return () => clearTimeout(timeout);
  }, []);
  useEffect(() => {
    const app = tg.current;
    if (!app) return;
    const back = () => {
      const modal = document.querySelector("dialog[open]");
      if (modal) {
        modal.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            bubbles: true,
            cancelable: true,
          }),
        );
        return;
      }
      setTab("notices");
    };
    if (tab === "notices") app.BackButton.hide();
    else app.BackButton.show();
    app.BackButton.onClick(back);
    return () => app.BackButton.offClick(back);
  }, [tab, boot?.user.id]);
  const userId = boot?.user.id,
    duelId = duel?.id,
    duelPhase = duel?.phase;
  useEffect(() => {
    if (!userId || tab !== "notices") return;
    let active = true,
      loading = false;
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible" || pending.current || loading)
        return;
      loading = true;
      try {
        const b = await call<Boot>({ action: "bootstrap" });
        if (active && !pending.current) setBoot(b);
      } catch {
        /* Manual refresh keeps a visible recovery path. */
      } finally {
        loading = false;
      }
    }, 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [userId, tab, call]);
  useEffect(() => {
    if (
      !duelId ||
      tab !== "duels" ||
      ["finished", "cancelled"].includes(duelPhase || "")
    )
      return;
    let active = true,
      loading = false;
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible" || pending.current || loading)
        return;
      loading = true;
      try {
        const value = await call<Duel>({
          action: "duel-read",
          duelId,
        });
        if (active && !pending.current) updateDuel(value);
      } catch (e) {
        if (active)
          setError(
            e instanceof Error ? e.message : "Не удалось обновить дуэль",
          );
      } finally {
        loading = false;
      }
    }, 2000);
    const ticker = setInterval(() => setNow(Date.now()), 250);
    return () => {
      active = false;
      clearInterval(id);
      clearInterval(ticker);
    };
  }, [duelId, duelPhase, tab, call, updateDuel]);
  // Fetch exactly at common round boundaries, rather than losing up to a polling interval.
  useEffect(() => {
    if (!duel || duel.phase !== "playing") return;
    const boundary = duel.round < 0 ? duel.startsAt : duel.roundEndsAt;
    if (boundary === null) return;
    let active = true;
    const timer = setTimeout(
      async () => {
        if (document.visibilityState !== "visible" || pending.current) return;
        try {
          const fresh = await call<Duel>({
            action: "duel-read",
            duelId: duel.id,
          });
          if (active && !pending.current) updateDuel(fresh);
        } catch {
          /* Normal polling/manual refresh remains available. */
        }
      },
      Math.max(30, boundary - Date.now() - clockOffset + 30),
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [duel, clockOffset, call, updateDuel]);
  const open = (href: string) => {
    const safe = noticeHref(href);
    if (!safe) return;
    const url = location.origin + safe;
    if (tg.current) tg.current.openLink(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  };
  const select = (value: string) =>
    void run(async () => {
      setTab(value);
      if (value === "duels")
        setDuelMeta(await call({ action: "duel-history" }));
      if (value === "daily") {
        setDaily(await call<Daily>({ action: "daily" }));
        await refresh();
      }
      if (value === "arcade" && !films)
        setFilms(
          (await call<{ films: Film[] }>({ action: "catalogue" })).films,
        );
    });
  const command = (action: string) =>
    void run(async () => {
      updateDuel(
        await call<Duel>({ action: `duel-${action}`, duelId: duel?.id }),
      );
    });
  const preference = (key: string, value: boolean) =>
    void run(async () => {
      const s = await call<Settings>({
        action: "settings",
        change: { action: "preference", key, value },
      });
      setBoot((b) => (b ? { ...b, settings: s } : b));
      setNotice("Настройки сохранены");
    });
  return (
    <main className="tma-app">
      <Script
        src="https://telegram.org/js/telegram-web-app.js"
        strategy="afterInteractive"
        onReady={() => setSdk(true)}
        onError={() =>
          setError(
            "Не удалось загрузить Telegram SDK. Проверь соединение и открой приложение заново.",
          )
        }
      />
      <header className="tma-header">
        <div>
          <span className="tma-kicker">moviemovie · MINI APP</span>
          <h1>Кинокарман</h1>
        </div>
        <button
          type="button"
          onClick={() => open("/")}
          aria-label="Открыть сайт"
        >
          <ArrowUpRight size={22} />
        </button>
      </header>
      {!boot ? (
        <section className="tma-welcome">
          <Send size={40} />
          <h2>Твой профиль. Теперь в Telegram.</h2>
          <p>
            Уведомления, вопрос дня и вся киноаркада — без второго аккаунта.
          </p>
          <p role="status">{error || "Подтверждаем запуск через Telegram…"}</p>
          <button
            type="button"
            onClick={() => open("/profile?section=security")}
          >
            Привязать Telegram на сайте
          </button>
          <p className="tma-muted">
            Приложение не запрашивает пароль или коды. Уже привязал Telegram?
            Закрой окно и снова открой его кнопкой бота.
          </p>
        </section>
      ) : (
        <>
          <section className="tma-profile">
            <div>
              <span>НА СВЯЗИ</span>
              <strong>{boot.user.username}</strong>
            </div>
            <b>
              {boot.user.xp} <small>XP · общий профиль</small>
            </b>
          </section>
          <nav aria-label="Разделы Mini App" className="tma-tabs">
            {tabs.map(([id, label, Icon]) => (
              <button
                type="button"
                key={id}
                aria-pressed={tab === id}
                disabled={busy}
                onClick={() => select(id)}
              >
                <Icon size={19} />
                {label}
              </button>
            ))}
          </nav>
          {error && (
            <p role="alert" className="tma-feedback">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="tma-feedback">
              {notice}
            </p>
          )}
          <div aria-busy={busy}>
            {tab === "notices" && (
              <section className="tma-panel">
                <div className="tma-title">
                  <div>
                    <span className="tma-kicker">ВАЖНОЕ РЯДОМ</span>
                    <h2>Твой кинопульс</h2>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label="Обновить уведомления"
                    onClick={() =>
                      void run(async () => {
                        await refresh();
                      })
                    }
                  >
                    <RefreshCw size={19} />
                  </button>
                </div>
                <p>
                  Те же уведомления, что на сайте. Прочитанное синхронизируется.
                </p>
                <ClearNotifications
                  disabled={busy || !boot.notices.length}
                  onClear={async () => {
                    if (pending.current) return false;
                    let ok = false;
                    await run(async () => {
                      await call({ action: "notices-clear", confirmed: true });
                      await refresh();
                      ok = true;
                    });
                    return ok;
                  }}
                />
                {boot.notices.length ? (
                  <ul className="tma-notices">
                    {boot.notices.map((n) => (
                      <li key={n.id} className={n.read ? "is-read" : ""}>
                        <Bell size={19} />
                        <div>
                          <p>{n.message}</p>
                          <time dateTime={n.createdAt}>
                            {new Date(n.createdAt).toLocaleString("ru-RU")}
                          </time>
                          <div className="tma-actions">
                            {noticeHref(n.link) && (
                              <button
                                type="button"
                                onClick={() => open(n.link!)}
                              >
                                Открыть на сайте <ArrowUpRight size={14} />
                              </button>
                            )}
                            {!n.read && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void run(async () => {
                                    await call({
                                      action: "notice-read",
                                      id: n.id,
                                    });
                                    await refresh();
                                  })
                                }
                              >
                                <Check size={15} /> Прочитано
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="tma-empty">
                    Пока тихо. Ответы, друзья и рекомендации появятся здесь.
                  </div>
                )}
              </section>
            )}
            {tab === "daily" && (
              <section className="tma-panel tma-daily">
                <span className="tma-kicker">ОДИН ВОПРОС · ОДНА ПОПЫТКА</span>
                <h2>Кино на сегодня</h2>
                <p>
                  Верный ответ — <strong>+15 XP</strong> в общий профиль. Новый
                  вопрос в 00:00 UTC. Ответ в чате и здесь — одна общая попытка.
                </p>
                {daily ? (
                  <>
                    <span className="tma-date">{daily.day}</span>
                    <h3>{daily.question.prompt}</h3>
                    {daily.question.image && (
                      <figure className="tma-quiz-frame">
                        <Image
                          unoptimized
                          src={daily.question.image.url}
                          alt={daily.question.image.alt}
                          width={720}
                          height={405}
                        />
                        <figcaption>
                          {daily.question.image.theme} ·{" "}
                          {daily.question.image.alt}
                        </figcaption>
                      </figure>
                    )}
                    <div className="tma-options">
                      {daily.question.options.map((option, i) => (
                        <button
                          type="button"
                          key={i}
                          disabled={busy || !!daily.attempt}
                          aria-pressed={daily.attempt?.choice === i}
                          className={
                            daily.attempt?.correctIndex === i
                              ? "is-correct"
                              : ""
                          }
                          onClick={() =>
                            void run(async () => {
                              setDaily(
                                await call<Daily>({
                                  action: "daily-answer",
                                  day: daily.day,
                                  choice: i,
                                }),
                              );
                              await refresh();
                            })
                          }
                        >
                          <span>{i + 1}</span>
                          {option}
                        </button>
                      ))}
                    </div>
                    {daily.attempt && (
                      <div role="status" className="tma-result">
                        <h3>
                          {daily.attempt.correct
                            ? "Точное попадание!"
                            : "Сегодня кино оказалось хитрее"}
                        </h3>
                        <p>{daily.attempt.explanation}</p>
                        <strong>
                          +{daily.attempt.xp} XP · результат сохранён
                        </strong>
                      </div>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => select("daily")}
                  >
                    Загрузить вопрос
                  </button>
                )}
              </section>
            )}
            {tab === "duels" && (
              <section className="tma-panel">
                <span className="tma-kicker">ОДНИ ВОПРОСЫ · ОБЩИЙ СТАРТ</span>
                <h2>Кто знает кино лучше?</h2>
                <p>
                  Пять раундов по 20 секунд. Сначала считаем верные ответы, при
                  равенстве — серверное время верных ответов. В дуэли нет XP:
                  играем ради результата, не накрутки.
                </p>
                {!duel ? (
                  <>
                    <div className="tma-library-filters">
                      <label>
                        Кого пригласить
                        <select
                          aria-label="Друг для дуэли"
                          value={opponent}
                          onChange={(e) => setOpponent(e.target.value)}
                        >
                          <option value="">Приглашение по ссылке</option>
                          {duelMeta?.friends.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.username}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Тема матча
                        <select
                          aria-label="Тема дуэли"
                          value={topic}
                          onChange={(e) => setTopic(e.target.value)}
                        >
                          <option value="mixed">Смешанный квиз</option>
                          <option value="frames">
                            Пять кадров из медиатеки
                          </option>
                          {duelMeta?.themes.map((t) => (
                            <option key={t.name} value={`theme:${t.name}`}>
                              {t.name} · {t.count} кадров
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <p className="tma-muted">
                      При выборе друга появится уведомление на сайте и в боте,
                      если у него включена доставка. Для кадров нужно минимум
                      пять проверенных материалов.
                    </p>
                    <button
                      type="button"
                      className="tma-primary"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          updateDuel(
                            await call<Duel>({
                              action: "duel-create",
                              ...(opponent
                                ? { friendId: Number(opponent) }
                                : {}),
                              topic,
                            }),
                          );
                          await refresh();
                        })
                      }
                    >
                      <Swords size={18} /> Вызвать друга
                    </button>
                    {duelMeta && (
                      <div className="tma-recent">
                        <h3>История матчей</h3>
                        {duelMeta.history.length ? (
                          duelMeta.history.map((h) => (
                            <button
                              key={h.id}
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void run(async () =>
                                  updateDuel(
                                    await call<Duel>({
                                      action: "duel-read",
                                      duelId: h.id,
                                    }),
                                  ),
                                )
                              }
                            >
                              {h.hostName} / {h.guestName || "Ждём друга"} ·{" "}
                              {h.myScore}:{h.opponentScore} ·{" "}
                              {h.phase === "cancelled"
                                ? "Отменён"
                                : "Открыть результат / матч"}
                            </button>
                          ))
                        ) : (
                          <p>Матчей пока нет.</p>
                        )}
                      </div>
                    )}
                    {boot.duels.length > 0 && (
                      <div className="tma-recent">
                        <h3>Вернуться к матчу</h3>
                        {boot.duels.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() =>
                              void run(async () =>
                                updateDuel(
                                  await call<Duel>({
                                    action: "duel-read",
                                    duelId: d.id,
                                  }),
                                ),
                              )
                            }
                          >
                            {d.phase === "waiting"
                              ? "Ожидание друга"
                              : "Открыть дуэль"}{" "}
                            · {d.id.slice(0, 8)}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="tma-versus">
                      {duel.players.map((p) => (
                        <div key={p.id}>
                          <strong>{p.name}</strong>
                          <span>
                            {duel.phase === "finished"
                              ? `${p.score}/5 · ${((p.timeMs || 0) / 1000).toFixed(1)} с`
                              : duel.phase === "playing"
                                ? `Ответов: ${p.answered}/5`
                                : p.ready
                                  ? "Готов"
                                  : `Ответов: ${p.answered}`}
                          </span>
                        </div>
                      ))}
                      {duel.players.length === 1 && (
                        <div>
                          <strong>Твой друг</strong>
                          <span>Ждём по приглашению</span>
                        </div>
                      )}
                    </div>
                    {duel.phase === "waiting" && (
                      <>
                        <div className="tma-actions">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                if (!(await copyText(duel.shareUrl)))
                                  throw new Error(
                                    "Не удалось скопировать. Используй «Отправить другу».",
                                  );
                                setNotice("Приглашение скопировано");
                              })
                            }
                          >
                            Скопировать ссылку
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              tg.current?.openTelegramLink(
                                `https://t.me/share/url?${new URLSearchParams({ url: duel.shareUrl, text: "Пять вопросов о кино. Сыграем в дуэль?" })}`,
                              )
                            }
                          >
                            Отправить другу
                          </button>
                        </div>
                        <p className="tma-muted">
                          Войти может один принятый друг с привязанным Telegram.
                          Приглашение действует час. Старт — когда оба нажмут
                          «Готов».
                        </p>
                        <button
                          type="button"
                          className="tma-primary"
                          disabled={
                            busy ||
                            duel.players.find((p) => p.id === boot.user.id)
                              ?.ready
                          }
                          onClick={() => command("ready")}
                        >
                          Я готов
                        </button>
                        {duel.hostId === boot.user.id && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => command("cancel")}
                          >
                            Отменить приглашение
                          </button>
                        )}
                      </>
                    )}
                    {duel.phase === "playing" && (
                      <>
                        {duel.round < 0 ? (
                          <h3>
                            Общий старт через{" "}
                            {Math.max(
                              0,
                              Math.ceil(
                                ((duel.startsAt || 0) - now - clockOffset) /
                                  1000,
                              ),
                            )}
                            …
                          </h3>
                        ) : (
                          <>
                            <p className="tma-clock" role="timer">
                              Раунд {Math.min(5, duel.round + 1)}/5 ·{" "}
                              {Math.max(
                                0,
                                Math.ceil(
                                  ((duel.roundEndsAt || 0) -
                                    now -
                                    clockOffset) /
                                    1000,
                                ),
                              )}{" "}
                              с
                            </p>
                            {duel.question && (
                              <>
                                <h3>{duel.question.prompt}</h3>
                                {duel.question.image && (
                                  <figure className="tma-quiz-frame">
                                    <Image
                                      unoptimized
                                      src={duel.question.image.url}
                                      alt={duel.question.image.alt}
                                      width={720}
                                      height={405}
                                    />
                                    <figcaption>
                                      {duel.question.image.alt}
                                    </figcaption>
                                  </figure>
                                )}
                                <div className="tma-options">
                                  {duel.question.options.map((o, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      disabled={
                                        busy ||
                                        now + clockOffset >=
                                          (duel.roundEndsAt || 0)
                                      }
                                      onClick={() =>
                                        void run(async () =>
                                          updateDuel(
                                            await call<Duel>({
                                              action: "duel-answer",
                                              duelId: duel.id,
                                              round: duel.round,
                                              choice: i,
                                            }),
                                          ),
                                        )
                                      }
                                    >
                                      {o}
                                    </button>
                                  ))}
                                </div>
                              </>
                            )}
                            {duel.answer && (
                              <p role="status">
                                {duel.answer.correct ? "Верно!" : "Не угадал."}{" "}
                                {duel.answer.explanation} Ждём следующий общий
                                раунд.
                              </p>
                            )}
                          </>
                        )}
                      </>
                    )}
                    {duel.phase === "finished" && (
                      <div className="tma-result">
                        <h3>
                          {duel.winner === boot.user.id
                            ? "Этот сеанс за тобой!"
                            : duel.winner
                              ? "Соперник оказался сильнее"
                              : "Ничья"}
                        </h3>
                        <p>
                          Пропуск — неверный ответ. Сеть и скорость доставки
                          влияют на измеренное время.
                        </p>
                        <details>
                          <summary>Разобрать пять вопросов</summary>
                          {duel.review?.map((q, i) => (
                            <div key={i}>
                              <h4>{q.prompt}</h4>
                              <p>{q.explanation}</p>
                            </div>
                          ))}
                        </details>
                      </div>
                    )}
                    {duel.phase === "cancelled" && <p>Приглашение отменено.</p>}
                    <div className="tma-actions">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => command("read")}
                      >
                        Обновить матч
                      </button>
                      {duel.phase === "finished" && duel.round >= 5 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              updateDuel(
                                await call<Duel>({
                                  action: "duel-create",
                                  rematchId: duel.id,
                                }),
                              );
                              await refresh();
                            })
                          }
                        >
                          Реванш с тем же другом
                        </button>
                      )}
                      {["finished", "cancelled"].includes(duel.phase) && (
                        <button type="button" onClick={() => setDuel(null)}>
                          К новым дуэлям
                        </button>
                      )}
                    </div>
                  </>
                )}
              </section>
            )}
            {tab === "library" && (
              <Suspense fallback={<p role="status">Загружаем кино…</p>}>
                <Library call={call} onUpdated={refresh} open={open} />
              </Suspense>
            )}
            {tab === "arcade" && (
              <section className="tma-arcade">
                <p className="tma-muted">
                  Та же аркада сайта: 16 режимов, общий журнал результатов.
                  Тренировки — без XP.
                </p>
                {films ? (
                  <Suspense
                    fallback={<p role="status">Готовим игровые столы…</p>}
                  >
                    <Arcade
                      films={films}
                      user={boot.user}
                      auth={() => {}}
                      go={open}
                      action={async (payload) => {
                        try {
                          await call({
                            action: "practice",
                            game: payload.game,
                            score: payload.score,
                          });
                          return true;
                        } catch (e) {
                          setError(
                            e instanceof Error
                              ? e.message
                              : "Не удалось сохранить",
                          );
                          return false;
                        }
                      }}
                    />
                  </Suspense>
                ) : (
                  <button type="button" onClick={() => select("arcade")}>
                    Загрузить аркаду
                  </button>
                )}
              </section>
            )}
            {tab === "settings" && (
              <section className="tma-panel">
                <span className="tma-kicker">ТВОЙ РИТМ</span>
                <h2>Без лишнего шума</h2>
                <p>
                  Групповой подбор подключается отдельно командой /join в каждом
                  чате и действует 30 дней. /leave в группе или кнопка ниже
                  отзывает согласие.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await call({
                        action: "settings",
                        change: { action: "leave-groups" },
                      });
                      setNotice(
                        "Участие во всех групповых подборах отключено.",
                      );
                    })
                  }
                >
                  Выйти из всех групповых подборов
                </button>
                {boot.user.isAdmin && (
                  <details>
                    <summary>Медиатека квиза · администратор</summary>
                    <Suspense fallback={<p>Загрузка…</p>}>
                      <MediaAdmin call={call} />
                    </Suspense>
                  </details>
                )}
                <p>
                  Общие настройки с сайтом и ботом. Личные переписки не
                  пересылаются.
                </p>
                {!boot.settings.connected ? (
                  <>
                    <p>
                      Чтобы бот мог писать, сначала нажми «Старт» в его личном
                      чате.
                    </p>
                    {boot.settings.url && (
                      <button
                        type="button"
                        onClick={() =>
                          tg.current?.openTelegramLink(boot.settings.url!)
                        }
                      >
                        Открыть бота
                      </button>
                    )}
                  </>
                ) : (
                  <fieldset disabled={busy}>
                    {(
                      [
                        ["enabled", "Получать уведомления"],
                        ["siteNotifications", "Колокольчик сайта"],
                        ["friendRatings", "Оценки друзей"],
                        ["shareRatings", "Делиться моими оценками с друзьями"],
                        ["dailyQuiz", "Присылать вопрос дня утром"],
                        ...(boot.settings.retentionAvailable
                          ? ([
                              [
                                "streakReminder",
                                "Напоминать о стрике просмотров",
                              ],
                              ["ratingAnniversary", "Годовщины моих 10/10"],
                              [
                                "socialDiscovery",
                                "Комментарии друзей с близкими оценками",
                              ],
                              [
                                "shareReviews",
                                "Разрешить друзьям пуши о моих новых комментариях",
                              ],
                            ] as const)
                          : []),
                      ] as const
                    ).map(([key, label]) => (
                      <label className="tma-check" key={key}>
                        <input
                          type="checkbox"
                          checked={boot.settings[key]}
                          onChange={(e) => preference(key, e.target.checked)}
                        />
                        {label}
                      </label>
                    ))}
                    <p className="tma-muted">
                      Умные напоминания: не больше одного в день и трёх за семь
                      дней, с 09:00 до 22:00 по часовому поясу ниже. Стрик — по
                      просмотрам UTC, не оценкам. Социальные пуши — от 10 общих
                      оценок и 85% сходства, без текста и спойлеров; автору
                      нужно также разрешить делиться оценками.
                    </p>
                    <p className="tma-muted">
                      Публикация твоих оценок — отдельное согласие. Рассылка
                      квиза работает только при включённом общем выключателе.
                    </p>
                    <label className="tma-field">
                      Часовой пояс
                      <select
                        aria-label="Часовой пояс"
                        value={zone}
                        onChange={(e) => setZone(e.target.value)}
                      >
                        {[
                          ...new Set([
                            boot.settings.quizTimezone,
                            "Europe/Moscow",
                            "Europe/Kaliningrad",
                            "Europe/Samara",
                            "Asia/Yekaterinburg",
                            "Asia/Omsk",
                            "Asia/Novosibirsk",
                            "Asia/Krasnoyarsk",
                            "Asia/Irkutsk",
                            "Asia/Yakutsk",
                            "Asia/Vladivostok",
                            "Asia/Magadan",
                            "Asia/Kamchatka",
                            "UTC",
                          ]),
                        ].map((z) => (
                          <option key={z}>{z}</option>
                        ))}
                      </select>
                    </label>
                    <label className="tma-field">
                      Час доставки
                      <select
                        aria-label="Час доставки"
                        value={hour}
                        onChange={(e) => setHour(Number(e.target.value))}
                      >
                        {Array.from({ length: 24 }, (_, h) => (
                          <option value={h} key={h}>
                            {String(h).padStart(2, "0")}:00
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        void run(async () => {
                          const s = await call<Settings>({
                            action: "settings",
                            change: {
                              action: "quiz-schedule",
                              timezone: zone,
                              hour,
                            },
                          });
                          setBoot((b) => (b ? { ...b, settings: s } : b));
                          setNotice("Время доставки сохранено");
                        })
                      }
                    >
                      Сохранить время
                    </button>
                    <p className="tma-muted">
                      В выбранный час, при работающем планировщике. Пропущенную
                      рассылку не догоняем; вопрос всегда доступен во вкладке.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        void run(async () => {
                          const s = await call<Settings>({
                            action: "settings",
                            change: { action: "disconnect" },
                          });
                          setBoot((b) => (b ? { ...b, settings: s } : b));
                        })
                      }
                    >
                      Отключить рассылки и публикацию оценок
                    </button>
                  </fieldset>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await refresh();
                    })
                  }
                >
                  Обновить настройки
                </button>
              </section>
            )}
          </div>
        </>
      )}
      <footer className="tma-footer">
        moviemovie · один аккаунт, одна история
      </footer>
    </main>
  );
}
