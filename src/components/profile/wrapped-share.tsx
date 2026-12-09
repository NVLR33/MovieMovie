"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Clapperboard,
  Clock3,
  Sparkles,
  Star,
  Trophy,
  ArrowDownToLine,
  Check,
  ChevronDown,
  Image as ImageIcon,
  Loader2,
  Share2,
  Smartphone,
  Square,
  RectangleVertical,
  X,
} from "lucide-react";

import {
  renderYearbookArtwork,
  YEARBOOK_THEMES,
  YEARBOOK_FORMATS,
  YEARBOOK_CARDS,
  type YearbookCard,
  type YearbookTheme,
} from "@/lib/yearbook-artwork";
import { cinemaYearCard, CINEMA_YEAR_CHAPTERS } from "@/lib/cinema-year";
import { trapDialogFocus } from "@/lib/dialog-focus";
import type { WrappedData } from "./wrapped-experience";

/* ============================================
   TYPES
============================================ */

type Props = {
  data: WrappedData;
  onClose: () => void;
  initialSlide?: number;
};

type Format = "story" | "post" | "square";

type CardType = YearbookCard;

const FORMATS = YEARBOOK_FORMATS;

const CARDS = YEARBOOK_CARDS.map((item) => ({
  id: item.id,
  title: item.label,
  icon: {
    summary: Clapperboard,
    time: Clock3,
    genre: Sparkles,
    movie: Star,
    achievements: Trophy,
    intro: Clapperboard,
    first: ImageIcon,
    watches: Clapperboard,
    months: Clock3,
    runtime: Clock3,
  }[item.id],
}));

export default function WrappedShare({
  data,
  onClose,
  initialSlide = CINEMA_YEAR_CHAPTERS.length - 1,
}: Props) {
  const [format, setFormat] = useState<Format>("story");
  const [card, setCard] = useState<CardType>(() =>
    cinemaYearCard(initialSlide),
  );

  const [theme, setTheme] = useState<YearbookTheme>("premiere");
  const [showName, setShowName] = useState(true);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [missingPosters, setMissingPosters] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);

  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current,
      trigger =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  /* Preview generation */

  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";

    async function generate() {
      setBusy(true);
      setMessage("");
      setPreview("");
      setImageBlob(null);
      setMissingPosters([]);

      try {
        const missing: string[] = [];
        const blob = await renderYearbookArtwork(
          data,
          format,
          card,
          theme,
          showName,
          missing,
        );

        if (cancelled) return;

        objectUrl = URL.createObjectURL(blob);

        setPreview(objectUrl);
        setImageBlob(blob);
        setMissingPosters(missing);
      } catch {
        if (!cancelled) {
          setMessage("Не удалось создать изображение.");
        }
      } finally {
        if (!cancelled) {
          setBusy(false);
        }
      }
    }

    generate();

    return () => {
      cancelled = true;

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [data, format, card, theme, showName, revision]);

  /* Download */

  const download = useCallback(() => {
    if (!imageBlob) return;

    const url = URL.createObjectURL(imageBlob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `moviemovie-wrapped-${data.year}-${card}-${format}.png`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    setMessage("PNG готов! Скачивание началось.");
  }, [imageBlob, data.year, card, format]);

  /* Native share */

  async function nativeShare() {
    if (!imageBlob) return;
    setMessage("");

    const file = new File([imageBlob], `moviemovie-wrapped-${data.year}.png`, {
      type: "image/png",
    });

    try {
      if (
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `Мой moviemovie Wrapped ${data.year}`,
          text: "Это был мой киногод! 🎬",
        });

        return;
      }

      setMessage(
        "Браузер не поддерживает отправку PNG. Скачай изображение и опубликуй его вручную.",
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }

      setMessage("Не удалось открыть меню публикации.");
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="wshare-backdrop cinema-year-share"
      aria-label="Карточка киногода"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={trapDialogFocus}
    >
      <style>{`
        .wshare-backdrop {
          position: fixed;
          inset: 0;
          z-index: 100001;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          background: rgba(5,5,10,.88);
          backdrop-filter: blur(15px);
          color: #fff;
        }

        .wshare-modal {
          display: flex;
          flex-direction: column;
          width: min(1080px, 100%);
          max-height: 94dvh;
          overflow: hidden;
          background: #1c1c24;
          border: 1px solid rgba(255,255,255,.13);
          border-radius: 25px;
          box-shadow: 0 30px 90px rgba(0,0,0,.35);
        }

        .wshare-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 24px 28px;
          border-bottom: 1px solid rgba(255,255,255,.1);
        }

        .wshare-header h2 {
          margin: 0;
          font-size: 21px;
          font-weight: 900;
        }

        .wshare-header p {
          margin: 6px 0 0;
          color: #a4a4b1;
          font-size: 13px;
        }

        .wshare-close {
          display: grid;
          place-items: center;
          width: 39px;
          height: 39px;
          background: rgba(255,255,255,.08);
          color: #fff;
          border: 0;
          border-radius: 50%;
          cursor: pointer;
        }

        .wshare-body {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 30px;
          min-height: 0;
          overflow-y: auto;
          padding: 28px;
        }

        .wshare-preview {
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 450px;
          padding: 25px;
          background: #111117;
          border-radius: 17px;
        }

        .wshare-preview img {
          display: block;
          max-width: 100%;
          max-height: 60dvh;
          object-fit: contain;
          border-radius: 8px;
          box-shadow: 0 20px 55px rgba(0,0,0,.35);
        }

        .wshare-loading {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 14px;
          color: #aaa;
          font-size: 13px;
        }

        .wshare-spin {
          animation: wshare-spin 1s linear infinite;
          color: #d8ff63;
        }

        @keyframes wshare-spin {
          to { transform: rotate(360deg); }
        }

        .wshare-controls {
          display: flex;
          flex-direction: column;
          gap: 25px;
        }

        .wshare-label {
          margin-bottom: 12px;
          font-size: 12px;
          font-weight: 900;
          color: #a9a9b7;
          letter-spacing: 1px;
          text-transform: uppercase;
        }

        .wshare-options {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
        }

        .wshare-option {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 15px;
          color: #dedee6;
          background: #292934;
          border: 1px solid transparent;
          border-radius: 11px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: .2s;
        }

        .wshare-option.active {
          color: #141414;
          background: #d8ff63;
          border-color: #d8ff63;
        }

        .wshare-format-info {
          margin-top: 12px;
          font-size: 12px;
          color: #9292a0;
        }

        .wshare-actions {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-top: auto;
        }

        .wshare-primary,
        .wshare-secondary {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 11px;
          min-height: 50px;
          padding: 13px;
          border: 0;
          border-radius: 12px;
          font-size: 14px;
          font-weight: 900;
          cursor: pointer;
        }

        .wshare-primary {
          background: #d8ff63;
          color: #161616;
        }

        .wshare-secondary {
          background: #343440;
          color: #fff;
        }

        .wshare-primary:disabled,
        .wshare-secondary:disabled {
          opacity: .4;
          cursor: not-allowed;
        }

        .wshare-message {
          padding: 12px 14px;
          border-radius: 10px;
          color: #d8ff63;
          background: rgba(216,255,99,.08);
          font-size: 12px;
          line-height: 1.6;
        }

        .wshare-note {
          font-size: 12px;
          line-height: 1.6;
          color: #9292a0;
        }

        @media (max-width: 720px) {
          .wshare-backdrop {
            padding: 0;
          }

          .wshare-modal {
            width: 100%;
            height: 100dvh;
            max-height: none;
            border-radius: 0;
          }

          .wshare-header {
            padding: 18px;
          }

          .wshare-header h2 {
            font-size: 18px;
          }

          .wshare-body {
            display: flex;
            flex-direction: column;
            gap: 22px;
            padding: 17px;
          }

          .wshare-preview {
            min-height: 260px;
            padding: 15px;
          }

          .wshare-preview img {
            max-height: 42dvh;
          }

          .wshare-option {
            padding: 11px;
            font-size: 12px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .wshare-backdrop * {
            animation: none !important;
            transition: none !important;
          }
        }
      `}</style>

      <div className="wshare-modal">
        <div className="wshare-header">
          <div>
            <span className="eyebrow">ПОСЛЕДНИЙ КАДР · {data.year}</span>
            <h2>Твой киногод. Твоя обложка.</h2>
            <p>
              Выбери содержание и формат. Публикация — только по твоему желанию.
            </p>
          </div>

          <button
            className="wshare-close"
            onClick={onClose}
            aria-label="Закрыть"
          >
            <X size={21} />
          </button>
        </div>

        <div className="wshare-body">
          <div className="wshare-preview">
            {busy ? (
              <div className="wshare-loading">
                <Loader2 className="wshare-spin" size={34} />
                Создаём твою карточку...
              </div>
            ) : preview ? (
              <img src={preview} alt="Предпросмотр Wrapped" />
            ) : (
              <div className="wshare-loading">
                <ImageIcon size={34} />
                Предпросмотр недоступен
                <button
                  className="wshare-secondary"
                  onClick={() => setRevision((value) => value + 1)}
                >
                  Повторить создание
                </button>
              </div>
            )}
          </div>

          <div className="wshare-controls">
            <div>
              <div className="wshare-label">01 / Выбери карточку</div>

              <div className="wshare-options">
                {CARDS.map((item) => (
                  <button
                    key={item.id}
                    className={
                      card === item.id
                        ? "wshare-option active"
                        : "wshare-option"
                    }
                    aria-pressed={card === item.id}
                    onClick={() => setCard(item.id)}
                  >
                    <item.icon size={16} aria-hidden="true" />
                    {item.title}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="wshare-label">02 / Формат изображения</div>

              <div className="wshare-options">
                <button
                  className={
                    format === "story"
                      ? "wshare-option active"
                      : "wshare-option"
                  }
                  aria-pressed={format === "story"}
                  onClick={() => setFormat("story")}
                >
                  <Smartphone size={17} />
                  История
                </button>

                <button
                  className={
                    format === "post" ? "wshare-option active" : "wshare-option"
                  }
                  aria-pressed={format === "post"}
                  onClick={() => setFormat("post")}
                >
                  <RectangleVertical size={17} />
                  Пост
                </button>

                <button
                  className={
                    format === "square"
                      ? "wshare-option active"
                      : "wshare-option"
                  }
                  aria-pressed={format === "square"}
                  onClick={() => setFormat("square")}
                >
                  <Square size={17} />
                  Квадрат
                </button>
              </div>

              <div className="wshare-format-info">
                {FORMATS[format].width} × {FORMATS[format].height} px · PNG
              </div>
            </div>

            <div className="yearbook-customize">
              <div className="wshare-label">03 / Твоё оформление</div>
              <div
                className="wshare-options"
                role="group"
                aria-label="Оформление карточки"
              >
                {YEARBOOK_THEMES.map((item) => (
                  <button
                    key={item.id}
                    className={`wshare-option yearbook-swatch ${theme === item.id ? "active" : ""}`}
                    aria-pressed={theme === item.id}
                    onClick={() => setTheme(item.id)}
                  >
                    <i
                      style={{ background: item.bg, borderColor: item.sticker }}
                    />
                    {item.label}
                  </button>
                ))}
              </div>
              <label className="yearbook-privacy">
                <input
                  type="checkbox"
                  checked={showName}
                  onChange={(event) => setShowName(event.target.checked)}
                />
                Показывать моё имя на карточке
              </label>
              <p className="wshare-note">
                {format === "story"
                  ? "9:16 · Важное — в центре, вдали от панелей сторис."
                  : "Тот же дизайн, адаптированный под ленту."}{" "}
                Предпросмотр и скачиваемый PNG совпадают.
              </p>
            </div>
            <div className="wshare-actions">
              <div className="wshare-label">04 / В твою историю</div>

              <button
                className="wshare-primary"
                onClick={download}
                disabled={busy || !imageBlob}
              >
                <ArrowDownToLine size={19} />
                Скачать PNG
              </button>

              <button
                className="wshare-secondary"
                onClick={nativeShare}
                disabled={busy || !imageBlob}
              >
                <Share2 size={19} />
                Поделиться изображением
              </button>

              {missingPosters.length > 0 && (
                <div className="wshare-message" role="status">
                  Не удалось загрузить постеры: {missingPosters.join(", ")}. На
                  карточке сохранены названия.
                  <button
                    type="button"
                    className="wshare-secondary"
                    disabled={busy}
                    onClick={() => setRevision((value) => value + 1)}
                  >
                    Повторить загрузку постеров
                  </button>
                </div>
              )}
              {message && (
                <div className="wshare-message" role="status">
                  {message}
                </div>
              )}

              <div className="wshare-note">
                Изображение можно опубликовать в Telegram, MAX, ВКонтакте,
                Instagram или Discord. Доступность прямой отправки зависит от
                браузера и приложения.
              </div>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
