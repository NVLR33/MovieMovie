"use client";
/* eslint-disable @next/next/no-img-element */
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  Check,
  CheckCheck,
  Eye,
  Film,
  ImagePlus,
  LockKeyhole,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  APPEARANCE_PRESETS,
  PROFILE_APPEARANCE,
  appearanceOption,
  appearancePatch,
  lockedAppearance,
  profileAppearance,
  type AppearanceKey,
  type ProfileAppearance,
} from "@/lib/profile-appearance";

type StudioUser = Parameters<typeof profileAppearance>[0] & {
  xp: number | null;
  avatar?: string | null;
};
export default function ProfileAppearanceStudio({
  user,
  save,
  close,
}: {
  user: StudioUser;
  save: (patch: Record<string, unknown>) => Promise<boolean>;
  close: () => void;
}) {
  const [saved, setSaved] = useState(() => profileAppearance(user));
  const [draft, setDraft] = useState(saved);
  const [tab, setTab] = useState<"identity" | AppearanceKey | "presets">(
    "presets",
  );
  const [filter, setFilter] = useState("all");
  const [compare, setCompare] = useState(false);
  const [paused, setPaused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const uid = useId();
  const changed = Object.keys(appearancePatch(saved, draft));
  const locked = lockedAppearance(saved, draft, user.xp ?? 0);
  const look = compare ? saved : draft;
  const requestClose = () => {
    if (lock.current || uploading) return;
    if (changed.length) setConfirmClose(true);
    else close();
  };
  useLayoutEffect(() => {
    const node = dialog.current!;
    const trigger = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  const update = (key: keyof ProfileAppearance, value: string | number) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setCompare(false);
    setMessage("");
    setConfirmClose(false);
  };
  const apply = async () => {
    if (lock.current || uploading || !changed.length || locked.length) return;
    if (draft.username.trim().length < 3 || draft.username.trim().length > 24) {
      setTab("identity");
      setMessage("Имя должно содержать от 3 до 24 символов.");
      return;
    }
    lock.current = true;
    setPending(true);
    setMessage("Сохраняем твой образ…");
    const next = { ...draft, username: draft.username.trim() };
    let ok = false;
    try {
      ok = await save(appearancePatch(saved, next));
    } catch {
      /* Keep the draft for a retry. */
    }
    if (ok) {
      setDraft(next);
      setSaved(next);
      setMessage("Образ сохранён. Именно так тебя видят в профиле.");
    } else
      setMessage("Не удалось сохранить. Черновик на месте — попробуй ещё раз.");
    lock.current = false;
    setPending(false);
  };
  const upload = async (file?: File) => {
    if (!file || lock.current) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Выбери JPEG, PNG или WebP.");
      return;
    }
    lock.current = true;
    setUploading(true);
    setMessage("Загружаем фон для предпросмотра…");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("kind", "header");
      const response = await fetch("/api/upload", { method: "POST", body });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Не удалось загрузить фон");
      update("headerImage", result.url);
      setMessage(
        "Фон загружен в черновик. Нажми «Сохранить оформление», чтобы применить.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Ошибка загрузки. Попробуй ещё раз.",
      );
    }
    lock.current = false;
    setUploading(false);
  };
  const category =
    tab !== "identity" && tab !== "presets" ? PROFILE_APPEARANCE[tab] : null;
  const previewStyle =
    look.headerStyle === 5 && look.headerImage
      ? {
          backgroundImage: `linear-gradient(120deg,rgba(10,12,18,.55),rgba(10,12,18,.2)),url(${JSON.stringify(look.headerImage)})`,
        }
      : undefined;
  return createPortal(
    <dialog
      ref={dialog}
      className="profile-appearance-studio customize-panel"
      aria-labelledby={`${uid}-title`}
      data-preview-expanded={expanded || undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) {
          event.preventDefault();
          event.stopPropagation();
          setExpanded(false);
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (expanded) setExpanded(false);
        else requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const b = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < b.left ||
            event.clientX > b.right ||
            event.clientY < b.top ||
            event.clientY > b.bottom
          )
            requestClose();
        }
      }}
    >
      <header className="appearance-studio-header">
        <div>
          <span className="eyebrow">
            <span className="brand-name">moviemovie</span> · РЕЖИССУРА ПРОФИЛЯ
          </span>
          <h2 id={`${uid}-title`}>Твой профиль. Твой почерк.</h2>
          <p>
            Результат всегда перед глазами. Выбирай детали ниже, сохраняй —
            когда всё нравится.
          </p>
        </div>
        <button
          type="button"
          className="appearance-icon-button"
          aria-label="Закрыть студию оформления"
          onClick={requestClose}
          disabled={pending || uploading}
        >
          <X size={21} />
        </button>
      </header>
      <div className="appearance-studio-body">
        <section
          className="appearance-live-preview"
          id={`${uid}-preview`}
          aria-label="Предпросмотр оформления"
          data-paused={paused || undefined}
        >
          <div className="appearance-preview-top">
            <span>
              <span className="appearance-live-dot" />
              {compare ? "Сохранённый образ" : "Живой предпросмотр"}
            </span>
            <div className="appearance-preview-actions">
              <button
                type="button"
                aria-pressed={compare}
                aria-label={
                  compare ? "Вернуться к черновику" : "Сравнить с сохранённым"
                }
                title={
                  compare ? "Вернуться к черновику" : "Сравнить с сохранённым"
                }
                onClick={() => setCompare(!compare)}
              >
                <Eye size={15} />
                <span className="appearance-tool-label">
                  {compare ? "Вернуться к черновику" : "Сравнить с сохранённым"}
                </span>
              </button>
              <button
                type="button"
                aria-label="Сбросить черновик"
                title="Сбросить черновик"
                disabled={pending || uploading || !changed.length}
                onClick={() => {
                  setDraft(saved);
                  setCompare(false);
                  setMessage(
                    "Черновик сброшен. Сохранённый профиль не менялся.",
                  );
                  setConfirmClose(false);
                }}
              >
                <RotateCcw size={14} />
                <span className="appearance-tool-label">Сбросить черновик</span>
              </button>
              <button
                type="button"
                className="appearance-icon-button"
                aria-label={
                  paused
                    ? "Включить анимацию превью"
                    : "Приостановить анимацию превью"
                }
                aria-pressed={paused}
                onClick={() => setPaused(!paused)}
              >
                {paused ? <Play size={15} /> : <Pause size={15} />}
              </button>
              <button
                type="button"
                className="appearance-icon-button"
                aria-label={
                  expanded ? "Свернуть предпросмотр" : "Развернуть предпросмотр"
                }
                title={
                  expanded ? "Свернуть предпросмотр" : "Развернуть предпросмотр"
                }
                aria-expanded={expanded}
                aria-controls={`${uid}-preview`}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                <span className="appearance-tool-label">
                  {expanded ? "К настройкам" : "Крупнее"}
                </span>
              </button>
            </div>
          </div>
          <div
            className={`profile-cover appearance-preview-cover effect-${look.profileEffect}`}
            data-style={look.headerStyle}
            data-frame={look.headerFrame}
            style={previewStyle}
            onPointerMove={(event) => {
              if (event.pointerType !== "mouse") return;
              const b = event.currentTarget.getBoundingClientRect();
              event.currentTarget.style.setProperty(
                "--spot-x",
                `${((event.clientX - b.left) / b.width) * 100}%`,
              );
              event.currentTarget.style.setProperty(
                "--spot-y",
                `${((event.clientY - b.top) / b.height) * 100}%`,
              );
            }}
          >
            <div className="cover-noise" />
            <div className="cover-effect-layer" aria-hidden="true" />
            <span className="appearance-preview-brand">ЛИЧНЫЙ КИНОПАСПОРТ</span>
            <span
              className={`avatar avatar-${look.avatarFrame} appearance-preview-avatar`}
            >
              {user.avatar ? (
                <img src={user.avatar} alt="" />
              ) : (
                (look.username || "Кино").slice(0, 2).toUpperCase()
              )}
            </span>
            <div className="appearance-preview-identity">
              <span className="appearance-preview-member">
                УЧАСТНИК · ТВОЙ КИНОМИР
              </span>
              <h3
                className={`profile-name name-fx-${look.nameEffect} name-clr-${look.nameColor}`}
              >
                {look.username || "Твоё имя"}
              </h3>
              <p>{look.bio || "Твои истории начинаются здесь."}</p>
            </div>
          </div>
          <div className="appearance-preview-caption">
            <Film size={16} />
            <p>
              {compare
                ? "Это твой текущий профиль."
                : "Здесь те же эффекты, что в настоящем профиле. Изменения пока видны только тебе."}
            </p>
          </div>
          <div className="appearance-preview-chips">
            {(Object.keys(PROFILE_APPEARANCE) as AppearanceKey[]).map((key) => (
              <span
                key={key}
                data-changed={draft[key] !== saved[key] || undefined}
              >
                {appearanceOption(key, look[key])?.label}
              </span>
            ))}
          </div>
        </section>
        <fieldset
          className="appearance-studio-controls"
          hidden={expanded}
          disabled={pending || uploading}
        >
          <legend className="appearance-sr-only">Параметры оформления</legend>
          <nav className="appearance-tabs" aria-label="Что настроить">
            {[
              ["presets", "Готовые образы"],
              ["identity", "Имя и описание"],
              ...(Object.keys(PROFILE_APPEARANCE) as AppearanceKey[]).map(
                (key) => [key, PROFILE_APPEARANCE[key].label],
              ),
            ].map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={tab === key}
                onClick={() => {
                  setTab(key as typeof tab);
                  setFilter("all");
                }}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="appearance-option-panel" key={tab}>
            {tab === "identity" && (
              <div className="appearance-identity-fields">
                <h3>Слова в твоём кадре</h3>
                <label htmlFor={`${uid}-name`}>Имя</label>
                <input
                  id={`${uid}-name`}
                  value={draft.username}
                  maxLength={24}
                  onChange={(event) => update("username", event.target.value)}
                  autoComplete="nickname"
                />
                <label htmlFor={`${uid}-bio`}>Описание профиля</label>
                <textarea
                  id={`${uid}-bio`}
                  maxLength={100}
                  value={draft.bio}
                  onChange={(event) => update("bio", event.target.value)}
                  placeholder="Расскажи о своём кино"
                />
                <small>
                  {draft.bio.length}/100 · изменения сразу видны в превью
                </small>
              </div>
            )}
            {tab === "presets" && (
              <>
                <h3>Начни с настроения</h3>
                <p>
                  Цельные сочетания, которые можно доработать под себя. Даже
                  закрытый образ можно примерить.
                </p>
                <div className="appearance-presets">
                  {APPEARANCE_PRESETS.map((preset) => (
                    <button
                      type="button"
                      key={preset.id}
                      data-preset={preset.id}
                      aria-pressed={Object.entries(preset.look).every(
                        ([key, value]) => draft[key as AppearanceKey] === value,
                      )}
                      onClick={() => {
                        setDraft((current) => ({ ...current, ...preset.look }));
                        setCompare(false);
                        setMessage(
                          "Образ в предпросмотре. Любую деталь можно изменить отдельно.",
                        );
                      }}
                    >
                      <span
                        className={`appearance-preset-art preset-${preset.id}`}
                      >
                        <Sparkles size={24} />
                      </span>
                      <span>
                        <b>{preset.label}</b>
                        <small>{preset.description}</small>
                        <em>
                          {Math.max(
                            ...Object.entries(preset.look).map(
                              ([key, value]) =>
                                appearanceOption(key as AppearanceKey, value)
                                  ?.xp ?? 0,
                            ),
                          ) || "Бесплатно"}
                          {preset.id !== "quiet" && " XP для полного образа"}
                        </em>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {category && (
              <>
                <div className="appearance-category-heading">
                  <div>
                    <h3>{category.label}</h3>
                    <p>Выбери вариант — он сразу появится в превью сверху.</p>
                  </div>
                  <select
                    aria-label="Доступность оформления"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                  >
                    <option value="all">Все варианты</option>
                    <option value="open">Доступные</option>
                    <option value="locked">Ещё открыть</option>
                  </select>
                </div>
                <div className="appearance-options">
                  {category.options
                    .filter(
                      (item) =>
                        filter === "all" ||
                        (filter === "open"
                          ? item.xp <= (user.xp ?? 0) ||
                            item.id === String(saved[tab as AppearanceKey])
                          : item.xp > (user.xp ?? 0) &&
                            item.id !== String(saved[tab as AppearanceKey])),
                    )
                    .map((item) => {
                      const unavailable =
                        item.xp > (user.xp ?? 0) &&
                        item.id !== String(saved[tab as AppearanceKey]);
                      return (
                        <button
                          type="button"
                          key={item.id}
                          aria-pressed={
                            String(draft[tab as AppearanceKey]) === item.id
                          }
                          className="appearance-option"
                          data-locked={unavailable || undefined}
                          onClick={() =>
                            update(
                              tab as AppearanceKey,
                              tab === "headerStyle" ? Number(item.id) : item.id,
                            )
                          }
                        >
                          <span
                            className={`appearance-swatch ${tab === "headerStyle" ? `swatch-cover-${item.id}` : ""}`}
                            style={
                              {
                                "--swatch-color": `var(--look-${item.id},var(--accent))`,
                              } as CSSProperties
                            }
                          >
                            {tab === "headerFrame" ? (
                              <span
                                className="profile-cover appearance-frame-sample"
                                data-frame={item.id}
                                aria-hidden="true"
                              >
                                Кадр
                              </span>
                            ) : tab === "avatarFrame" ? (
                              <span className={`avatar avatar-${item.id}`}>
                                MM
                              </span>
                            ) : tab === "nameEffect" || tab === "nameColor" ? (
                              <span
                                className={`${tab === "nameEffect" ? "name-fx-" : "name-clr-"}${item.id}`}
                              >
                                Кино
                              </span>
                            ) : (
                              <Sparkles size={24} />
                            )}
                          </span>
                          <span className="appearance-option-label">
                            <b>{item.label}</b>
                            <small>{item.description}</small>
                            <em>
                              {unavailable ? (
                                <LockKeyhole size={12} />
                              ) : String(draft[tab as AppearanceKey]) ===
                                item.id ? (
                                <Check size={12} />
                              ) : null}
                              {unavailable
                                ? `Откроется: ${item.xp} XP`
                                : item.xp
                                  ? `${item.xp} XP · доступно`
                                  : "Доступно всем"}
                            </em>
                          </span>
                        </button>
                      );
                    })}
                </div>
                {tab === "headerStyle" && Number(draft.headerStyle) === 5 && (
                  <div className="appearance-background-upload">
                    <label>
                      <ImagePlus size={17} /> Свой фон
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={uploading || pending || (user.xp ?? 0) < 2000}
                        onChange={(event) =>
                          void upload(event.target.files?.[0])
                        }
                      />
                    </label>
                    {draft.headerImage && (
                      <button
                        type="button"
                        disabled={uploading || pending}
                        onClick={() => update("headerImage", "")}
                      >
                        <X size={14} /> Убрать изображение из черновика
                      </button>
                    )}
                    <small>
                      JPEG, PNG, WebP. Загрузка не применяет фон без сохранения.
                    </small>
                  </div>
                )}
              </>
            )}
          </div>
        </fieldset>
      </div>
      <footer className="appearance-studio-footer">
        <div className="appearance-save-status">
          <span>
            {locked.length ? (
              <LockKeyhole size={16} />
            ) : changed.length ? (
              <Sparkles size={16} />
            ) : (
              <CheckCheck size={16} />
            )}
          </span>
          <div>
            <b>
              {locked.length
                ? "Примерка закрытого оформления"
                : changed.length
                  ? `Изменений в черновике: ${changed.length}`
                  : "Сохранённый образ"}
            </b>
            <p>
              {locked.length
                ? `Нужно ${Math.max(...locked.map((key) => appearanceOption(key, draft[key])!.xp))} XP · у тебя ${user.xp ?? 0}. Опыт открывает стили, но не списывается.`
                : "Ничего не применяется автоматически. XP не списываются."}
            </p>
          </div>
        </div>
        <p className="appearance-message" role="status" aria-live="polite">
          {message}
        </p>
        {confirmClose ? (
          <div className="appearance-discard">
            <b>Закрыть без сохранения?</b>
            <button
              type="button"
              className="outline-btn"
              onClick={() => setConfirmClose(false)}
            >
              Продолжить настройку
            </button>
            <button type="button" className="outline-btn" onClick={close}>
              Выйти без сохранения
            </button>
          </div>
        ) : (
          <div className="appearance-footer-buttons">
            <button
              type="button"
              className="outline-btn"
              onClick={requestClose}
              disabled={pending || uploading}
            >
              Готово
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={
                pending || uploading || !changed.length || !!locked.length
              }
              onClick={() => void apply()}
            >
              <Upload size={15} />
              {pending ? "Сохраняем…" : "Сохранить оформление"}
            </button>
          </div>
        )}
      </footer>
    </dialog>,
    document.body,
  );
}
