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
  ArrowUpRight,
  Clapperboard,
  PartyPopper,
  Ticket,
  X,
} from 'lucide-react';
import { browserStorage } from '@/lib/browser-preferences';
import { trapDialogFocus } from '@/lib/dialog-focus';
import { PREMIERE_GREETING, type PremiereSnapshot } from '@/lib/site-premiere';
import { useBirthday } from '../community/birthday-experience';

type PremiereContext = {
  snapshot: PremiereSnapshot | null;
  error: string;
  busy: boolean;
  reload: () => void;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
  toggle: () => void;
  open: () => void;
};
const Context = createContext<PremiereContext | null>(null);
export const usePremiere = () => useContext(Context);
export function SitePremiereProvider({
  userId,
  go,
  children,
}: {
  userId: number | null;
  go: (path: string) => void;
  children: ReactNode;
}) {
  const birthday = useBirthday();
  const [snapshot, setSnapshot] = useState<PremiereSnapshot | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [opened, setOpened] = useState(false),
    [dismissed, setDismissed] = useState<number | null>(null),
    [guestFestive, setGuestFestive] = useState(
      () => browserStorage.getItem('mg_premiere_festive') !== 'off',
    );
  const pending = useRef(false),
    mounted = useRef(true),
    serial = useRef(0),
    abort = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    if (pending.current) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const request = ++serial.current;
    try {
      const response = await fetch('/api/site-premiere', {
        cache: 'no-store',
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Не удалось загрузить праздник');
      if (
        !controller.signal.aborted &&
        mounted.current &&
        request === serial.current
      ) {
        setSnapshot(data);
        setError('');
        if (!data.active) setOpened(false);
      }
    } catch (e) {
      if (
        !controller.signal.aborted &&
        mounted.current &&
        request === serial.current
      )
        setError(e instanceof Error ? e.message : 'Ошибка загрузки');
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    // Initial session-scoped fetch also clears any expired invitation.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
    const refresh = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      mounted.current = false;
      abort.current?.abort();
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);
  const mutate = async (body: Record<string, unknown>) => {
    if (!userId || pending.current) return false;
    pending.current = true;
    abort.current?.abort();
    serial.current++;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/site-premiere', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось сохранить');
      if (mounted.current) {
        setSnapshot(data);
        if (!data.active) setOpened(false);
        if (body.action === 'claim')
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
  const festive = Boolean(
    snapshot && (userId ? snapshot.festive : guestFestive),
  );
  useEffect(() => {
    if (snapshot?.active && festive) document.body.dataset.premiere = 'true';
    else delete document.body.dataset.premiere;
    return () => {
      delete document.body.dataset.premiere;
    };
  }, [snapshot?.active, festive]);
  const personalFirst = Boolean(
    userId &&
    ((!birthday?.snapshot && !birthday?.error) ||
      (birthday?.snapshot?.today &&
        !birthday.snapshot.seen &&
        birthday.snapshot.settings.festive)),
  );
  useEffect(() => {
    if (
      !snapshot?.active ||
      !festive ||
      snapshot.seen ||
      dismissed === snapshot.year ||
      personalFirst ||
      (!userId &&
        browserStorage.getItem(`mg_premiere_seen:${snapshot.year}`) === 'yes')
    )
      return;
    const show = () => {
      if (
        document.visibilityState === 'visible' &&
        !document.querySelector('dialog[open],.modal-backdrop')
      )
        setOpened(true);
    };
    const initial = setTimeout(show, 250),
      timer = setInterval(show, 1500);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [snapshot, festive, dismissed, personalFirst, userId]);
  const close = () => {
    setOpened(false);
    if (!snapshot) return;
    setDismissed(snapshot.year);
    if (userId) void mutate({ action: 'dismiss' });
    else browserStorage.setItem(`mg_premiere_seen:${snapshot.year}`, 'yes');
  };
  const toggle = () => {
    if (userId) void mutate({ action: 'preferences', festive: !festive });
    else {
      browserStorage.setItem('mg_premiere_festive', festive ? 'off' : 'on');
      setGuestFestive(!festive);
    }
  };
  return (
    <Context.Provider
      value={{
        snapshot: snapshot ? { ...snapshot, festive } : null,
        error,
        busy,
        reload: () => void reload(),
        mutate,
        toggle,
        open: () => setOpened(true),
      }}
    >
      {children}
      {snapshot?.active && festive && (
        <div className="premiere-lights" aria-hidden="true">
          <i />
          <i />
          <span>30 / 09</span>
        </div>
      )}
      {opened && snapshot?.active && (
        <PremiereInvitation
          close={close}
          enter={() => {
            close();
            go('/premiere');
          }}
        />
      )}
    </Context.Provider>
  );
}
function PremiereInvitation({
  close,
  enter,
}: {
  close: () => void;
  enter: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current,
      trigger =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    node?.showModal();
    return () => {
      node?.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="premiere-dialog"
      aria-labelledby="premiere-invitation-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={trapDialogFocus}
    >
      <div className="premiere-invitation">
        <button
          type="button"
          className="premiere-close"
          aria-label="Закрыть приглашение"
          onClick={close}
        >
          <X size={20} />
        </button>
        <span className="eyebrow">
          <Ticket size={15} /> ПРИГЛАШЕНИЕ НА ПРЕМЬЕРУ
        </span>
        <div className="premiere-ticket-date" aria-hidden="true">
          30<span>СЕНТЯБРЯ</span>
        </div>
        <h2 id="premiere-invitation-title">
          Сегодня день рождения
          <br />
          <em>moviemovie.</em>
        </h2>
        <p>{PREMIERE_GREETING}</p>
        <div className="premiere-ticket-stub">
          <PartyPopper size={24} />
          <span>
            Твоё место — среди своих.
            <small>Подарок, любимое кино и капсула рекомендаций.</small>
          </span>
        </div>
        <div className="premiere-actions">
          <button type="button" className="primary-btn" onClick={enter}>
            На праздник <ArrowUpRight size={17} />
          </button>
          <button type="button" className="outline-btn" onClick={close}>
            Продолжить просмотр
          </button>
        </div>
      </div>
    </dialog>
  );
}
export function PremiereHeaderLink({ go }: { go: (path: string) => void }) {
  const context = usePremiere();
  if (!context?.snapshot?.active || !context.snapshot.festive) return null;
  return (
    <button
      type="button"
      className="premiere-live-link"
      onClick={() => go('/premiere')}
    >
      <Clapperboard size={15} />
      <span>Сегодня наша общая премьера</span>
      <b>30 сентября</b>
      <ArrowUpRight size={15} />
    </button>
  );
}
export function PremiereProfileAwards({ go }: { go: (path: string) => void }) {
  const context = usePremiere();
  if (!context?.snapshot?.awards.length) return null;
  return (
    <section
      className="premiere-profile-awards"
      aria-label="Билеты с дней рождения сайта"
    >
      <div>
        <span className="eyebrow">МЫ БЫЛИ ЗДЕСЬ ВМЕСТЕ</span>
        <h3>Твои билеты на премьеру</h3>
      </div>
      <div>
        {context.snapshot.awards.map((year) => (
          <span className="premiere-badge" key={year}>
            <Ticket size={23} />
            <b>Я был на премьере</b>
            <small>{year}</small>
          </span>
        ))}
      </div>
      <button
        type="button"
        className="outline-btn small"
        onClick={() => go('/premiere')}
      >
        Открыть капсулы <ArrowUpRight size={14} />
      </button>
    </section>
  );
}
