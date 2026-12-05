'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaTelegramPlane, FaVk, FaInstagram, FaDiscord } from 'react-icons/fa';
import {
  X,
  Check,
  Copy,
  Download,
  Share2,
  Link2,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  ArrowUpRight,
} from 'lucide-react';
import logo from '../../../public/brand/moviemovie-logo.png';
import { downloadCinemaCard } from '@/lib/cinema-card-export';
import { shareCardPng, shareImageData } from '@/lib/share-card-export';
import {
  renderShareCardSvg,
  resolveShareUrl,
  shareSocialLinks,
  shareCardDimensions,
  SHARE_CARD_THEMES,
  SHARE_CONTENT_LABELS,
  type ShareContent,
  type ShareCardFormat,
  type ShareCardTheme,
} from '@/lib/share-card';
import './share-studio.css';
export type { ShareContent } from '@/lib/share-card';

type Props = { content: ShareContent; onClose: () => void };
export default function ShareCenter(props: Props) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <ShareDialog key={JSON.stringify(props.content)} {...props} />,
    document.body,
  );
}

function ShareDialog({ content, onClose }: Props) {
  const [theme, setTheme] = useState<ShareCardTheme>('aurora');
  const [format, setFormat] = useState<ShareCardFormat>('post');
  const [assetAttempt, setAssetAttempt] = useState(0);
  const [pngAttempt, setPngAttempt] = useState(0);
  const [assets, setAssets] = useState<{
    attempt: number;
    poster: string;
    logo: string;
    missingPoster: boolean;
    missingLogo: boolean;
  } | null>(null);
  const [result, setResult] = useState<{
    svg: string;
    attempt: number;
    blob: Blob;
    url: string;
  } | null>(null);
  const [failure, setFailure] = useState<{
    svg: string;
    attempt: number;
  } | null>(null);
  const [busy, setBusy] = useState('');
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const alive = useRef(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId(),
    linkHelp = useId();
  const [url] = useState(() =>
    resolveShareUrl(content.url, window.location.origin),
  );
  const socials = shareSocialLinks(url, content.title);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    alive.current = true;
    const previous = document.activeElement as HTMLElement | null;
    const node = dialog.current;
    node?.showModal();
    return () => {
      alive.current = false;
      node?.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const [poster, brand] = await Promise.allSettled([
        content.image
          ? shareImageData(content.image, controller.signal)
          : Promise.resolve(''),
        shareImageData(
          typeof logo === 'string' ? logo : logo.src,
          controller.signal,
        ),
      ]);
      if (controller.signal.aborted) return;
      setAssets({
        attempt: assetAttempt,
        poster: poster.status === 'fulfilled' ? poster.value : '',
        logo: brand.status === 'fulfilled' ? brand.value : '',
        missingPoster: !!content.image && poster.status === 'rejected',
        missingLogo: brand.status === 'rejected',
      });
    };
    void load();
    return () => controller.abort();
  }, [content.image, assetAttempt]);

  const assetsReady = assets?.attempt === assetAttempt;
  const svg = useMemo(
    () =>
      renderShareCardSvg(content, {
        theme,
        format,
        url,
        posterData: assets?.poster,
        logoData: assets?.logo,
      }),
    [content, theme, format, url, assets],
  );
  const { width, height } = shareCardDimensions(format);
  const ready =
    assetsReady && result?.svg === svg && result.attempt === pngAttempt;
  const failed =
    assetsReady && failure?.svg === svg && failure.attempt === pngAttempt;
  useEffect(() => {
    if (!assetsReady) return;
    const controller = new AbortController();
    let objectUrl = '';
    shareCardPng(svg, format, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setResult({ svg, attempt: pngAttempt, blob, url: objectUrl });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setFailure({ svg, attempt: pngAttempt });
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [svg, format, pngAttempt, assetsReady]);

  const focusTheme = () =>
    dialog.current
      ?.querySelector<HTMLButtonElement>(
        '.share-studio-themes button[aria-pressed="true"]',
      )
      ?.focus();
  const filename = `moviemovie-${content.type}-${format}.png`;
  const shareText = `${content.title} — moviemovie`;
  const writeLink = async () => {
    if (!url)
      return 'Ссылка недоступна. Закрой окно и открой материал ещё раз.';
    try {
      await navigator.clipboard.writeText(url);
      if (alive.current) setCopied(true);
      return 'Ссылка скопирована. Её можно вставить в сообщение.';
    } catch {
      return 'Буфер обмена недоступен. Выдели и скопируй ссылку в поле ниже.';
    }
  };
  const perform = async (
    name: string,
    action: () => Promise<string | undefined>,
  ) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(name);
    setMessage('');
    setCopied(false);
    try {
      const next = await action();
      if (alive.current && next) setMessage(next);
    } catch (error) {
      if (
        alive.current &&
        !(error instanceof DOMException && error.name === 'AbortError')
      )
        setMessage(
          'Не удалось открыть отправку. Можно скопировать ссылку или скачать PNG вручную.',
        );
    } finally {
      pending.current = false;
      if (alive.current) setBusy('');
    }
  };
  const save = () => {
    if (!ready || !result) return;
    downloadCinemaCard(result.blob, filename);
    setMessage('PNG передан в загрузки. Прикрепи его к сообщению или истории.');
  };
  const sendImage = () =>
    perform('image', async () => {
      if (!ready || !result) return;
      const file = new File([result.blob], filename, { type: 'image/png' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: content.title,
          text: shareText,
        });
        return 'Карточка передана в меню устройства.';
      }
      downloadCinemaCard(result.blob, filename);
      return 'Браузер не отправляет файлы напрямую. PNG скачан — прикрепи его вручную.';
    });

  return (
    <dialog
      ref={dialog}
      className="share-studio"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        closeRef.current();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input, summary',
          ),
        ].filter((node) => node.checkVisibility());
        const first = controls[0],
          last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const box = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom
          )
            closeRef.current();
        }
      }}
    >
      <header className="share-studio-header">
        <div>
          <span className="eyebrow">
            СТУДИЯ <span className="brand-name">moviemovie</span> / ПОДЕЛИТЬСЯ
          </span>
          <h2 id={heading}>
            Хорошее кино <em>хочется передать.</em>
          </h2>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label="Закрыть окно «Поделиться»"
        >
          <X size={21} />
        </button>
      </header>
      <div className="share-studio-layout">
        <section
          className="share-studio-canvas"
          aria-label="Предпросмотр карточки"
        >
          <div className="share-studio-caption">
            <span>
              {SHARE_CARD_THEMES[theme].label} /{' '}
              {format === 'post' ? 'ПОСТ' : 'СТОРИС'}
            </span>
            <span>
              {width} × {height}
            </span>
          </div>
          <div
            className={`share-studio-frame is-${format}`}
            aria-busy={!ready && !failed}
          >
            {ready && result ? (
              <>
                {/* This is the exact downloadable PNG, not a separately optimized poster. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={result.url}
                  width={width}
                  height={height}
                  alt={`Карточка «${content.title}», ${SHARE_CARD_THEMES[theme].label}, ${width} × ${height}`}
                />
              </>
            ) : (
              <div className="share-studio-placeholder" role="status">
                {failed ? (
                  <ImageIcon size={28} />
                ) : (
                  <Loader2 className="share-studio-spinner" size={28} />
                )}
                <b>
                  {failed ? 'Карточка пока не готова' : 'Собираем твой кадр…'}
                </b>
                <span>
                  {failed
                    ? 'Ссылкой можно поделиться уже сейчас.'
                    : 'Предпросмотр и PNG будут одинаковыми.'}
                </span>
                {failed && (
                  <button
                    type="button"
                    className="outline-btn small"
                    onClick={() => {
                      focusTheme();
                      setPngAttempt((value) => value + 1);
                    }}
                  >
                    <RotateCcw size={14} />
                    Повторить подготовку PNG
                  </button>
                )}
              </div>
            )}
          </div>
          <p className="share-studio-preview-note">
            Здесь — тот самый PNG, который попадёт в загрузки: название, подпись
            и обложка. Текст описания не добавляется.
          </p>
        </section>
        <div className="share-studio-controls">
          <div className="share-studio-subject">
            <span className="eyebrow">
              {SHARE_CONTENT_LABELS[content.type]}
            </span>
            <h3>{content.title}</h3>
            {content.subtitle && <p>{content.subtitle}</p>}
          </div>
          <fieldset>
            <legend>01 / НАСТРОЕНИЕ КАРТОЧКИ</legend>
            <div className="share-studio-themes">
              {(Object.keys(SHARE_CARD_THEMES) as ShareCardTheme[]).map(
                (key) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={theme === key}
                    onClick={() => {
                      setTheme(key);
                      setPngAttempt((value) => value + 1);
                      setMessage('');
                    }}
                  >
                    <span
                      style={{
                        background: `linear-gradient(135deg,${SHARE_CARD_THEMES[key].background},${SHARE_CARD_THEMES[key].accent})`,
                      }}
                    >
                      {theme === key && <Check size={17} />}
                    </span>
                    <b>{SHARE_CARD_THEMES[key].label}</b>
                  </button>
                ),
              )}
            </div>
          </fieldset>
          <fieldset>
            <legend>02 / ФОРМАТ</legend>
            <div className="share-studio-formats">
              {(['post', 'story'] as const).map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={format === key}
                  onClick={() => {
                    setFormat(key);
                    setPngAttempt((value) => value + 1);
                    setMessage('');
                  }}
                >
                  <span className={`share-studio-format-icon is-${key}`} />
                  <b>{key === 'post' ? 'Пост' : 'Сторис'}</b>
                  <small>1080 × {shareCardDimensions(key).height}</small>
                </button>
              ))}
            </div>
          </fieldset>
          {assetsReady && (assets.missingPoster || assets.missingLogo) && (
            <div className="share-studio-asset-note" role="status">
              <p>
                {assets.missingPoster
                  ? 'Обложка не загрузилась или источник не разрешает экспорт. В PNG показана нейтральная подложка.'
                  : 'Логотип не загрузился. В PNG использовано текстовое название.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  focusTheme();
                  setAssetAttempt((value) => value + 1);
                  setPngAttempt((value) => value + 1);
                }}
              >
                <RotateCcw size={13} />
                Повторить загрузку оформления
              </button>
            </div>
          )}
          <section className="share-studio-export" aria-label="Изображение">
            <span className="eyebrow">03 / КАРТОЧКА ДЛЯ ИСТОРИИ</span>
            <div>
              <button
                type="button"
                className="primary-btn"
                disabled={!ready || !!busy}
                onClick={save}
              >
                <Download size={16} />
                Скачать PNG
              </button>
              <button
                type="button"
                className="outline-btn"
                disabled={!ready || !!busy}
                onClick={sendImage}
              >
                {busy === 'image' ? (
                  <Loader2 size={16} />
                ) : (
                  <Share2 size={16} />
                )}
                Отправить PNG
              </button>
            </div>
          </section>
          <section className="share-studio-link" aria-label="Отправить ссылку">
            <span className="eyebrow">ИЛИ ПРОСТО ПЕРЕДАЙ ССЫЛКУ</span>
            <p>
              Telegram и VK откроют отправку ссылки на материал, а не
              изображения.
            </p>
            <div className="share-studio-networks">
              {socials ? (
                <>
                  <a
                    href={socials.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <FaTelegramPlane aria-hidden="true" size={17} />
                    Telegram
                    <ArrowUpRight size={12} />
                  </a>
                  <a
                    href={socials.vk}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <FaVk aria-hidden="true" size={18} />
                    VK
                    <ArrowUpRight size={12} />
                  </a>
                </>
              ) : (
                <p role="alert">Не удалось подготовить безопасную ссылку.</p>
              )}
              <button
                type="button"
                disabled={!url || !!busy}
                onClick={() =>
                  perform('link', async () => {
                    if (!navigator.share)
                      return `Меню устройства недоступно. ${await writeLink()}`;
                    await navigator.share({
                      title: content.title,
                      text: shareText,
                      url,
                    });
                    return 'Ссылка передана в меню устройства.';
                  })
                }
              >
                <Share2 size={15} />
                Меню устройства
              </button>
            </div>
            <div className="share-studio-url">
              <Link2 size={16} />
              <input
                aria-label="Ссылка на материал"
                aria-describedby={linkHelp}
                value={url}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
              <button
                type="button"
                aria-label="Копировать ссылку"
                disabled={!url || !!busy}
                onClick={() => perform('copy', writeLink)}
              >
                {copied ? <Check size={17} /> : <Copy size={17} />}
              </button>
            </div>
            <p id={linkHelp} className="share-studio-link-help">
              Если копирование недоступно, выдели ссылку в поле вручную.
            </p>
          </section>
          <details className="share-studio-manual">
            <summary>Instagram, Discord и MAX</summary>
            <p>
              Для этих сервисов здесь нет прямой отправки. Скопируй ссылку или
              скачай PNG, затем прикрепи вручную. Ничего не публикуется
              автоматически.
            </p>
            <div>
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noopener noreferrer"
              >
                <FaInstagram aria-hidden="true" />
                Instagram
                <ArrowUpRight size={12} />
              </a>
              <a
                href="https://discord.com/app"
                target="_blank"
                rel="noopener noreferrer"
              >
                <FaDiscord aria-hidden="true" />
                Discord
                <ArrowUpRight size={12} />
              </a>
              <a
                href="https://max.ru/"
                target="_blank"
                rel="noopener noreferrer"
              >
                MAX
                <ArrowUpRight size={12} />
              </a>
            </div>
          </details>
          <p className="share-studio-status" role="status" aria-live="polite">
            {busy
              ? busy === 'copy'
                ? 'Копируем ссылку…'
                : 'Открываем отправку…'
              : message}
          </p>
        </div>
      </div>
    </dialog>
  );
}
