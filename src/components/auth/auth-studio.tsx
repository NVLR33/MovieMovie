'use client';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  X,
  Eye,
  EyeOff,
  Bookmark,
  BookOpen,
  Users,
  AlertCircle,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import BrandLogo from '../shared/brand-logo';
import { authErrorMessage } from '@/lib/auth-errors';
import {
  authFormIssue,
  passwordBytes,
  authResponseMessage,
  authResponseHasUser,
  type AuthFormFields,
  type AuthFormMode,
} from '@/lib/auth-form';
import {
  mountTelegramLogin,
  type TelegramWidgetState,
} from '@/lib/telegram-login-widget';
import './auth-studio.css';

type Props = {
  close: () => void;
  refresh: () => Promise<void>;
  notify: (message: string) => void;
};
export default function AuthStudio(props: Props) {
  if (typeof document === 'undefined') return null;
  return createPortal(<AuthDialog {...props} />, document.body);
}
function AuthDialog({ close, refresh, notify }: Props) {
  const params = useSearchParams();
  const callbackError = params.get('auth')
    ? authErrorMessage(params.get('auth'))
    : '';
  const [error, setError] = useState(callbackError);
  const [errorField, setErrorField] = useState<
    keyof AuthFormFields | undefined
  >();
  const [mode, setMode] = useState<AuthFormMode>('login');
  const [fields, setFields] = useState<AuthFormFields>({
    email: '',
    password: '',
    username: '',
  });
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [widgetAttempt, setWidgetAttempt] = useState(0);
  const botName = process.env.NEXT_PUBLIC_TELEGRAM_BOT_NAME || '';
  const [widgetState, setWidgetState] =
    useState<TelegramWidgetState>('loading');
  const modal = useRef<HTMLDialogElement>(null),
    email = useRef<HTMLInputElement>(null),
    password = useRef<HTMLInputElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null),
    errorBox = useRef<HTMLDivElement>(null),
    telegramHost = useRef<HTMLDivElement>(null);
  const pending = useRef(false),
    alive = useRef(true),
    request = useRef<AbortController | null>(null);
  const callbacks = useRef({ close, refresh, notify });
  const authenticateRef = useRef(authenticate);
  const id = useId();
  useEffect(() => {
    callbacks.current = { close, refresh, notify };
    authenticateRef.current = authenticate;
  });
  useEffect(() => {
    alive.current = true;
    const previous = document.activeElement as HTMLElement | null;
    const node = modal.current;
    node?.showModal();
    if (!callbackError) email.current?.focus();
    return () => {
      alive.current = false;
      request.current?.abort();
      node?.close();
      if (previous?.isConnected) previous.focus();
    };
    // Callback errors initialize this dialog once; changing URL mounts a fresh route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (error) errorBox.current?.focus();
  }, [error]);
  useEffect(() => {
    if (!botName || !telegramHost.current) return;
    return mountTelegramLogin(
      telegramHost.current,
      botName,
      (data) => {
        void authenticateRef.current(
          { action: 'telegram', telegramData: data },
          'Вход через Telegram выполнен',
        );
      },
      (state) => {
        if (alive.current) setWidgetState(state);
      },
    );
  }, [botName, widgetAttempt]);

  function requestClose() {
    if (pending.current) {
      setMessage(
        'Завершаем запрос. Закрыть окно можно после ответа или сообщения об ошибке.',
      );
      return;
    }
    callbacks.current.close();
  }
  async function authenticate(
    payload: Record<string, unknown>,
    success: string,
  ) {
    if (pending.current || !alive.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setErrorField(undefined);
    setMessage('Проверяем данные. Это может занять несколько секунд.');
    closeButton.current?.focus();
    const controller = new AbortController();
    request.current = controller;
    let timedOut = false;
    let confirmed = false;
    let abortRefresh: (() => void) | undefined;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 20000);
    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data: unknown = await response.json().catch((error: unknown) => {
        if (controller.signal.aborted) throw error;
        return null;
      });
      if (!alive.current) return;
      if (!response.ok || !authResponseHasUser(data)) {
        const text = authResponseMessage(
          data,
          'Сервер не подтвердил вход. Попробуй ещё раз или выбери другой способ.',
        );
        setError(text);
        callbacks.current.notify(text);
        return;
      }
      confirmed = true;
      // The app refresh is an existing callback; do not leave this dialog locked
      // forever if that independent snapshot request stalls after authentication.
      await Promise.race([
        callbacks.current.refresh(),
        new Promise<never>((_, reject) => {
          abortRefresh = () =>
            reject(new Error('Authentication refresh interrupted'));
          if (controller.signal.aborted) abortRefresh();
          else
            controller.signal.addEventListener('abort', abortRefresh, {
              once: true,
            });
        }),
      ]);
      if (alive.current) {
        callbacks.current.notify(success);
        callbacks.current.close();
      }
    } catch {
      if (!alive.current) return;
      const text = confirmed
        ? 'Вход подтверждён, но обновление страницы задержалось. Можно закрыть окно и перезагрузить страницу — повторная регистрация не нужна.'
        : timedOut
          ? 'Подтверждение входа не пришло вовремя. Проверь соединение и попробуй снова. Если регистрировался, аккаунт мог уже создаться — попробуй войти.'
          : 'Ошибка соединения. Проверь сеть и попробуй ещё раз. Введённые данные остались в форме.';
      setError(text);
      callbacks.current.notify(
        confirmed
          ? 'Вход подтверждён. Обнови страницу'
          : 'Не удалось подтвердить вход',
      );
    } finally {
      clearTimeout(timer);
      if (abortRefresh)
        controller.signal.removeEventListener('abort', abortRefresh);
      request.current = null;
      pending.current = false;
      if (alive.current) {
        setBusy(false);
        setMessage('');
      }
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending.current) return;
    const issue = authFormIssue(mode, fields);
    if (issue) {
      setError(issue.message);
      setErrorField(issue.field);
      if (error === issue.message) errorBox.current?.focus();
      return;
    }
    void authenticate(
      { action: mode, ...fields },
      mode === 'login' ? 'С возвращением!' : 'Добро пожаловать в moviemovie!',
    );
  };
  const changeMode = (next: AuthFormMode) => {
    if (pending.current) return;
    setMode(next);
    setVisible(false);
    setError(callbackError);
    setErrorField(undefined);
    setMessage('');
  };
  const bytes = passwordBytes(fields.password);
  return (
    <dialog
      ref={modal}
      className="auth-modal auth-studio"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-intro`}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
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
            requestClose();
        }
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled),a[href],input:not(:disabled),summary,iframe',
          ),
        ].filter(
          (node) =>
            node.tabIndex >= 0 &&
            !node.closest('[inert]') &&
            node.checkVisibility(),
        );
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
    >
      <aside className="auth-studio-story" aria-label="Твоя личная киностудия">
        <BrandLogo className="auth-studio-logo" sizes="180px" />
        <div>
          <span className="eyebrow">У КАЖДОГО СВОЁ КИНО</span>
          <h2>
            Твои истории.
            <br />
            <em>Место встречи — здесь.</em>
          </h2>
          <p>Не теряй фильмы, к которым хочется вернуться.</p>
        </div>
        <ul>
          <li>
            <Bookmark size={18} />
            <span>
              <b>Оставляй на потом</b>
              <small>Собирай свой следующий киновечер.</small>
            </span>
          </li>
          <li>
            <BookOpen size={18} />
            <span>
              <b>Веди кинодневник</b>
              <small>Просмотры, оценки и твой путь в кино.</small>
            </span>
          </li>
          <li>
            <Users size={18} />
            <span>
              <b>Находи своих</b>
              <small>Обсуждай истории с другими зрителями.</small>
            </span>
          </li>
        </ul>
        <span className="auth-studio-ticket" aria-hidden="true">
          moviemovie / ЛИЧНЫЙ СЕАНС
        </span>
      </aside>
      <div className="auth-studio-main">
        <header>
          <div>
            <span className="eyebrow">ЛИЧНАЯ КИНОСТУДИЯ</span>
            <h2 id={`${id}-title`}>
              {mode === 'login' ? 'С возвращением!' : 'Присоединяйся к нам.'}
            </h2>
            <p id={`${id}-intro`}>
              {mode === 'login'
                ? 'Войди, чтобы вернуться к своим историям.'
                : 'Создай аккаунт и начни свою киноисторию.'}
            </p>
          </div>
          <button
            ref={closeButton}
            type="button"
            className="modal-close auth-studio-close"
            aria-label="Закрыть окно входа"
            aria-disabled={busy}
            onClick={requestClose}
          >
            <X size={21} />
          </button>
        </header>
        <div
          className="auth-tabs"
          role="group"
          aria-label="Действие с аккаунтом"
        >
          <button
            type="button"
            className={mode === 'login' ? 'selected' : ''}
            aria-pressed={mode === 'login'}
            disabled={busy}
            onClick={() => changeMode('login')}
          >
            Войти
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'selected' : ''}
            aria-pressed={mode === 'register'}
            disabled={busy}
            onClick={() => changeMode('register')}
          >
            Регистрация
          </button>
        </div>
        {error && (
          <div
            className="auth-error-message"
            role="alert"
            ref={errorBox}
            tabIndex={-1}
            id={`${id}-error`}
          >
            <AlertCircle size={18} />
            <div>
              <b>Не удалось продолжить</b>
              <p>{error}</p>
            </div>
          </div>
        )}
        <form onSubmit={submit} aria-busy={busy}>
          <fieldset disabled={busy}>
            <legend className="sr-only">
              {mode === 'login' ? 'Вход по почте' : 'Создание аккаунта'}
            </legend>
            {mode === 'register' && (
              <label htmlFor={`${id}-username`}>
                Имя пользователя
                <input
                  id={`${id}-username`}
                  name="username"
                  autoComplete="nickname"
                  required
                  minLength={3}
                  maxLength={24}
                  value={fields.username}
                  onChange={(event) =>
                    setFields((value) => ({
                      ...value,
                      username: event.target.value,
                    }))
                  }
                  aria-describedby={`${id}-username-help${errorField === 'username' ? ` ${id}-error` : ''}`}
                  aria-invalid={errorField === 'username' || undefined}
                  placeholder="Как к тебе обращаться?"
                />
                <small id={`${id}-username-help`}>
                  От 3 до 24 символов. Это имя увидят в профиле и обсуждениях.
                </small>
              </label>
            )}
            <label htmlFor={`${id}-email`}>
              Электронная почта
              <input
                ref={email}
                id={`${id}-email`}
                name="email"
                type="email"
                autoComplete={mode === 'login' ? 'username' : 'email'}
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
                required
                value={fields.email}
                onChange={(event) =>
                  setFields((value) => ({
                    ...value,
                    email: event.target.value,
                  }))
                }
                aria-invalid={errorField === 'email' || undefined}
                aria-describedby={
                  errorField === 'email' ? `${id}-error` : undefined
                }
                placeholder="you@example.com"
              />
            </label>
            <label htmlFor={`${id}-password`}>Пароль</label>
            <div className="auth-studio-password">
              <input
                ref={password}
                id={`${id}-password`}
                name="password"
                autoCapitalize="none"
                spellCheck={false}
                type={visible ? 'text' : 'password'}
                autoComplete={
                  mode === 'login' ? 'current-password' : 'new-password'
                }
                required
                minLength={mode === 'register' ? 8 : undefined}
                value={fields.password}
                onChange={(event) =>
                  setFields((value) => ({
                    ...value,
                    password: event.target.value,
                  }))
                }
                aria-invalid={errorField === 'password' || undefined}
                aria-describedby={`${id}-password-help${errorField === 'password' ? ` ${id}-error` : ''}`}
                placeholder={
                  mode === 'register'
                    ? 'Придумай пароль от 8 символов'
                    : 'Твой пароль'
                }
              />
              <button
                type="button"
                aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
                aria-pressed={visible}
                onClick={() => {
                  setVisible((value) => !value);
                  password.current?.focus();
                }}
              >
                {visible ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <div
              className="auth-studio-password-help"
              id={`${id}-password-help`}
            >
              <small>
                {mode === 'register'
                  ? 'От 8 символов. Кириллица и эмодзи занимают больше одного байта.'
                  : 'Пароль от аккаунта. Можно вставить из менеджера паролей.'}
              </small>
              <span data-over={bytes > 72}>{bytes} / 72 байта</span>
            </div>
            <button className="primary-btn auth-submit" type="submit">
              {busy ? (
                <>
                  <Loader2 size={17} className="auth-studio-spinner" />
                  Проверяем данные…
                </>
              ) : (
                <>
                  {mode === 'login'
                    ? 'Войти в киновселенную'
                    : 'Создать аккаунт'}
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </fieldset>
        </form>
        <p className="auth-studio-status" role="status" aria-live="polite">
          {message}
        </p>
        <div className="auth-studio-separator">или другим способом</div>
        <div
          className="auth-studio-providers"
          aria-label="Другие способы входа"
        >
          {/* OAuth needs a document redirect and state cookie, never an RSC fetch. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/api/oauth/yandex"
            className="auth-studio-yandex"
            aria-disabled={busy}
            tabIndex={busy ? -1 : 0}
            onClick={(event) => {
              if (pending.current) event.preventDefault();
            }}
          >
            <b aria-hidden="true">Я</b>
            <span>
              Яндекс ID<small>Перейти на страницу входа</small>
            </span>
            <ArrowRight size={15} />
          </a>
          <div
            className="auth-studio-telegram"
            aria-busy={!!botName && widgetState === 'loading'}
          >
            <span>Telegram</span>
            {botName ? (
              <>
                <div
                  ref={telegramHost}
                  className="auth-studio-telegram-widget"
                  inert={busy}
                />
                {widgetState === 'loading' && (
                  <small>Загружаем виджет Telegram…</small>
                )}
                {widgetState === 'failed' && (
                  <div className="auth-studio-widget-error">
                    <small>
                      Виджет не загрузился. Можно войти по почте или повторить.
                    </small>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setWidgetState('loading');
                        setWidgetAttempt((value) => value + 1);
                      }}
                    >
                      <RotateCcw size={13} />
                      Повторить Telegram
                    </button>
                  </div>
                )}
              </>
            ) : (
              <small>Вход через Telegram не настроен на этом сайте.</small>
            )}
          </div>
        </div>
        <details className="auth-studio-help">
          <summary tabIndex={busy ? -1 : 0}>Не получается войти?</summary>
          <p>
            Проверь почту, раскладку и способ, которым создавал аккаунт. Вход
            через провайдера и вход с паролем — разные способы; не у каждого
            аккаунта есть пароль.
          </p>
          <p>
            Автоматического восстановления пароля здесь пока нет. Сообщение об
            ошибке можно передать администратору. Никому не отправляй свой
            пароль.
          </p>
        </details>
        <p className="auth-studio-security">
          <ShieldCheck size={14} />
          <span>
            Черновик не записывается в хранилище сайта. При закрытии окна
            введённые данные очищаются.
          </span>
        </p>
      </div>
    </dialog>
  );
}
