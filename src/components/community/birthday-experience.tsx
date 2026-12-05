'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Cake,
  Gift,
  PartyPopper,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BIRTHDAY_MONTHS,
  birthdayGreeting,
  type BirthdaySnapshot,
} from '@/lib/birthdays';
import { trapDialogFocus } from '@/lib/dialog-focus';
import { wrappedPosterSource } from '@/lib/wrapped-poster';
import MaterialCover from '../movie/material-cover';

type BirthdayContextValue = {
  snapshot: BirthdaySnapshot | null;
  error: string;
  notice: string;
  busy: boolean;
  loading: boolean;
  reload: () => void;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
  open: () => void;
};
const BirthdayContext = createContext<BirthdayContextValue | null>(null);
export function useBirthday() {
  return useContext(BirthdayContext);
}
export function BirthdayProvider({
  userId,
  username,
  children,
}: {
  userId: number | null;
  username?: string;
  children: ReactNode;
}) {
  const [notice, setNotice] = useState('');
  const [snapshot, setSnapshot] = useState<BirthdaySnapshot | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [opened, setOpened] = useState(false),
    [dismissed, setDismissed] = useState<number | null>(null);
  const version = useRef(0),
    pending = useRef(false),
    controller = useRef<AbortController | null>(null),
    mounted = useRef(true);
  const reload = useCallback(async () => {
    if (!userId || pending.current) return;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    const serial = ++version.current;
    setLoading(true);
    try {
      const response = await fetch('/api/birthdays', {
        signal: abort.signal,
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Не удалось загрузить день рождения');
      if (
        !abort.signal.aborted &&
        serial === version.current &&
        mounted.current
      ) {
        setSnapshot(data);
        setError('');
      }
    } catch (e) {
      if (
        !abort.signal.aborted &&
        serial === version.current &&
        mounted.current
      )
        setError(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      if (serial === version.current && mounted.current) setLoading(false);
    }
  }, [userId]);
  useEffect(() => {
    mounted.current = true;
    // Initial authenticated fetch also resets the request status for this owner.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
    const refresh = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const interval = setInterval(refresh, 60000);
    return () => {
      mounted.current = false;
      controller.current?.abort();
      clearInterval(interval);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);
  const mutate = async (body: Record<string, unknown>) => {
    if (!userId || pending.current) return false;
    pending.current = true;
    controller.current?.abort();
    version.current++;
    setLoading(false);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/birthdays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось сохранить');
      if (mounted.current) {
        setSnapshot(data);
        if (!data.today) setOpened(false);
        if (body.action === 'save')
          setNotice(
            body.day === null ? 'Дата удалена.' : 'Настройки сохранены.',
          );
        window.dispatchEvent(new Event('mg-birthday-updated'));
      }
      return true;
    } catch (e) {
      if (mounted.current)
        setError(e instanceof Error ? e.message : 'Ошибка соединения');
      return false;
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  useEffect(() => {
    const festive = Boolean(snapshot?.today && snapshot.settings.festive);
    if (festive) document.body.dataset.birthday = 'true';
    else delete document.body.dataset.birthday;
    return () => {
      delete document.body.dataset.birthday;
    };
  }, [snapshot]);
  useEffect(() => {
    if (
      !snapshot?.today ||
      snapshot.seen ||
      !snapshot.settings.festive ||
      dismissed === snapshot.year
    )
      return;
    const show = () => {
      if (!document.querySelector('dialog[open],.modal-backdrop'))
        setOpened(true);
    };
    show();
    const timer = setInterval(show, 1500);
    return () => clearInterval(timer);
  }, [snapshot, dismissed]);
  const close = () => {
    setOpened(false);
    setDismissed(snapshot?.year || null);
    void mutate({ action: 'dismiss' });
  };
  return (
    <BirthdayContext.Provider
      value={{
        snapshot,
        error,
        notice,
        busy,
        loading,
        reload: () => void reload(),
        mutate,
        open: () => setOpened(true),
      }}
    >
      {children}
      {snapshot?.today && snapshot.settings.festive && (
        <div className="birthday-orbit-trim" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      {opened && snapshot?.today && (
        <BirthdayCard
          snapshot={snapshot}
          username={username || 'Киноман'}
          userId={userId!}
          busy={busy}
          error={error}
          claim={() => void mutate({ action: 'claim' })}
          close={close}
        />
      )}
    </BirthdayContext.Provider>
  );
}
function BirthdayCard({
  snapshot,
  username,
  userId,
  busy,
  error,
  claim,
  close,
}: {
  snapshot: BirthdaySnapshot;
  username: string;
  userId: number;
  busy: boolean;
  error: string;
  claim: () => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current,
      trigger =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    element?.showModal();
    return () => {
      element?.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="birthday-dialog"
      aria-labelledby="birthday-card-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => trapDialogFocus(e)}
    >
      <div className="birthday-card">
        <button
          type="button"
          className="birthday-close"
          aria-label="Закрыть поздравление"
          onClick={close}
        >
          <X size={20} />
        </button>
        <span className="eyebrow">
          <PartyPopper size={15} /> ПРЕМЬЕРА ТВОЕГО НОВОГО СЕЗОНА ·{' '}
          {snapshot.year}
        </span>
        <div className="birthday-cake" aria-hidden="true">
          <Cake size={64} />
          <Sparkles size={26} />
        </div>
        <h2 id="birthday-card-title">
          С днём рождения,
          <br />
          <em>{username}!</em>
        </h2>
        <p className="birthday-joke">
          {birthdayGreeting(userId, snapshot.year)}
        </p>
        <div className="birthday-card-films">
          <h3>В главных ролях — твои любимые истории</h3>
          {snapshot.favorites.length ? (
            <div className="birthday-filmstrip">
              {snapshot.favorites.map((movie) => (
                <MaterialCover
                  key={movie.id}
                  film={{ ...movie, poster: wrappedPosterSource(movie) }}
                  badges={false}
                  preview={false}
                  alt={movie.title}
                >
                  <span>{movie.title}</span>
                </MaterialCover>
              ))}
            </div>
          ) : (
            <p>
              Здесь появятся фильмы из «Любимого». А пока — свободный вечер для
              новой любимой истории.
            </p>
          )}
        </div>
        <div className="birthday-present">
          <Gift size={26} />
          <div>
            <b>
              {snapshot.claimed
                ? 'Подарок уже твой'
                : `${snapshot.gift} попкорна и значок ${snapshot.year}`}
            </b>
            <p>
              {snapshot.claimed
                ? 'Попкорн зачислен в кошелёк. Значок сохранён в профиле.'
                : 'Без розыгрышей и условий. Просто потому, что сегодня твой день.'}
            </p>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="birthday-card-actions">
          <button
            type="button"
            className="primary-btn"
            disabled={busy || snapshot.claimed}
            onClick={claim}
          >
            <Gift size={17} />
            {snapshot.claimed ? 'Подарок получен' : 'Забрать подарок'}
          </button>
          <button type="button" className="outline-btn" onClick={close}>
            Спасибо, к просмотрам!
          </button>
        </div>
      </div>
    </dialog>
  );
}
export function BirthdaySettings() {
  const context = useBirthday();
  if (!context) return null;
  const { snapshot, error, notice, busy, loading, reload, mutate, open } =
    context;
  if (!snapshot)
    return (
      <section className="birthday-settings">
        <h2>Твой личный праздник</h2>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button type="button" className="outline-btn" onClick={reload}>
              Повторить загрузку
            </button>
          </>
        ) : (
          <p role="status">Загружаем настройки…</p>
        )}
      </section>
    );
  return (
    <BirthdaySettingsForm
      key={`${snapshot.settings.day}-${snapshot.settings.month}-${snapshot.settings.visibility}-${snapshot.settings.calendar}-${snapshot.settings.festive}-${snapshot.settings.timezone}`}
      snapshot={snapshot}
      error={error}
      notice={notice}
      busy={busy || loading}
      mutate={mutate}
      open={open}
    />
  );
}
function BirthdaySettingsForm({
  snapshot,
  error,
  notice,
  busy,
  mutate,
  open,
}: {
  snapshot: BirthdaySnapshot;
  error: string;
  notice: string;
  busy: boolean;
  mutate: BirthdayContextValue['mutate'];
  open: () => void;
}) {
  const settings = snapshot.settings;
  const [day, setDay] = useState(settings.day?.toString() || ''),
    [month, setMonth] = useState(settings.month?.toString() || ''),
    [visibility, setVisibility] = useState(settings.visibility),
    [calendar, setCalendar] = useState(settings.calendar),
    [festive, setFestive] = useState(settings.festive),
    [timezone, setTimezone] = useState(() =>
      settings.day
        ? settings.timezone
        : Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
  const save = async (clear = false) => {
    await mutate({
      action: 'save',
      day: clear ? null : Number(day),
      month: clear ? null : Number(month),
      visibility,
      calendar,
      timezone,
      festive,
    });
  };
  return (
    <section className="birthday-settings" aria-label="Настройки дня рождения">
      <header>
        <div>
          <span className="eyebrow">
            <Cake size={15} /> ЕЩЁ ОДНА ПРЕМЬЕРА
          </span>
          <h2>
            В этот день —<br />
            <em>ты в главной роли.</em>
          </h2>
          <p>
            Открытка с любимыми фильмами, личное праздничное оформление и
            маленький подарок. Возраст оставим за кадром.
          </p>
        </div>
        <ShieldCheck size={48} />
      </header>
      {snapshot.today && (
        <div className="birthday-today-note">
          <PartyPopper />
          <b>Сегодня твой день!</b>
          <button type="button" className="outline-btn" onClick={open}>
            Открыть поздравление
          </button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="birthday-fields">
          <label>
            День
            <input
              type="number"
              min="1"
              max="31"
              required
              value={day}
              onChange={(e) => {
                setDay(e.target.value);
              }}
            />
          </label>
          <label>
            Месяц
            <select
              required
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
              }}
            >
              <option value="">Выбери месяц</option>
              {BIRTHDAY_MONTHS.map((name, i) => (
                <option key={name} value={i + 1}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Кому видны день и месяц
            <select
              value={visibility}
              onChange={(e) => {
                setVisibility(e.target.value as typeof visibility);
              }}
            >
              <option value="hidden">Никому — только мне</option>
              <option value="friends">Только друзьям</option>
              <option value="all">Всем, включая гостей</option>
            </select>
          </label>
        </div>
        <label className="birthday-timezone">
          Часовой пояс
          <input
            value={timezone}
            maxLength={80}
            placeholder="Asia/Yekaterinburg"
            required
            onChange={(e) => {
              setTimezone(e.target.value);
            }}
          />
          <small>
            Например, Asia/Yekaterinburg или Europe/Moscow. Праздник начинается
            в полночь по этому поясу. Для 29 февраля в невисокосный год — 28
            февраля.
          </small>
        </label>
        <label className="birthday-check">
          <input
            type="checkbox"
            checked={calendar}
            onChange={(e) => {
              setCalendar(e.target.checked);
            }}
          />
          <span>
            <b>Участвовать в календаре именинников месяца</b>
            <small>
              Другие участники увидят только твой профиль среди именинников
              месяца, без дня и возраста. Это отдельное разрешение — оно
              действует и при скрытой точной дате.
            </small>
          </span>
        </label>
        <label className="birthday-check">
          <input
            type="checkbox"
            checked={festive}
            onChange={(e) => {
              setFestive(e.target.checked);
            }}
          />
          <span>
            <b>Праздничное оформление и открытка при входе</b>
            <small>
              Только на твоём экране. Открытку можно закрыть и снова открыть
              здесь.
            </small>
          </span>
        </label>
        <p className="birthday-private-note">
          Год рождения не запрашиваем. Дату можно менять раз в 30 дней; скрыть,
          удалить и менять разрешения — в любой момент. Подарок выдаётся один
          раз за календарный год.
        </p>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <div className="birthday-card-actions">
          <button type="submit" className="primary-btn" disabled={busy}>
            Сохранить день рождения
          </button>
          {settings.day && (
            <button
              type="button"
              className="outline-btn"
              disabled={busy}
              onClick={() => void save(true)}
            >
              Удалить дату
            </button>
          )}
        </div>
      </form>
      <div className="birthday-awards">
        <span className="eyebrow">ТВОИ ПОДАРКИ</span>
        <h3>Хорошие сезоны остаются с тобой.</h3>
        {snapshot.awards.length ? (
          <div>
            {snapshot.awards.map((year) => (
              <span className="birthday-award" key={year}>
                <Gift size={21} />
                <b>Звезда своего сезона</b>
                <small>{year} · подарок получен</small>
              </span>
            ))}
          </div>
        ) : (
          <p>
            В день рождения здесь появится памятный значок. Попкорн попадёт в
            кошелёк, даже если питомец ещё не выбран.
          </p>
        )}
      </div>
    </section>
  );
}
