"use client";

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Box,
  Gem,
  LockKeyhole,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  CINEMA_COLLECTIBLES,
  COLLECTIBLE_RARITIES,
  collectibleById,
  type CinemaCollectible,
  type CollectibleAward,
  type CollectibleId,
  type CollectibleSnapshot,
  type CollectibleRarity,
} from "@/lib/cinema-collectibles";
import { figurineFor, hasFigurine } from "@/lib/collectible-figurines";
import "./cinema-collection.css";

const CollectibleFigurine = lazy(() => import("./collectible-figurine"));

const refreshEvent = "mg-collection-updated";
function tilt(event: PointerEvent<HTMLElement>) {
  if (
    event.pointerType !== "mouse" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const el = event.currentTarget,
    r = el.getBoundingClientRect(),
    x = (event.clientX - r.left) / r.width,
    y = (event.clientY - r.top) / r.height;
  el.style.setProperty("--rx", `${(0.5 - y) * 9}deg`);
  el.style.setProperty("--ry", `${(x - 0.5) * 12}deg`);
  el.style.setProperty("--light-x", `${x * 100}%`);
  el.style.setProperty("--light-y", `${y * 100}%`);
}
function resetTilt(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.setProperty("--rx", "0deg");
  event.currentTarget.style.setProperty("--ry", "0deg");
}
export function CollectibleFace({
  card,
  locked = false,
}: {
  card: CinemaCollectible;
  locked?: boolean;
}) {
  return (
    <span
      data-art-style="low-poly"
      className={`cc-face cc-${card.rarity} ${locked ? "cc-locked" : ""}`}
      style={
        {
          "--cc-accent": COLLECTIBLE_RARITIES[card.rarity].color,
        } as CSSProperties
      }
    >
      {/* Original, locally hosted art. No catalogue posters or third-party requests. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={card.artwork} alt="" loading="lazy" draggable={false} />
      <span className="cc-vignette" />
      <span className="cc-foil" />
      <span className="cc-engraving" />
      <span className="cc-card-top">
        <span>
          MM / АРХИВ
          <br />
          <b>№ {card.number}</b>
        </span>
        {locked ? <LockKeyhole size={15} /> : <Gem size={17} />}
      </span>
      {hasFigurine(card.id) && (
        <span className="cc-3d-badge">
          <Box size={14} aria-hidden="true" /> 3D
        </span>
      )}
      <span className="cc-card-title">
        <small>{card.kind}</small>
        <strong>{card.name}</strong>
        <i>{card.caption}</i>
      </span>
      <span className="cc-card-bottom">
        <span>СЛЕДЫ КИНО · I</span>
        <b>{COLLECTIBLE_RARITIES[card.rarity].label}</b>
      </span>
    </span>
  );
}
function CollectibleDialog({
  card,
  award,
  close,
  publicDisplay = false,
  initialView3d = false,
}: {
  card: CinemaCollectible;
  award?: CollectibleAward;
  close: () => void;
  publicDisplay?: boolean;
  initialView3d?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    [back, setBack] = useState(false),
    [view3d, setView3d] = useState(initialView3d && hasFigurine(card.id));
  useEffect(() => {
    const el = ref.current,
      previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    el?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el?.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      className="cc-dialog"
      aria-labelledby="cc-detail-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const items = [
            ...e.currentTarget.querySelectorAll<HTMLElement>(
              "button:not(:disabled),a[href]",
            ),
          ],
          first = items[0],
          last = items.at(-1);
        if (
          (e.shiftKey && document.activeElement === first) ||
          (!e.shiftKey && document.activeElement === last)
        ) {
          e.preventDefault();
          (e.shiftKey ? last : first)?.focus();
        }
      }}
    >
      <button
        type="button"
        className="cc-close"
        aria-label="Закрыть предмет"
        onClick={close}
        autoFocus
      >
        <X size={22} />
      </button>
      <div
        className={`cc-detail-stage ${view3d ? "cc-detail-stage-3d" : ""}`}
        data-rarity={card.rarity}
      >
        <div className="cc-spotlight" />
        {hasFigurine(card.id) && (
          <div
            className="cc-view-modes"
            role="group"
            aria-label="Вид коллекционного предмета"
          >
            <button
              type="button"
              aria-pressed={!view3d}
              onClick={() => setView3d(false)}
            >
              Карточка
            </button>
            <button
              type="button"
              aria-pressed={view3d}
              onClick={() => setView3d(true)}
            >
              3D-статуэтка
            </button>
          </div>
        )}
        {view3d ? (
          <Suspense fallback={<p role="status">Готовим 3D-статуэтку…</p>}>
            {hasFigurine(card.id) && (
              <CollectibleFigurine key={card.id} id={card.id} />
            )}
          </Suspense>
        ) : (
          <>
            <div
              className={`cc-large-card ${back ? "cc-back-visible" : ""}`}
              onPointerMove={tilt}
              onPointerLeave={resetTilt}
            >
              {back ? (
                <div className="cc-card-back">
                  <span className="cc-back-mark">
                    m<span>✦</span>m
                  </span>
                  <small>ЛИЧНЫЙ КИНОАРХИВ</small>
                  <h3>{card.name}</h3>
                  <p>{card.story}</p>
                  <span>№ {card.number} / СЛЕДЫ КИНО</span>
                </div>
              ) : (
                <CollectibleFace card={card} />
              )}
            </div>
            <button
              type="button"
              className="cc-rotate"
              onClick={() => setBack((value) => !value)}
            >
              <RotateCcw size={15} />
              {back ? "Лицевая сторона" : "История предмета"}
            </button>
          </>
        )}
      </div>
      <div className="cc-detail-copy">
        <span className={`cc-rarity cc-${card.rarity}`}>
          {COLLECTIBLE_RARITIES[card.rarity].label} ·{" "}
          {COLLECTIBLE_RARITIES[card.rarity].material}
        </span>
        <h2 id="cc-detail-title">{card.name}</h2>
        <p>{card.caption}</p>
        <dl>
          <div>
            <dt>Коллекция</dt>
            <dd>{card.set} · Сезон I</dd>
          </div>
          <div>
            <dt>Условие получения</dt>
            <dd>{card.requirement}</dd>
          </div>
          <div>
            <dt>Статус</dt>
            <dd>
              {award
                ? `В коллекции с ${new Date(award.earnedAt).toLocaleDateString("ru-RU")}`
                : publicDisplay
                  ? "Выставлен в витрине"
                  : "Ещё не в коллекции"}
            </dd>
          </div>
        </dl>
        <small>
          Награда за отметки в кинодневнике, не подтверждение воспроизведения.
          Не продаётся и не даёт бонусов в рейтинге.
        </small>
      </div>
    </dialog>,
    document.body,
  );
}
export function CollectionHeader({
  userId,
  owner = false,
  onOpen,
}: {
  userId: number;
  owner?: boolean;
  onOpen?: () => void;
}) {
  const [items, setItems] = useState<{ id: CollectibleId; slot: number }[]>([]),
    [selected, setSelected] = useState<CinemaCollectible | null>(null);
  useEffect(() => {
    let active = true;
    let controller: AbortController | undefined;
    const load = () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      fetch(`/api/collectibles?userId=${userId}`, {
        signal: request.signal,
        cache: "no-store",
      })
        .then(async (r) => {
          if (!r.ok) return;
          const data = await r.json();
          if (active && !request.signal.aborted) setItems(data.items || []);
        })
        .catch(() => {});
    };
    load();
    window.addEventListener(refreshEvent, load);
    return () => {
      active = false;
      controller?.abort();
      window.removeEventListener(refreshEvent, load);
    };
  }, [userId]);
  if (!items.length && !owner) return null;
  return (
    <div className="cc-header" aria-label="Избранные предметы коллекции">
      <div className="cc-header-copy">
        <span>ЛИЧНАЯ ВИТРИНА</span>
        {owner ? (
          <button type="button" onClick={onOpen}>
            Моя коллекция <ArrowRight size={14} />
          </button>
        ) : (
          <b>Кино, которое осталось</b>
        )}
      </div>
      <div className="cc-header-items">
        {items.map((item) => {
          const card = collectibleById(item.id);
          return card ? (
            <button
              type="button"
              key={item.id}
              title={card.name}
              aria-label={`Открыть предмет: ${card.name}`}
              onClick={() => setSelected(card)}
            >
              {hasFigurine(card.id) ? (
                <span
                  className="cc-header-figure"
                  data-collectible-preview="figurine"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={figurineFor(card.id)!.preview}
                    alt=""
                    loading="lazy"
                    draggable={false}
                  />
                </span>
              ) : (
                <CollectibleFace card={card} />
              )}
            </button>
          ) : null;
        })}
        {owner &&
          Array.from({ length: 3 - items.length }, (_, i) => (
            <button
              type="button"
              key={`empty-${i}`}
              className="cc-header-empty"
              onClick={onOpen}
              aria-label="Выбрать предмет для витрины"
            >
              <span>+</span>
            </button>
          ))}
      </div>
      {selected && (
        <CollectibleDialog
          card={selected}
          publicDisplay
          close={() => setSelected(null)}
        />
      )}
    </div>
  );
}
export default function CinemaCollection({ userId }: { userId: number }) {
  const [snapshot, setSnapshot] = useState<CollectibleSnapshot | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<CinemaCollectible | null>(null),
    [openIn3d, setOpenIn3d] = useState(false),
    [filter, setFilter] = useState<"all" | CollectibleRarity>("all"),
    [ownedOnly, setOwnedOnly] = useState(false),
    [reveals, setReveals] = useState<CollectibleAward[]>([]),
    [message, setMessage] = useState("");
  const pending = useRef(false),
    lifecycle = useRef({ active: true });
  const load = useCallback((signal?: AbortSignal) => {
    return fetch("/api/collectibles", { cache: "no-store", signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw Error(data.error || "Не удалось загрузить коллекцию");
        if (!signal?.aborted) {
          setSnapshot(data);
          setError("");
        }
      })
      .catch((error) => {
        if (!signal?.aborted)
          setError(
            error instanceof Error ? error.message : "Ошибка соединения",
          );
      });
  }, []);
  useEffect(() => {
    const controller = new AbortController(),
      state = { active: true };
    lifecycle.current = state;
    void load(controller.signal);
    return () => {
      state.active = false;
      controller.abort();
    };
  }, [userId, load]);
  const mutate = async (body: Record<string, unknown>) => {
    if (pending.current) return;
    pending.current = true;
    const version = lifecycle.current;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await fetch("/api/collectibles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        data = await r.json();
      if (!r.ok) throw Error(data.error || "Не удалось сохранить");
      if (!version.active) return;
      if (body.action === "claim") {
        const fresh = data.awards.filter(
          (a: CollectibleAward) =>
            !snapshot?.awards.some((old) => old.id === a.id),
        );
        setReveals(fresh);
        setMessage(
          fresh.length
            ? `Новых предметов: ${fresh.length}`
            : "Все доступные награды уже в коллекции.",
        );
      } else setMessage("Витрина сохранена.");
      setSnapshot(data);
      window.dispatchEvent(new Event(refreshEvent));
    } catch (e) {
      if (version.active)
        setError(e instanceof Error ? e.message : "Ошибка соединения");
    } finally {
      pending.current = false;
      if (version.active) setBusy(false);
    }
  };
  const awards = snapshot?.awards || [],
    equipped = awards
      .filter((a) => a.slot !== null)
      .sort((a, b) => a.slot! - b.slot!);
  const equip = (id: CollectibleId) => {
    const ids = equipped.map((a) => a.id);
    void mutate({
      action: "equip",
      ids: ids.includes(id)
        ? ids.filter((value) => value !== id)
        : [...ids, id],
    });
  };
  const fresh = reveals[0],
    revealCard = fresh ? collectibleById(fresh.id) : null;
  return (
    <section
      className="cc-gallery"
      aria-label="Коллекция киноартефактов"
      aria-busy={busy}
    >
      <header className="cc-gallery-heading">
        <div>
          <span className="cc-eyebrow">ЛИЧНЫЙ КИНОАРХИВ / СЕЗОН I</span>
          <h2>
            Кино оставляет <em>след.</em>
          </h2>
          <p>
            Не просто просмотренные истории. Вещи, которые хочется сохранить.
          </p>
        </div>
        <div className="cc-album-count">
          <b>
            {String(awards.length).padStart(2, "0")}
            <span>
              {" "}
              / {String(CINEMA_COLLECTIBLES.length).padStart(2, "0")}
            </span>
          </b>
          <small>ПРЕДМЕТОВ В АЛЬБОМЕ</small>
        </div>
      </header>
      <div className="cc-intro">
        <Sparkles size={22} />
        <p>
          <b>Первая коллекция — «Следы кино».</b> {CINEMA_COLLECTIBLES.length}{" "}
          авторских артефактов за отметки в кинодневнике. Без случайных
          выпадений и повторов. Проверка не добавляет просмотры и не списывает
          попкорн.
        </p>
        <button
          className="outline-btn"
          type="button"
          disabled={busy || !snapshot}
          onClick={() => void mutate({ action: "claim" })}
        >
          {busy ? "Проверяем…" : "Забрать доступные"}
        </button>
      </div>
      {error && (
        <div className="cc-feedback" role="alert">
          {error}{" "}
          {!snapshot && (
            <button
              type="button"
              className="outline-btn"
              onClick={() => void load()}
            >
              Повторить
            </button>
          )}
        </div>
      )}
      {message && (
        <p className="cc-feedback" role="status">
          {message}
        </p>
      )}
      {!snapshot && !error && <p role="status">Открываем киноархив…</p>}
      {snapshot && (
        <>
          <section className="cc-equipment" aria-label="Настройка витрины">
            <div>
              <span className="cc-eyebrow">В ШАПКЕ ПРОФИЛЯ</span>
              <h3>Три места. Твой выбор.</h3>
              <p>
                Виден только выбранный набор. Перемещай стрелками, чтобы
                изменить порядок.
              </p>
            </div>
            <ol>
              {[0, 1, 2].map((index) => {
                const award = equipped[index],
                  card = award ? collectibleById(award.id) : null;
                return (
                  <li key={index}>
                    <span className="cc-slot-number">0{index + 1}</span>
                    {card ? (
                      <>
                        <strong>{card.name}</strong>
                        <div className="cc-slot-controls">
                          <button
                            type="button"
                            aria-label={`Сдвинуть влево: ${card.name}`}
                            disabled={busy || index === 0}
                            onClick={() => {
                              const ids = equipped.map((a) => a.id);
                              [ids[index - 1], ids[index]] = [
                                ids[index],
                                ids[index - 1],
                              ];
                              void mutate({ action: "equip", ids });
                            }}
                          >
                            <ArrowLeft size={14} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Сдвинуть вправо: ${card.name}`}
                            disabled={busy || index === equipped.length - 1}
                            onClick={() => {
                              const ids = equipped.map((a) => a.id);
                              [ids[index + 1], ids[index]] = [
                                ids[index],
                                ids[index + 1],
                              ];
                              void mutate({ action: "equip", ids });
                            }}
                          >
                            <ArrowRight size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`Убрать из шапки: ${card.name}`}
                            onClick={() => equip(card.id)}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </>
                    ) : (
                      <span className="cc-empty-slot">Выбери предмет ниже</span>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
          <div className="cc-toolbar">
            <div role="group" aria-label="Редкость предметов">
              {(["all", ...Object.keys(COLLECTIBLE_RARITIES)] as const).map(
                (key) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={filter === key}
                    onClick={() => setFilter(key as typeof filter)}
                  >
                    {key === "all"
                      ? "Все"
                      : COLLECTIBLE_RARITIES[key as CollectibleRarity].label}
                  </button>
                ),
              )}
            </div>
            <label>
              <input
                type="checkbox"
                checked={ownedOnly}
                onChange={(e) => setOwnedOnly(e.target.checked)}
              />{" "}
              Только полученные
            </label>
          </div>
          <div className="cc-grid">
            {CINEMA_COLLECTIBLES.filter(
              (card) =>
                (filter === "all" || card.rarity === filter) &&
                (!ownedOnly || awards.some((a) => a.id === card.id)),
            ).map((card) => {
              const award = awards.find((a) => a.id === card.id),
                state = snapshot.progress[card.id];
              return (
                <article className="cc-item" key={card.id}>
                  <button
                    type="button"
                    className="cc-card-button"
                    aria-label={`Рассмотреть: ${card.name}`}
                    onPointerMove={tilt}
                    onPointerLeave={resetTilt}
                    onClick={() => {
                      setOpenIn3d(false);
                      setSelected(card);
                    }}
                  >
                    <CollectibleFace card={card} locked={!award} />
                  </button>
                  <div className="cc-item-caption">
                    <span className={`cc-rarity cc-${card.rarity}`}>
                      {COLLECTIBLE_RARITIES[card.rarity].label}
                    </span>
                    <span>№ {card.number}</span>
                  </div>
                  <h3>{card.name}</h3>
                  {hasFigurine(card.id) && (
                    <button
                      type="button"
                      className="cc-open-3d"
                      onClick={() => {
                        setOpenIn3d(true);
                        setSelected(card);
                      }}
                    >
                      <Box size={17} aria-hidden="true" /> Смотреть в 3D
                    </button>
                  )}
                  <p>{card.requirement}</p>
                  {award ? (
                    <button
                      type="button"
                      className="cc-equip"
                      aria-pressed={award.slot !== null}
                      disabled={
                        busy || (award.slot === null && equipped.length >= 3)
                      }
                      onClick={() => equip(card.id)}
                    >
                      {award.slot !== null ? (
                        <>
                          <Check size={15} /> В шапке · {award.slot}
                        </>
                      ) : equipped.length >= 3 ? (
                        "Витрина заполнена"
                      ) : (
                        "Выставить в шапке"
                      )}
                    </button>
                  ) : (
                    <div className="cc-progress">
                      <div>
                        <span>
                          {state.eligible ? "Можно забрать" : "Ещё не получено"}
                        </span>
                        <b>
                          {state.current} / {state.target}
                        </b>
                      </div>
                      <progress
                        max={state.target}
                        value={state.current}
                        aria-label={`Прогресс: ${card.name}`}
                      />
                      {card.rule === "explorer" && (
                        <small>Также нужны пять разных категорий.</small>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          {!CINEMA_COLLECTIBLES.some(
            (card) =>
              (filter === "all" || card.rarity === filter) &&
              (!ownedOnly || awards.some((a) => a.id === card.id)),
          ) && (
            <p className="cc-feedback">
              Здесь пока нет предметов. Измени фильтры или открой свою первую
              награду.
            </p>
          )}
          <footer className="cc-gallery-footer">
            <Gem size={19} />
            <p>
              Редкость — ранг достижения, а не шанс выпадения. Полученные
              предметы сохраняются; их нельзя продать или обменять на опыт.
              Сюжетные находки Rutube появятся отдельно, после проверки видео и
              таймингов.
            </p>
          </footer>
        </>
      )}
      {selected && (
        <CollectibleDialog
          card={selected}
          initialView3d={openIn3d}
          award={awards.find((a) => a.id === selected.id)}
          close={() => setSelected(null)}
        />
      )}
      {revealCard && !selected && (
        <CollectibleDialog
          key={revealCard.id}
          card={revealCard}
          award={fresh}
          close={() => setReveals((items) => items.slice(1))}
        />
      )}
    </section>
  );
}
