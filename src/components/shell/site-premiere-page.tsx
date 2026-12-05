'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Clapperboard,
  Gift,
  LockKeyhole,
  Send,
  Sparkles,
  Ticket,
  Trash2,
} from 'lucide-react';
import type { PremiereEntry } from '@/lib/site-premiere';
import { PREMIERE_GREETING } from '@/lib/site-premiere';
import MaterialCover from '../movie/material-cover';
import { usePremiere } from './site-premiere';

type Film = { id: number; title: string; poster: string };
type Feed = {
  entries: PremiereEntry[];
  nextCursor: number | null;
  mine: PremiereEntry | null;
};
export default function SitePremierePage({
  films,
  userId,
  admin = false,
  go,
  auth,
}: {
  films: Film[];
  userId: number | null;
  admin?: boolean;
  go: (path: string) => void;
  auth: () => void;
}) {
  const context = usePremiere();
  const [selected, setSelected] = useState<number | null>(null),
    [feed, setFeed] = useState<Feed>({
      entries: [],
      mine: null,
      nextCursor: null,
    }),
    [loading, setLoading] = useState(true),
    [feedError, setFeedError] = useState(''),
    [revision, setRevision] = useState(0),
    [notice, setNotice] = useState(''),
    [removing, setRemoving] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null),
    serial = useRef(0),
    lock = useRef(false);
  const year = selected ?? context?.snapshot?.year;
  const load = useCallback(async (value: number, cursor = 0) => {
    if (cursor && lock.current) return;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    const version = ++serial.current;
    lock.current = true;
    setLoading(true);
    setFeedError('');
    if (!cursor) setFeed({ entries: [], mine: null, nextCursor: null });
    try {
      const response = await fetch(
        `/api/site-premiere?mode=capsule&year=${value}&cursor=${cursor}`,
        { signal: abort.signal, cache: 'no-store' },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Не удалось открыть капсулу');
      if (!abort.signal.aborted && version === serial.current)
        setFeed((current) => ({
          ...data,
          entries: cursor
            ? [...current.entries, ...data.entries]
            : data.entries,
        }));
    } catch (e) {
      if (!abort.signal.aborted && version === serial.current)
        setFeedError(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      if (version === serial.current) {
        lock.current = false;
        setLoading(false);
      }
    }
  }, []);
  useEffect(() => {
    if (!year) return;
    // Reset the paginated server result when its selected archive year changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(year);
    return () => {
      controller.current?.abort();
      lock.current = false;
    };
  }, [year, revision, load]);
  if (!context) return null;
  const { snapshot, error, busy, reload, mutate, toggle, open } = context;
  if (!snapshot)
    return (
      <section className="premiere-page premiere-state">
        <Clapperboard size={42} />
        <h1>День премьеры moviemovie</h1>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button type="button" className="outline-btn" onClick={reload}>
              Повторить загрузку праздника
            </button>
          </>
        ) : (
          <p role="status">Разворачиваем красную дорожку…</p>
        )}
      </section>
    );
  const active = snapshot.active && year === snapshot.year;
  const remove = async () => {
    if (removing && (await mutate({ action: 'remove', id: removing }))) {
      setRemoving(null);
      setNotice('Рекомендация удалена.');
      setRevision((n) => n + 1);
    }
  };
  return (
    <section className="premiere-page">
      <header className="premiere-hero">
        <div className="premiere-hero-top">
          <span className="eyebrow">
            <Clapperboard size={15} /> moviemovie / ДЕНЬ ПРЕМЬЕРЫ
          </span>
          <span className="premiere-live-status">
            {snapshot.active ? 'СЕГОДНЯ ВМЕСТЕ' : 'ВСТРЕЧАЕМСЯ КАЖДЫЙ ГОД'}
          </span>
        </div>
        <div className="premiere-hero-grid">
          <div>
            <h1>
              У хороших историй
              <br />
              есть <em>продолжение.</em>
            </h1>
            <p>{PREMIERE_GREETING}</p>
            <div className="premiere-actions">
              {snapshot.active ? (
                <button type="button" className="primary-btn" onClick={open}>
                  <Ticket size={17} /> Моё приглашение
                </button>
              ) : (
                <span className="premiere-next">
                  Следующая встреча ·{' '}
                  {new Date(snapshot.nextAt).toLocaleDateString('ru-RU', {
                    timeZone: 'Europe/Moscow',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
              )}
              <button
                type="button"
                className="outline-btn"
                disabled={busy}
                aria-pressed={!snapshot.festive}
                onClick={toggle}
              >
                {snapshot.festive
                  ? 'Выключить праздничное оформление'
                  : 'Включить праздничное оформление'}
              </button>
            </div>
          </div>
          <div
            className="premiere-hero-ticket"
            aria-label="30 сентября, день рождения сайта"
          >
            <small>ADMIT ONE / ДЛЯ СВОИХ</small>
            <b>
              30<span>/ 09</span>
            </b>
            <p>
              День рождения
              <br />
              moviemovie
            </p>
            <span>КАЖДЫЙ ГОД · ПО МОСКВЕ</span>
          </div>
        </div>
        <footer>
          <span>Без обязательных просмотров. Без гонки за наградами.</span>
          <Sparkles size={18} />
        </footer>
      </header>
      <div className="premiere-main-grid">
        <section className="premiere-gift" aria-label="Ежегодный подарок">
          <span className="eyebrow">
            <Gift size={15} /> БИЛЕТ ОСТАЁТСЯ У ТЕБЯ
          </span>
          <h2>
            {snapshot.gift} попкорна.
            <br />
            <em>И память о встрече.</em>
          </h2>
          <p>
            Подарок и коллекционный билет «Я был на премьере · {snapshot.year}».
            Один раз за год. Публикация рекомендации не нужна.
          </p>
          {userId ? (
            <button
              type="button"
              className="primary-btn"
              disabled={busy || !snapshot.active || snapshot.claimed}
              onClick={() => void mutate({ action: 'claim' })}
            >
              <Gift size={17} />
              {snapshot.claimed
                ? 'Подарок получен'
                : snapshot.active
                  ? 'Забрать подарок'
                  : 'Подарок откроется 30 сентября'}
            </button>
          ) : (
            <button type="button" className="primary-btn" onClick={auth}>
              Войти за своим билетом <ArrowUpRight size={16} />
            </button>
          )}
          {snapshot.awards.length > 0 && (
            <div className="premiere-badges">
              {snapshot.awards.map((award) => (
                <span className="premiere-badge" key={award}>
                  <Ticket size={24} />
                  <b>Я был на премьере</b>
                  <small>{award}</small>
                </span>
              ))}
            </div>
          )}
        </section>
        <aside className="premiere-explainer">
          <span className="eyebrow">КАПСУЛА К СЛЕДУЮЩЕЙ ПРЕМЬЕРЕ</span>
          <h2>
            Один человек.
            <br />
            Одна история.
            <br />
            <em>Целый зал открытий.</em>
          </h2>
          <p>
            30 сентября выбери один фильм или сериал из каталога и оставь
            короткую записку: почему его стоит посмотреть. Все рекомендации
            сохраняются по годам.
          </p>
          <div>
            <span>01 / ВЫБЕРИ ИСТОРИЮ</span>
            <span>02 / ОСТАВЬ ЗАПИСКУ</span>
            <span>03 / ВОЗВРАЩАЙСЯ ЗА ОТКРЫТИЯМИ</span>
          </div>
        </aside>
      </div>
      {error && (
        <p className="premiere-error" role="alert">
          {error}
        </p>
      )}
      <section className="premiere-capsule" aria-label="Капсула рекомендаций">
        <header>
          <div>
            <span className="eyebrow">НЕ ДАТА В КАЛЕНДАРЕ. МЫ.</span>
            <h2>Письма из кинозала.</h2>
          </div>
          <label>
            Год капсулы
            <select
              value={year}
              onChange={(e) => {
                setSelected(Number(e.target.value));
                setNotice('');
                setRemoving(null);
              }}
            >
              {snapshot.years.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </header>
        {!loading && !feedError && active && userId && (
          <RecommendationForm
            key={`${year}-${feed.mine?.id || 0}-${revision}`}
            films={films}
            mine={feed.mine}
            busy={busy}
            submit={async (movieId, message) => {
              const saved = await mutate({
                action: 'recommend',
                movieId,
                message,
              });
              if (saved) {
                setNotice(
                  'Твоя рекомендация в капсуле. Спасибо, что делишься кино!',
                );
                setRevision((n) => n + 1);
              }
              return saved;
            }}
          />
        )}
        {!active && (
          <p className="premiere-archive-note">
            <LockKeyhole size={16} />{' '}
            {snapshot.active
              ? 'Архивная капсула: новые рекомендации — в капсуле текущего года.'
              : 'Капсулы открыты для чтения. Новые записки и изменения — 30 сентября по Москве.'}{' '}
            Свою запись можно удалить в любой момент.
          </p>
        )}
        {active && !userId && (
          <div className="premiere-guest-note">
            <p>
              Смотреть капсулу можно без входа. Чтобы оставить свою историю,
              войди в аккаунт.
            </p>
            <button className="outline-btn" type="button" onClick={auth}>
              Войти и участвовать
            </button>
          </div>
        )}
        {notice && <p role="status">{notice}</p>}
        {feed.mine &&
          !feed.entries.some((entry) => entry.id === feed.mine?.id) && (
            <div className="premiere-own-note">
              <b>Твоя записка · {feed.mine.title}</b>
              <p>{feed.mine.message}</p>
              <button
                type="button"
                className="outline-btn small"
                disabled={busy}
                onClick={() => setRemoving(feed.mine!.id)}
              >
                Удалить свою запись
              </button>
            </div>
          )}
        {removing !== null && (
          <div
            className="premiere-remove-confirm"
            role="group"
            aria-label="Подтверждение удаления"
          >
            <p>
              Удалить рекомендацию из капсулы? Полученный подарок останется у
              владельца.
            </p>
            <button
              type="button"
              className="outline-btn"
              disabled={busy}
              onClick={() => void remove()}
            >
              Да, удалить
            </button>
            <button
              type="button"
              className="outline-btn"
              onClick={() => setRemoving(null)}
            >
              Отмена
            </button>
          </div>
        )}
        {loading && !feed.entries.length ? (
          <p role="status">Открываем капсулу…</p>
        ) : feedError ? (
          <div>
            <p role="alert">{feedError}</p>
            <button
              type="button"
              className="outline-btn"
              onClick={() => setRevision((n) => n + 1)}
            >
              Повторить загрузку капсулы
            </button>
          </div>
        ) : !feed.entries.length ? (
          <div className="premiere-empty">
            <Ticket size={40} />
            <h3>
              {active ? 'Первый кадр — за тобой.' : 'В этой капсуле пока тихо.'}
            </h3>
            <p>
              {active
                ? 'Выбери историю, которую хочется передать дальше.'
                : 'Здесь будут настоящие рекомендации участников, а не придуманные нами итоги.'}
            </p>
          </div>
        ) : null}
        <div className="premiere-entry-grid">
          {feed.entries.map((entry) => (
            <article className="premiere-entry" key={entry.id}>
              <button
                type="button"
                className="premiere-entry-cover"
                aria-label={`Открыть: ${entry.title}`}
                onClick={() => go(`/movie/${entry.movieId}`)}
              >
                <MaterialCover
                  film={entry}
                  badges={false}
                  preview={false}
                  alt={entry.title}
                />
              </button>
              <div>
                <small>КАПСУЛА / {entry.year}</small>
                <h3>
                  <button
                    type="button"
                    onClick={() => go(`/movie/${entry.movieId}`)}
                  >
                    {entry.title}
                  </button>
                </h3>
                <p>{entry.message}</p>
                <button
                  type="button"
                  className="premiere-entry-author"
                  onClick={() => go(`/user/${entry.userId}`)}
                >
                  @{entry.username} <ArrowUpRight size={13} />
                </button>
                {(entry.userId === userId || admin) && (
                  <button
                    type="button"
                    className="premiere-remove"
                    disabled={busy}
                    onClick={() => setRemoving(entry.id)}
                  >
                    <Trash2 size={13} />
                    {entry.userId === userId
                      ? 'Удалить свою запись'
                      : 'Модерация: удалить'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
        {feed.nextCursor && (
          <button
            className="outline-btn"
            type="button"
            disabled={loading}
            onClick={() => void load(year!, feed.nextCursor!)}
          >
            Ещё истории
          </button>
        )}
      </section>
    </section>
  );
}
function RecommendationForm({
  films,
  mine,
  busy,
  submit,
}: {
  films: Film[];
  mine: PremiereEntry | null;
  busy: boolean;
  submit: (id: number, message: string) => Promise<boolean>;
}) {
  const [query, setQuery] = useState(''),
    [chosen, setChosen] = useState<Film | null>(
      mine
        ? { id: mine.movieId, title: mine.title, poster: mine.poster }
        : null,
    ),
    [message, setMessage] = useState(mine?.message || ''),
    [consent, setConsent] = useState(false);
  const matches =
    query.trim().length >= 2
      ? films
          .filter((film) =>
            film.title
              .toLocaleLowerCase('ru')
              .includes(query.trim().toLocaleLowerCase('ru')),
          )
          .slice(0, 12)
      : [];
  return (
    <form
      className="premiere-recommendation"
      aria-label="Моя рекомендация в капсулу"
      onSubmit={(e) => {
        e.preventDefault();
        if (chosen && consent) void submit(chosen.id, message);
      }}
    >
      <span className="eyebrow">
        {mine
          ? 'ТВОЯ ИСТОРИЯ · МОЖНО ОБНОВИТЬ'
          : 'ТВОЯ ИСТОРИЯ ДЛЯ ОБЩЕГО ЗАЛА'}
      </span>
      <label>
        Найти фильм или сериал
        <input
          value={query}
          placeholder="Хотя бы две буквы названия"
          maxLength={120}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {matches.length > 0 && (
        <div
          className="premiere-film-choices"
          role="group"
          aria-label="Материалы для капсулы"
        >
          {matches.map((film) => (
            <button
              type="button"
              key={film.id}
              aria-pressed={chosen?.id === film.id}
              onClick={() => {
                setChosen(film);
                setQuery('');
              }}
            >
              {film.title}
            </button>
          ))}
        </div>
      )}
      {query.trim().length >= 2 && !matches.length && (
        <p>В загруженном каталоге такого названия нет. Попробуй другое.</p>
      )}
      {chosen && (
        <p className="premiere-selected-film">
          <Clapperboard size={16} /> Выбрано: <b>{chosen.title}</b>
        </p>
      )}
      <label>
        Почему стоит посмотреть
        <textarea
          required
          minLength={10}
          maxLength={280}
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Короткая записка будущему зрителю. Без спойлеров — по возможности."
        />
        <small>{message.length} / 280</small>
      </label>
      <label className="premiere-consent">
        <input
          type="checkbox"
          checked={consent}
          required
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>
          Опубликовать записку и выбранный материал с моим именем. Капсула видна
          всем, включая гостей.
        </span>
      </label>
      <button
        type="submit"
        className="primary-btn"
        disabled={busy || !chosen || !consent || message.trim().length < 10}
      >
        <Send size={16} />
        {mine ? 'Обновить рекомендацию' : 'Оставить в капсуле'}
      </button>
      <p className="premiere-form-note">
        Одна запись на участника за год. Она не даёт и не тратит попкорн. Без
        ссылок на розыгрыши и обязательных заданий.
      </p>
    </form>
  );
}
