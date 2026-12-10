"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  Clapperboard,
  Theater,
  Image as ImageIcon,
  Clock3,
  Globe2,
  Languages,
  Film,
  Trophy,
  Grid2X2,
  ScanText,
  Shuffle,
  CircleHelp,
  Hourglass,
  Puzzle,
  Award,
  CalendarDays,
  Gamepad2,
  Search,
  X,
} from "lucide-react";
import { gameModes } from "@/lib/cinema-practice";
import { arcadeRules, type ArcadeRecord } from "@/lib/cinema-arcade";
export function PlayNavigation({
  active,
  go,
}: {
  active: "games" | "achievements" | "challenges";
  go: (href: string) => void;
}) {
  return (
    <nav className="cinema-play-nav" aria-label="Игры и прогресс">
      {[
        { id: "games", label: "Кинорадар", icon: Gamepad2 },
        { id: "achievements", label: "Достижения", icon: Award },
        { id: "challenges", label: "Челленджи", icon: CalendarDays },
      ].map((item) => (
        <Link
          key={item.id}
          href={"/" + item.id}
          prefetch={false}
          aria-current={active === item.id ? "page" : undefined}
          onClick={(e) => {
            if (
              !e.button &&
              !e.ctrlKey &&
              !e.metaKey &&
              !e.shiftKey &&
              !e.altKey
            ) {
              e.preventDefault();
              go("/" + item.id);
            }
          }}
        >
          <item.icon size={16} />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
const modeIcons: Record<string, typeof BookOpen> = {
  story: BookOpen,
  year: Calendar,
  director: Clapperboard,
  genre: Theater,
  poster: ImageIcon,
  duration: Clock3,
  country: Globe2,
  original: Languages,
  category: Film,
  higher: Trophy,
  wordle: Grid2X2,
  hangman: ScanText,
  anagram: Shuffle,
  truths: CircleHelp,
  chrono: Hourglass,
  connections: Puzzle,
};
function PracticeIcon({ mode }: { mode: string }) {
  const Icon = modeIcons[mode] || Gamepad2;
  return <Icon size={25} strokeWidth={1.5} aria-hidden="true" />;
}
const groups: Record<string, string[]> = {
  recognize: ["story", "poster", "original", "wordle", "hangman", "anagram"],
  details: ["year", "director", "genre", "duration", "country", "category"],
  connect: ["higher", "truths", "chrono", "connections"],
};
function GameArtwork({ mode }: { mode: string }) {
  return (
    <span className={`arcade-card-art arcade-art-${mode}`} aria-hidden="true">
      {["wordle", "hangman", "anagram"].includes(mode) ? (
        <span className="arcade-mini-letters">
          {(mode === "anagram" ? "НОКИ" : mode === "hangman" ? "К·Н·" : "КИНО")
            .split("")
            .map((ch, i) => (
              <i key={i}>{ch}</i>
            ))}
        </span>
      ) : mode === "higher" ? (
        <span className="arcade-mini-versus">
          <i>?</i>
          <b>VS</b>
          <i>?</i>
        </span>
      ) : mode === "chrono" ? (
        <span className="arcade-mini-timeline">
          <i>01</i>
          <span />
          <i>02</i>
          <span />
          <i>03</i>
        </span>
      ) : mode === "connections" ? (
        <span className="arcade-mini-groups">
          {Array.from({ length: 8 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      ) : mode === "poster" ? (
        <span className="arcade-mini-poster">
          <Film size={38} />
          <i />
        </span>
      ) : (
        <PracticeIcon mode={mode} />
      )}
    </span>
  );
}
export function GameLobby({
  start,
  busy = false,
  records = {},
}: {
  start: (id: string) => void;
  busy?: boolean;
  records?: Record<string, ArcadeRecord>;
}) {
  const [group, setGroup] = useState("all"),
    [query, setQuery] = useState("");
  const filtered = gameModes.filter(
    (g) =>
      (group === "all" || groups[group]?.includes(g.id)) &&
      `${g.name} ${g.description} ${arcadeRules[g.id].mechanic}`
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <>
      <div className="practice-lobby-stage arcade-lobby-stage">
        <header>
          <span className="eyebrow">
            <span className="arcade-on-air" />
            КИНОРАДАР · ИГРОВАЯ КОМНАТА
          </span>
          <h1>
            Ты знаешь кино.
            <br />
            <em>А если сыграем?</em>
          </h1>
          <p>
            Узнавай по обложке, собирай названия, спорь с хронологией. У каждой
            игры — свои правила и свой способ поймать киночутьё.
          </p>
          <div className="arcade-lobby-pills">
            <span>16 режимов</span>
            <span>До 5 заданий</span>
            <span>Без таймера</span>
            <span>Без XP и ставок</span>
          </div>
          <button
            type="button"
            className="arcade-quickstart"
            disabled={busy}
            onClick={() => start("poster")}
          >
            Начать с обложек <ArrowUpRight size={18} />
          </button>
        </header>
        <aside className="arcade-featured">
          <div>
            <span className="eyebrow">ТЕПЕРЬ ПО-НАСТОЯЩЕМУ</span>
            <span className="arcade-feature-count">6 ПОПЫТОК</span>
          </div>
          <div className="arcade-demo-word" aria-hidden="true">
            {["К", "И", "Н", "О"].map((ch, i) => (
              <i key={ch}>{ch}</i>
            ))}
          </div>
          <h2>
            Буква за буквой.
            <br />
            Кино за кино.
          </h2>
          <p>
            Кино-Вордли: вводи названия, следи за буквами. Шесть попыток — и
            никаких готовых ответов на кнопках.
          </p>
          <button
            type="button"
            className="primary-btn"
            disabled={busy}
            onClick={() => start("wordle")}
          >
            Разгадать название <ArrowUpRight size={17} />
          </button>
          <small>Тренировка без наград. Можно играть без аккаунта.</small>
        </aside>
      </div>
      <section className="practice-library" aria-label="Режимы тренировки">
        <header>
          <div>
            <span className="eyebrow">ВЫБЕРИ, КАК БУДЕМ ИГРАТЬ</span>
            <h2>На что настроим кинорадар?</h2>
          </div>
          <span role="status">
            {filtered.length} / {gameModes.length}
          </span>
        </header>
        <div className="practice-tools">
          <div role="group" aria-label="Тип тренировки">
            {[
              ["all", "Все игры"],
              ["recognize", "Узнавать"],
              ["details", "Знать детали"],
              ["connect", "Сопоставлять"],
            ].map(([id, label]) => (
              <button
                type="button"
                key={id}
                aria-pressed={group === id}
                onClick={() => setGroup(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <label>
            <Search size={17} />
            <input
              aria-label="Найти игру"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="По названию или настроению…"
            />
          </label>
        </div>
        <div className="games-grid">
          {filtered.map((g) => (
            <button
              type="button"
              key={g.id}
              data-game-mode={g.id}
              className={`game-card game-${g.color}`}
              disabled={busy}
              onClick={() => start(g.id)}
            >
              <div className="game-card-top">
                <span className="arcade-mechanic-label">
                  {arcadeRules[g.id].mechanic}
                </span>
                <small>
                  {String(
                    gameModes.findIndex((m) => m.id === g.id) + 1,
                  ).padStart(2, "0")}
                </small>
              </div>
              <GameArtwork mode={g.id} />
              <div>
                <h3>{g.name}</h3>
                <p>{g.description}</p>
              </div>
              <span className="game-launch">
                <span>
                  {records[g.id]
                    ? `Личный максимум ${records[g.id].best}/${records[g.id].total}`
                    : "Попробовать"}
                  <small>
                    {records[g.id] ? "На этом устройстве" : "Короткий сеанс"}
                  </small>
                </span>
                <ArrowUpRight size={19} />
              </span>
            </button>
          ))}
        </div>
        {!filtered.length && (
          <div className="empty-state">
            <h3>Такой игры не нашли</h3>
            <button
              type="button"
              className="outline-btn"
              onClick={() => {
                setQuery("");
                setGroup("all");
              }}
            >
              Показать все игры
            </button>
          </div>
        )}
        <p className="practice-note">
          Играем по данным каталога: без выдуманных режиссёров, дат и оценок.
          Если данных мало, сеанс короче — задания внутри него не повторяются.
          Гостям доступны все игры; аккаунт нужен для истории результатов.
          Личные максимумы хранятся только на этом устройстве. XP не
          начисляется.
        </p>
      </section>
    </>
  );
}
export function PracticeDialog({
  close,
  children,
  label,
  className = "",
  busy = false,
}: {
  close: () => void;
  children: ReactNode;
  label: string;
  className?: string;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!,
      previous = document.activeElement as HTMLElement,
      overflow = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = overflow;
      (previous?.isConnected
        ? previous
        : document.getElementById("main-content")
      )?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`glass-modal game-modal cinema-practice-dialog ${className}`}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          const b = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            close();
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          if (!busy) close();
          return;
        }
        if (e.key !== "Tab") return;
        const items = [
          ...e.currentTarget.querySelectorAll<HTMLElement>(
            'button:not([disabled]),[href],input:not([disabled]),[tabindex="0"]',
          ),
        ].filter((el) => el.getClientRects().length);
        const first = items[0],
          last = items.at(-1);
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            !items.includes(document.activeElement as HTMLElement))
        ) {
          e.preventDefault();
          last?.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            !items.includes(document.activeElement as HTMLElement))
        ) {
          e.preventDefault();
          first?.focus();
        }
      }}
    >
      <button
        type="button"
        className="modal-close"
        aria-label="Закрыть тренировку"
        disabled={busy}
        onClick={close}
      >
        <X size={20} />
      </button>
      {children}
    </dialog>
  );
}
