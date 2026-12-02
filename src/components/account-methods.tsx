'use client';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Check, KeyRound, Mail, Send, ShieldCheck, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import type { AccountMethods } from '@/lib/account-methods';
import { browserStorage } from '@/lib/browser-preferences';
import {
  mountTelegramLogin,
  type TelegramWidgetState,
} from '@/lib/telegram-login-widget';

type MethodsContext = {
  snapshot: AccountMethods | null;
  error: string;
  notice: string;
  busy: boolean;
  reload: () => void;
  post: (body: Record<string, unknown>) => Promise<boolean>;
  go: (path: string) => void;
  auth: () => void;
  userId: number | null;
};
const Context = createContext<MethodsContext | null>(null);
export function AccountMethodsProvider({
  userId,
  go,
  auth,
  authOpen,
  children,
}: {
  userId: number | null;
  go: (path: string) => void;
  auth: () => void;
  authOpen: boolean;
  children: ReactNode;
}) {
  const [snapshot, setSnapshot] = useState<AccountMethods | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false);
  const mounted = useRef(true),
    pending = useRef(false),
    request = useRef<AbortController | null>(null),
    serial = useRef(0);
  const reload = useCallback(async () => {
    if (!userId || pending.current) return;
    request.current?.abort();
    const abort = new AbortController();
    request.current = abort;
    const n = ++serial.current;
    try {
      const response = await fetch('/api/account-methods', {
        cache: 'no-store',
        signal: abort.signal,
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Не удалось загрузить способы входа');
      if (mounted.current && !abort.signal.aborted && n === serial.current) {
        setSnapshot(data);
        setError('');
      }
    } catch (e) {
      if (mounted.current && !abort.signal.aborted && n === serial.current)
        setError(
          e instanceof Error && e.name === 'TimeoutError'
            ? 'Сервер отвечает слишком долго. Обнови способы входа: запрос мог успеть сохраниться.'
            : e instanceof Error
              ? e.message
              : 'Ошибка соединения',
        );
    }
  }, [userId]);
  useEffect(() => {
    mounted.current = true;
    const initial = setTimeout(() => void reload(), 0);
    const focus = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', focus);
    const interval = setInterval(focus, 60000);
    return () => {
      mounted.current = false;
      request.current?.abort();
      clearTimeout(initial);
      clearInterval(interval);
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [reload, authOpen]);
  const post = async (body: Record<string, unknown>) => {
    if (pending.current) return false;
    pending.current = true;
    request.current?.abort();
    serial.current++;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/account-methods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30000),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Не удалось подключить способ входа');
      if (!mounted.current) return false;
      if (body.action === 'yandex') {
        if (
          typeof data.url !== 'string' ||
          !data.url.startsWith('/api/oauth/yandex?link=')
        )
          throw new Error('Неверный адрес авторизации');
        window.location.assign(data.url);
        return true;
      }
      setSnapshot(data);
      setNotice(
        body.action === 'email-request'
          ? 'Код отправлен. Проверь почту и папку «Спам».'
          : 'Запасной способ входа подключён. Профиль, коллекции и история остались прежними.',
      );
      return true;
    } catch (e) {
      if (mounted.current)
        setError(
          e instanceof Error && e.name === 'TimeoutError'
            ? 'Сервер отвечает слишком долго. Обнови способы входа: запрос мог успеть сохраниться.'
            : e instanceof Error
              ? e.message
              : 'Ошибка соединения',
        );
      return false;
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <Context.Provider
      value={{
        snapshot,
        error,
        notice,
        busy,
        reload: () => void reload(),
        post,
        go,
        auth,
        userId,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function AccountBackupReminder() {
  const context = useContext(Context),
    [hidden, setHidden] = useState(
      () =>
        Number(
          browserStorage.getItem(`mg_backup_later:${context?.userId}`) || 0,
        ) > Date.now(),
    );
  if (!context?.userId || !context.snapshot?.needsBackup || hidden) return null;
  return (
    <aside
      className="account-backup-reminder"
      aria-label="Запасной способ входа"
    >
      <ShieldCheck size={21} />
      <div>
        <b>Сохрани доступ к своему кино.</b>
        <span>
          {context.snapshot.telegram
            ? 'Привяжи почту с паролем или Яндекс — на случай потери доступа к Telegram.'
            : 'Привяжи Telegram — он станет запасным входом в тот же профиль.'}
        </span>
      </div>
      <button
        type="button"
        className="outline-btn small"
        onClick={() => context.go('/profile?section=security')}
      >
        Настроить вход
      </button>
      <button
        type="button"
        className="account-backup-later"
        aria-label="Напомнить через 7 дней"
        title="Напомнить через 7 дней"
        onClick={() => {
          browserStorage.setItem(
            `mg_backup_later:${context.userId}`,
            String(Date.now() + 7 * 86400000),
          );
          setHidden(true);
        }}
      >
        <X size={17} />
      </button>
    </aside>
  );
}
export function AccountMethodsSettings() {
  const context = useContext(Context),
    params = useSearchParams();
  const [mail, setMail] = useState(''),
    [password, setPassword] = useState(''),
    [code, setCode] = useState(''),
    [sent, setSent] = useState(false),
    [emailOpen, setEmailOpen] = useState(false),
    [telegram, setTelegram] = useState(false),
    [attempt, setAttempt] = useState(0),
    [widget, setWidget] = useState<TelegramWidgetState>('loading');
  const host = useRef<HTMLDivElement>(null),
    postRef = useRef(context?.post);
  useEffect(() => {
    postRef.current = context?.post;
  });
  const id = useId();
  const botName = process.env.NEXT_PUBLIC_TELEGRAM_BOT_NAME || '';
  useEffect(() => {
    if (!telegram || !botName || !host.current) return;
    return mountTelegramLogin(
      host.current,
      botName,
      (data) => {
        void postRef
          .current?.({ action: 'telegram', telegramData: data })
          .then((ok) => {
            if (ok) setTelegram(false);
          });
      },
      setWidget,
    );
  }, [telegram, botName, attempt]);
  if (!context) return null;
  const { snapshot, error, notice, busy, reload, post, auth } = context;
  const callback = params.get('linkError');
  const callbackError =
    callback === 'account'
      ? 'Этот Яндекс ID уже принадлежит другому профилю. Автоматического объединения нет.'
      : callback === 'cancelled'
        ? 'Привязка Яндекса отменена. Ничего не изменилось.'
        : callback === 'config'
          ? 'Яндекс пока не настроен на сервере.'
          : callback
            ? 'Не удалось подтвердить привязку Яндекса. Начни заново из этого раздела.'
            : '';
  return (
    <section
      className="account-methods"
      aria-labelledby="account-methods-title"
    >
      <header>
        <span className="eyebrow">
          <KeyRound size={15} /> ДОСТУП К ТВОЕМУ КИНО
        </span>
        <h2 id="account-methods-title">Способы входа</h2>
        <p>
          Один профиль, несколько ключей. Запасной вход сохранит доступ к
          коллекциям и истории, если основной сервис окажется недоступен.
        </p>
        <p className="account-methods-note">
          Это не двухфакторная защита: при входе достаточно одного подключённого
          способа. Привязку можно отложить.
        </p>
      </header>
      {callbackError && (
        <p role="alert" className="account-methods-message">
          {callbackError}
        </p>
      )}
      {params.get('linked') === 'yandex' && snapshot?.yandex && (
        <p role="status" className="account-methods-message">
          Яндекс подключён к этому профилю.
        </p>
      )}
      {error && (
        <p role="alert" className="account-methods-message">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="account-methods-message">
          {notice}
        </p>
      )}
      {!snapshot ? (
        <button type="button" className="outline-btn" onClick={reload}>
          Загрузить способы входа
        </button>
      ) : (
        <>
          <div
            className={`account-backup-status ${snapshot.needsBackup ? '' : 'is-ready'}`}
          >
            <ShieldCheck size={25} />
            <div>
              <b>
                {snapshot.needsBackup
                  ? 'Стоит добавить запасной ключ'
                  : 'Запасной вход готов'}
              </b>
              <p>
                {snapshot.needsBackup
                  ? snapshot.telegram
                    ? 'Добавь почту с паролем или Яндекс.'
                    : 'Добавь Telegram к почте или Яндексу.'
                  : 'Telegram и почта с паролем или Яндекс ведут в один и тот же профиль.'}
              </p>
            </div>
          </div>
          {!snapshot.recent && (
            <div className="account-methods-reauth">
              <b>Сначала подтверди, что это ты.</b>
              <p>
                Повтори вход в этот же профиль любым уже подключённым способом.
                Новые ключи можно добавлять в течение 10 минут после входа.
              </p>
              <button
                className="outline-btn"
                type="button"
                onClick={() => {
                  setTelegram(false);
                  auth();
                }}
              >
                Повторить вход
              </button>
              <button className="outline-btn" type="button" onClick={reload}>
                Я уже вошёл — обновить
              </button>
            </div>
          )}
          <div className="account-method-cards">
            <article>
              <div>
                <Send size={23} />
                <h3>Telegram</h3>
                <span>
                  {snapshot.telegram ? (
                    <>
                      <Check size={14} /> Подключён
                    </>
                  ) : (
                    'Не подключён'
                  )}
                </span>
              </div>
              <p>
                Вход через официальный виджет Telegram. Пароль Telegram и коды
                из чатов на сайте не нужны.
              </p>
              {!snapshot.telegram && (
                <>
                  <button
                    type="button"
                    className="outline-btn"
                    disabled={
                      busy || !snapshot.recent || !snapshot.available.telegram
                    }
                    aria-describedby={
                      !snapshot.available.telegram
                        ? `${id}-telegram-unavailable`
                        : undefined
                    }
                    aria-expanded={telegram}
                    onClick={() => setTelegram((value) => !value)}
                  >
                    {telegram ? 'Скрыть виджет' : 'Подключить Telegram'}
                  </button>
                  {!snapshot.available.telegram && (
                    <small
                      id={`${id}-telegram-unavailable`}
                      className="account-method-unavailable"
                    >
                      Telegram пока не настроен на сайте. Подключение станет
                      доступно после настройки администратором.
                    </small>
                  )}
                  {telegram && snapshot.available.telegram && (
                    <div className="account-telegram-widget">
                      <div ref={host} />
                      {widget === 'loading' && (
                        <small role="status">Загружаем Telegram…</small>
                      )}
                      {widget === 'failed' && (
                        <>
                          <p>
                            Виджет не загрузился. Проверь блокировщик или
                            попробуй позже.
                          </p>
                          <button
                            className="outline-btn small"
                            type="button"
                            onClick={() => {
                              setWidget('loading');
                              setAttempt((n) => n + 1);
                            }}
                          >
                            Повторить виджет
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
            </article>
            <article>
              <div>
                <b className="account-yandex-mark">Я</b>
                <h3>Яндекс</h3>
                <span>
                  {snapshot.yandex ? (
                    <>
                      <Check size={14} /> Подключён
                    </>
                  ) : (
                    'Не подключён'
                  )}
                </span>
              </div>
              <p>
                Подтверди свой Яндекс ID на странице Яндекса. Совпадение почты
                не объединяет разные профили.
              </p>
              {!snapshot.yandex && (
                <>
                  <button
                    type="button"
                    className="outline-btn"
                    disabled={
                      busy || !snapshot.recent || !snapshot.available.yandex
                    }
                    aria-describedby={
                      !snapshot.available.yandex
                        ? `${id}-yandex-unavailable`
                        : undefined
                    }
                    onClick={() => void post({ action: 'yandex' })}
                  >
                    Подключить Яндекс
                  </button>
                  {!snapshot.available.yandex && (
                    <small
                      id={`${id}-yandex-unavailable`}
                      className="account-method-unavailable"
                    >
                      Яндекс пока не настроен на сайте. Подключение станет
                      доступно после настройки администратором.
                    </small>
                  )}
                </>
              )}
            </article>
            <article>
              <div>
                <Mail size={23} />
                <h3>Почта и пароль</h3>
                <span>
                  {snapshot.email ? (
                    <>
                      <Check size={14} /> Подключены
                    </>
                  ) : (
                    'Не подключены'
                  )}
                </span>
              </div>
              <p>
                {snapshot.email ||
                  'Подтверди почту кодом из письма и задай отдельный пароль для moviemovie. Не используй пароль от почтового ящика.'}
              </p>
              {!snapshot.email && (
                <>
                  <button
                    type="button"
                    className="outline-btn"
                    disabled={
                      busy || !snapshot.recent || !snapshot.available.email
                    }
                    aria-describedby={
                      !snapshot.available.email
                        ? `${id}-email-unavailable`
                        : undefined
                    }
                    aria-expanded={emailOpen}
                    onClick={() => {
                      setEmailOpen((value) => !value);
                      setPassword('');
                      setCode('');
                      setSent(false);
                    }}
                  >
                    {emailOpen ? 'Скрыть форму' : 'Подключить почту'}
                  </button>
                  {!snapshot.available.email && (
                    <small
                      id={`${id}-email-unavailable`}
                      className="account-method-unavailable"
                    >
                      Отправка писем пока не настроена на сайте. Подключение
                      почты станет доступно после настройки администратором.
                    </small>
                  )}
                  {snapshot.available.email && emailOpen && (
                    <>
                      <form
                        aria-label="Привязать почту"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void post({
                            action: 'email-request',
                            email: mail,
                            password,
                          }).then((ok) => {
                            setPassword('');
                            if (ok) setSent(true);
                          });
                        }}
                      >
                        <label>
                          Почта
                          <input
                            required
                            type="email"
                            autoComplete="email"
                            maxLength={254}
                            value={mail}
                            disabled={busy || !snapshot.recent}
                            onChange={(e) => {
                              setMail(e.target.value);
                              setSent(false);
                            }}
                          />
                        </label>
                        <label>
                          Новый пароль для moviemovie
                          <input
                            required
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            value={password}
                            disabled={busy || !snapshot.recent}
                            onChange={(e) => setPassword(e.target.value)}
                          />
                        </label>
                        <button
                          className="outline-btn"
                          type="submit"
                          disabled={busy || !snapshot.recent}
                        >
                          {sent
                            ? 'Отправить новый код'
                            : 'Получить код на почту'}
                        </button>
                      </form>
                      {!sent && (
                        <button
                          type="button"
                          className="outline-btn small account-code-ready"
                          disabled={busy || !snapshot.recent}
                          onClick={() => setSent(true)}
                        >
                          У меня уже есть код
                        </button>
                      )}
                      {sent && (
                        <form
                          aria-label="Подтвердить почту"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void post({ action: 'email-confirm', code }).then(
                              (ok) => {
                                if (ok) {
                                  setCode('');
                                  setPassword('');
                                  setMail('');
                                  setSent(false);
                                }
                              },
                            );
                          }}
                        >
                          <label>
                            Код из письма
                            <input
                              required
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              pattern="[0-9]{6}"
                              maxLength={6}
                              value={code}
                              disabled={busy || !snapshot.recent}
                              onChange={(e) =>
                                setCode(e.target.value.replace(/\D/g, ''))
                              }
                            />
                          </label>
                          <small>
                            Действует 10 минут, не более 5 попыток. Повторная
                            отправка — через минуту.
                          </small>
                          <button
                            className="primary-btn"
                            type="submit"
                            disabled={busy || !snapshot.recent}
                          >
                            Подтвердить почту
                          </button>
                        </form>
                      )}
                    </>
                  )}
                </>
              )}
            </article>
          </div>
          <p className="account-methods-footnote">
            Ни один подключённый способ не отключается автоматически. Здесь
            нельзя перенести ключ из другого профиля, заменить пароль или
            объединить две истории просмотров.
          </p>
        </>
      )}
    </section>
  );
}
