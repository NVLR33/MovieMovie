'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Cake,
  CalendarDays,
  LockKeyhole,
  Orbit,
  Users,
} from 'lucide-react';
import { BIRTHDAY_MONTHS } from '@/lib/birthdays';
import { CommunityNavigation } from './community-cinema';

type Person = {
  id: number;
  username: string;
  avatar: string | null;
  day?: number;
  month?: number;
  days?: number;
};
function PersonCard({
  person,
  go,
  exact = false,
}: {
  person: Person;
  go: (path: string) => void;
  exact?: boolean;
}) {
  return (
    <Link
      className="birthday-person"
      href={`/user/${person.id}`}
      prefetch={false}
      onClick={(e) => {
        if (
          e.button === 0 &&
          !e.metaKey &&
          !e.ctrlKey &&
          !e.shiftKey &&
          !e.altKey
        ) {
          e.preventDefault();
          go(`/user/${person.id}`);
        }
      }}
    >
      <span className="birthday-person-avatar">
        {person.username.slice(0, 2).toUpperCase()}
      </span>
      <span>
        <b>{person.username}</b>
        <small>
          {exact
            ? `${person.day}.${String(person.month).padStart(2, '0')} · ${person.days === 0 ? 'сегодня' : person.days === 1 ? 'завтра' : `через ${person.days} дн.`}`
            : 'В этом месяце — свой главный герой'}
        </small>
      </span>
      <ArrowUpRight size={17} />
    </Link>
  );
}
export function UpcomingBirthdays({ go }: { go: (path: string) => void }) {
  const [people, setPeople] = useState<Person[]>([]),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/birthdays?mode=upcoming', {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (r) => {
        if (!r.ok) throw new Error('Не удалось загрузить дни рождения друзей');
        return r.json();
      })
      .then((data) => {
        setPeople(data.people);
        setError('');
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);
  useEffect(() => {
    const refresh = () => setRevision((n) => n + 1);
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  return (
    <section
      className="birthday-upcoming"
      aria-label="Ближайшие дни рождения друзей"
    >
      <header>
        <div>
          <span className="eyebrow">
            <Cake size={14} /> ЕСТЬ ПОВОД СОБРАТЬСЯ
          </span>
          <h2>Скоро в твоём круге</h2>
        </div>
        <button
          type="button"
          className="outline-btn small"
          onClick={() => go('/birthdays')}
        >
          Календарь <ArrowUpRight size={15} />
        </button>
      </header>
      <p>Ближайшие 30 дней. Только друзья, разрешившие показывать дату.</p>
      {loading ? (
        <p role="status">Проверяем праздничную афишу…</p>
      ) : error ? (
        <>
          <p role="alert">{error}</p>
          <button
            className="outline-btn small"
            onClick={() => setRevision((n) => n + 1)}
          >
            Повторить
          </button>
        </>
      ) : people.length ? (
        <div className="birthday-people">
          {people.map((person) => (
            <PersonCard key={person.id} person={person} exact go={go} />
          ))}
        </div>
      ) : (
        <p>
          Пока без ближайших премьер. Скрытые даты остаются скрытыми — даже от
          друзей.
        </p>
      )}
    </section>
  );
}
export default function BirthdayCalendar({
  go,
}: {
  go: (path: string) => void;
}) {
  const [month, setMonth] = useState(() => new Date().getMonth() + 1),
    [people, setPeople] = useState<Person[]>([]),
    [cursor, setCursor] = useState<number | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);
  const serial = useRef(0),
    abort = useRef<AbortController | null>(null),
    lock = useRef(false);
  const load = useCallback(async (selected: number, after = 0) => {
    if (after && lock.current) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const request = ++serial.current;
    lock.current = true;
    setBusy(true);
    setError('');
    if (!after) {
      setPeople([]);
      setCursor(null);
    }
    try {
      const response = await fetch(
        `/api/birthdays?mode=calendar&month=${selected}&cursor=${after}`,
        { signal: controller.signal, cache: 'no-store' },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Не удалось загрузить календарь');
      if (!controller.signal.aborted && request === serial.current) {
        setPeople((current) =>
          after ? [...current, ...data.people] : data.people,
        );
        setCursor(data.nextCursor);
      }
    } catch (e) {
      if (!controller.signal.aborted && request === serial.current)
        setError(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      if (request === serial.current) {
        lock.current = false;
        setBusy(false);
      }
    }
  }, []);
  useEffect(() => {
    // Reset pagination when the server-side month filter changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(month);
    return () => {
      abort.current?.abort();
      lock.current = false;
    };
  }, [month, revision, load]);
  return (
    <section className="birthday-calendar">
      <CommunityNavigation active="birthdays" go={go} />
      <header className="birthday-calendar-heading">
        <div>
          <span className="eyebrow">
            <Orbit size={15} /> СОЗВЕЗДИЕ ЗРИТЕЛЕЙ
          </span>
          <h1>
            У каждого —<br />
            <em>свой месяц премьеры.</em>
          </h1>
          <p>
            Календарь именинников moviemovie. Без возраста, без точных дат —
            только люди и повод сказать что-нибудь хорошее.
          </p>
        </div>
        <div className="birthday-hologram" aria-hidden="true">
          <i />
          <i />
          <Cake size={60} />
          <span>
            CELEBRATION
            <br />
            ORBIT / 12
          </span>
        </div>
      </header>
      <div className="birthday-calendar-toolbar">
        <span>
          <CalendarDays size={18} /> Именинники месяца
        </span>
        <button
          type="button"
          className="outline-btn small"
          onClick={() => go('/profile?section=birthday')}
        >
          Моя дата и приватность
        </button>
      </div>
      <div
        className="birthday-months"
        role="group"
        aria-label="Месяц именинников"
      >
        {BIRTHDAY_MONTHS.map((name, i) => (
          <button
            type="button"
            key={name}
            aria-pressed={month === i + 1}
            onClick={() => setMonth(i + 1)}
          >
            <small>{String(i + 1).padStart(2, '0')}</small>
            {name}
          </button>
        ))}
      </div>
      <section
        className="birthday-month-stage"
        aria-busy={busy}
        aria-label={`Именинники: ${BIRTHDAY_MONTHS[month - 1]}`}
      >
        <header>
          <h2>
            {BIRTHDAY_MONTHS[month - 1]} <em>/</em> личные премьеры
          </h2>
          <Users size={24} />
        </header>
        {busy && !people.length ? (
          <p role="status">Собираем созвездие…</p>
        ) : !error && !people.length ? (
          <div className="birthday-empty">
            <Orbit size={44} />
            <h3>Этот сектор пока свободен</h3>
            <p>
              Здесь появятся участники, которые сами разрешили показывать свой
              месяц рождения.
            </p>
          </div>
        ) : null}
        <div className="birthday-people">
          {people.map((person) => (
            <PersonCard key={person.id} person={person} go={go} />
          ))}
        </div>
        {error && (
          <>
            <p role="alert">{error}</p>
            <button
              type="button"
              className="outline-btn"
              onClick={() => setRevision((n) => n + 1)}
            >
              Повторить загрузку
            </button>
          </>
        )}
        {cursor && (
          <button
            type="button"
            className="outline-btn"
            disabled={busy}
            onClick={() => void load(month, cursor)}
          >
            Ещё именинники
          </button>
        )}
      </section>
      <p className="birthday-calendar-privacy">
        <LockKeyhole size={16} /> Участие добровольное. Точные даты доступны
        только там, где владелец разрешил их показывать.
      </p>
      <UpcomingBirthdays go={go} />
    </section>
  );
}
export function PublicBirthday({ userId }: { userId: number }) {
  const [date, setDate] = useState<{ day: number; month: number } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/birthdays?userId=${userId}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setDate(data?.birthday || null))
      .catch(() => {});
    return () => controller.abort();
  }, [userId]);
  return date ? (
    <p className="birthday-public-date">
      <Cake size={16} /> День рождения · {date.day}.
      {String(date.month).padStart(2, '0')}
    </p>
  ) : null;
}
