'use client';

import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Flame,
  Gamepad2,
  Layers3,
  MessageCircle,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useMemo } from 'react';
import CinemaAssistant from '../catalog/cinema-assistant';
import { RouletteExperience } from '../catalog/cinema-roulette';
import type { Film as FilmType } from '@/lib/data';
import type { Data } from '../app/app-types';
import CinemaHomeStage from '../shell/cinema-home-stage';
import CineDayBanner from '../shell/cine-day-banner';
import HomeTopFive from '../catalog/home-top-five';
import WeeklyCinemaPulse from '../community/weekly-cinema-pulse';
import WeeklyLeaders from '../community/weekly-leaders';
import OwnershipBadge from '../profile/ownership-badge';
import DailyGame from '../games/daily-game';
import FilmGrid from '../movie/film-grid';
import SectionTitle from '../shared/section-title';
import TimeCapsule from './time-capsule';

export default function HomePage({
  films,
  data,
  go,
  roulette,
  auth,
  en,
  action,
  onSaved,
}: {
  onSaved?: () => Promise<unknown>;
  films: FilmType[];
  data: Pick<
    Data,
    | 'user'
    | 'people'
    | 'bookmarks'
    | 'watches'
    | 'ratings'
    | 'films'
    | 'cineDay'
    | 'challenges'
    | 'season'
    | 'monthlySummary'
    | 'onThisDay'
    | 'weeklyPulse'
    | 'weeklyLeaders'
    | 'dailyGame'
  >;
  go: (s: string) => void;
  roulette: () => void;
  auth: () => void;
  en: boolean;
  action: (payload: Record<string, unknown>, success?: string) => Promise<boolean>;
}) {
  const watchedIds = useMemo(() => new Set(data.watches.map(item => item.movieId)), [data.watches]);
  const savedIds = useMemo(() => new Set(data.bookmarks.map(item => item.movieId)), [data.bookmarks]);
  return (
    <>
      <CinemaHomeStage
        afterSpotlight={
          <RouletteExperience
            films={films}
            watchedIds={watchedIds}
            savedIds={savedIds}
            signedIn={!!data.user}
            en={en}
            open={id => go('/movie/' + id)}
            auth={auth}
            bookmark={id => action({ action: 'bookmark', movieId: id }, en ? 'Saved for later' : 'Добавлено в желаемое')}
            expand={roulette}
          />
        }
        films={films}
        go={go}
        roulette={roulette}
        en={en}
        username={data.user?.username}
        peopleCount={data.people.length}
        watchedCount={data.user ? data.watches.length : null}
        savedIds={data.bookmarks.map((item) => item.movieId)}
      />

      <CinemaAssistant key={data.user?.id ?? 'guest'} signedIn={!!data.user} auth={auth} open={id=>go('/movie/'+id)} onSaved={onSaved}/>
      <CineDayBanner films={films} initialTag={data.cineDay?.filter} go={go} en={en} />

      {data.challenges?.some((c) => c.current) && (
        <div className="challenges-bar">
          <div className="challenges-header">
            <Flame size={18} />
            <h3>Челленджи месяца</h3>
            <button className="text-link" onClick={() => go('/challenges')}>
              Все челленджи <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="challenges-row">
            {data.challenges
              .filter((c) => c.current)
              .slice(0, 3)
              .map((c: any) => (
                <div className={`challenge-pill ${c.completed ? 'done' : ''}`} key={c.id}>
                  <span>{c.icon}</span>
                  <div>
                    <b>{c.title}</b>
                    <small>
                      {c.progress}/{c.target}
                    </small>
                    <div className="bar-track">
                      <i style={{ width: `${Math.min(100, (c.progress / c.target) * 100)}%` }} />
                    </div>
                    <OwnershipBadge stats={c.community} compact completed />
                  </div>
                  {c.completed && <Check size={15} />}
                </div>
              ))}
          </div>
        </div>
      )}

      {data.season && data.user && (
        <div className="season-pass">
          <div className="season-head">
            <span>{data.season.icon}</span>
            <b>{data.season.name}</b>
            <small>Закрой сезон — открой эксклюзивную рамку</small>
          </div>
        </div>
      )}

      {data.monthlySummary && (
        <div className="monthly-wrap">
          <div className="mw-head">
            <Sparkles size={18} />
            <h3>Итоги прошлого месяца</h3>
          </div>
          <div className="mw-stats">
            <div>
              <b>{data.monthlySummary.watches}</b>
              <small>просмотров</small>
            </div>
            <div>
              <b>{Math.floor(data.monthlySummary.minutes / 60)} ч</b>
              <small>в кино</small>
            </div>
            <div>
              <b>{data.monthlySummary.topGenre}</b>
              <small>топ-жанр</small>
            </div>
            <div>
              <b>{data.monthlySummary.avgRating}</b>
              <small>ср. оценка</small>
            </div>
          </div>
        </div>
      )}

      <HomeTopFive films={films} go={go} en={en} />

      {data.user && data.onThisDay.length > 0 && (
        <div className="otd-section">
          <div className="otd-heading">
            <CalendarDays size={18} />
            <h3>В этот день</h3>
          </div>
          <div className="otd-cards">
            {data.onThisDay.map((o, i) => (
              <div className="otd-card" key={i}>
                <span className="otd-icon">{o.icon}</span>
                <p>{o.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <TimeCapsule data={data} go={go} en={en} />

      <WeeklyCinemaPulse
        films={films}
        pulse={data.weeklyPulse}
        watches={data.watches}
        bookmarks={data.bookmarks}
        signedIn={!!data.user}
        action={action}
        auth={auth}
        go={go}
        en={en}
      />

      <section className="home-section">
        <SectionTitle
          kicker={en ? 'JUST ADDED' : 'ТОЛЬКО ЧТО В КОЛЛЕКЦИИ'}
          title={en ? 'Fresh discoveries' : 'Свежие находки'}
          link={en ? 'See all' : 'Смотреть всё'}
          onClick={() => go('/catalog?sort=new')}
        />
        <FilmGrid films={[...films].sort((a, b) => b.year - a.year).slice(0, 5)} go={go} clean />
      </section>

      <section className="home-section community-section">
        <SectionTitle
          kicker={en ? 'THE moviemovie COMMUNITY' : 'СООБЩЕСТВО moviemovie'}
          title={en ? 'Movies are better together' : 'Кино лучше вместе'}
        />
        <div className="community-cards">
          <article className="community-card" aria-labelledby="community-progress-title">
            <header className="community-card-heading">
              <span className="cc-icon" aria-hidden="true">
                <Trophy size={24} />
              </span>
              <h3 id="community-progress-title">
                {en ? 'Every watch moves you forward' : 'Каждый просмотр — шаг вперёд'}
              </h3>
              <p>
                {en
                  ? 'Watch, level up and join the weekly leaders.'
                  : 'Смотри кино, повышай уровень и попади в тройку лидеров.'}
              </p>
            </header>
            <div className="community-card-body">
              <WeeklyLeaders
                leaders={data.weeklyLeaders || []}
                go={go}
                en={en}
                currentUserId={data.user?.id}
              />
            </div>
            <footer className="community-card-footer">
              <button type="button" onClick={() => go('/leaderboard')}>
                {en ? 'Full leaderboard' : 'Вся таблица лидеров'} <ArrowRight size={16} />
              </button>
            </footer>
          </article>
          <article className="community-card" aria-labelledby="community-games-title">
            <header className="community-card-heading">
              <span className="cc-icon pink-icon" aria-hidden="true">
                <Gamepad2 size={24} />
              </span>
              <h3 id="community-games-title">
                {en ? 'Play between screenings' : 'Играй между сеансами'}
              </h3>
              <p>
                {en
                  ? 'Test your movie radar with a short daily warm-up.'
                  : 'Проверь свой кинорадар в короткой ежедневной разминке.'}
              </p>
            </header>
            <div className="community-card-body">
              {data.dailyGame ? (
                <DailyGame
                  key={data.dailyGame.id}
                  question={data.dailyGame}
                  go={go}
                  en={en}
                  showMore={false}
                />
              ) : (
                <p className="community-unavailable">
                  {en
                    ? 'The daily question is not available yet. Explore the full mini-games section.'
                    : 'Вопрос дня пока недоступен. Загляни в раздел мини-игр.'}
                </p>
              )}
            </div>
            <footer className="community-card-footer">
              <button type="button" className="daily-game-more" onClick={() => go('/games')}>
                {en ? 'All mini-games' : 'Все мини-игры'} <ArrowRight size={16} />
              </button>
            </footer>
          </article>
          <article className="community-card" aria-labelledby="community-discoveries-title">
            <header className="community-card-heading">
              <span className="cc-icon blue-icon" aria-hidden="true">
                <Users size={24} />
              </span>
              <h3 id="community-discoveries-title">
                {en ? 'Share discoveries' : 'Делись открытиями'}
              </h3>
              <p>
                {en
                  ? 'Find friends, share recommendations and discuss your favorite stories.'
                  : 'Находи друзей, отправляй рекомендации и обсуждай любимые истории.'}
              </p>
            </header>
            <div className="community-card-body community-discovery-links">
              <button type="button" className="community-shortcut" onClick={() => go('/collab')}>
                <Layers3 size={18} aria-hidden="true" />
                <span>
                  <b>{en ? 'Community collections' : 'Подборки сообщества'}</b>
                  <small>
                    {en
                      ? 'Find a story for your next movie night'
                      : 'Найди историю для следующего вечера'}
                  </small>
                </span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
              <button type="button" className="community-shortcut" onClick={() => go('/catalog')}>
                <MessageCircle size={18} aria-hidden="true" />
                <span>
                  <b>{en ? 'Talk about a film' : 'Обсудить фильм'}</b>
                  <small>
                    {en
                      ? 'Choose a title and leave your thoughts'
                      : 'Выбери фильм и поделись впечатлением'}
                  </small>
                </span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            </div>
            <footer className="community-card-footer">
              <button type="button" onClick={() => (data.user ? go('/friends') : auth())}>
                {en ? 'Find friends' : 'Найти друзей'} <ArrowRight size={16} />
              </button>
            </footer>
          </article>
        </div>
      </section>
    </>
  );
}
