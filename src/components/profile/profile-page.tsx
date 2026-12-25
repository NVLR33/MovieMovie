'use client';

import React, { useRef, useState } from 'react';
import CinemaCollection, { CollectionHeader } from './cinema-collection';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  ChevronRight,
  Clapperboard,
  Clock3,
  Crown,
  Film,
  Flame,
  Gift,
  Gem,
  Layers3,
  Pencil,
  Shield,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import type { Data } from '../app/app-types';
import type { ProfileTileId } from '@/lib/profile-layout';
import { profileStatistics } from '@/lib/profile-statistics';
import { titleFor } from '@/lib/profile-title';
import { progressionTitle } from '@/lib/user-titles';
import { achievementDefs } from '@/lib/achievements';
import Gate from '../shared/auth-gate';
import Avatar from '../shared/avatar';
import { ProfileHud, ProfileLevel } from '../shell/cinema-hud';
import { PremiereProfileAwards } from '../shell/site-premiere';
import { BirthdaySettings } from '../community/birthday-experience';
import { AccountMethodsSettings } from '../auth/account-methods';
import TelegramAssistantSettings from './telegram-assistant-settings';
import { PersonalNextEvening, PersonalShelves } from './personal-cinema';
import CinemaPassport from './cinema-passport';
import MemoryOrbit from './memory-orbit';
import ProfileTileBoard, { ProfileAtlas } from './profile-tile-board';
import OwnershipBadge from './ownership-badge';
import HiddenTrophies from './hidden-trophies';
import CinemaCardStudio from './cinema-card-studio';
import UserTitleStudio from './user-titles';
import UserTitleBadge from './user-title-badge';

const CinemaPetStudio = React.lazy(() => import('../pet/cinema-pet-studio'));
const ProfileAppearanceStudio = React.lazy(() => import('./profile-appearance-studio'));

export default function Profile({
  data,
  go,
  action,
  notify,
  auth,
  en = false,
}: {
  data: Pick<
    Data,
    | 'user'
    | 'films'
    | 'watches'
    | 'ratings'
    | 'comments'
    | 'bookmarks'
    | 'favoriteIds'
    | 'achievementProgress'
    | 'achievementStats'
    | 'hiddenAchievements'
    | 'friendsActivity'
    | 'titles'
  >;
  go: (s: string) => void;
  action: (p: Record<string, unknown>, s?: string) => Promise<boolean>;
  notify: (s: string) => void;
  auth: () => void;
  en?: boolean;
}) {
  const u = data.user;
  const [editing, setEditing] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [statTab, setStatTab] = useState('all');
  const profileParams = useSearchParams();
  const [profileSection, setProfileSection] = useState(
    ['birthday', 'security'].includes(profileParams.get('section') || '')
      ? profileParams.get('section')!
      : 'diary',
  );
  const upload = useRef<HTMLInputElement>(null);

  if (!u)
    return (
      <Gate
        title="Твоя киновселенная ждёт"
        description="Войди, чтобы вести историю просмотров, собирать достижения и создавать профиль мечты."
        auth={auth}
      />
    );

  const {
    watched,
    minutes,
    categoryCounts,
    tabData,
    tabMins,
    tabRatings,
    tabAvgRating,
    tabTopGenre,
  } = profileStatistics(data, statTab);
  const achieved =
    achievementDefs.filter((a) => (data.achievementProgress[a.id] ?? 0) >= a.targets[0]).length +
    (data.hiddenAchievements?.length || 0);

  const save = (payload: Record<string, unknown>) =>
    action({ action: 'profile', ...payload }, 'Профиль обновлён');
  const handleUpload = async (file?: File) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', 'avatar');
    const r = await fetch('/api/upload', { method: 'POST', body: fd });
    const v = await r.json();
    if (r.ok) {
      notify('Аватар обновлён');
      await fetch('/api/data').then(() => window.location.reload());
    } else notify(v.error || 'Не удалось загрузить');
  };

  const savedFilms = data.films.filter((film) =>
    data.bookmarks.some((bookmark) => bookmark.movieId === film.id),
  );
  const tiles: Record<ProfileTileId, React.ReactNode> = {
    evening: (
      <div className="profile-tile profile-evening-tile">
        <PersonalNextEvening films={savedFilms} go={go} en={en} compact />
      </div>
    ),
    level: (
      <div className="profile-tile passport-level-banner">
        <ProfileLevel
          xp={u.xp}
          title={progressionTitle(new Set(watched.map((watch) => watch.movieId)).size)}
        />
      </div>
    ),
    atlas: (
      <div className="profile-tile profile-atlas-tile" id="personal-atlas" tabIndex={-1}>
        <ProfileAtlas>
          <CinemaPassport
            films={data.films}
            watches={data.watches}
            go={go}
            onTitles={() => setProfileSection('titles')}
          />
        </ProfileAtlas>
      </div>
    ),
    activity: (
      <div className="profile-tile profile-activity-tile" id="personal-activity" tabIndex={-1}>
        <ProfileHud
          showLevel={false}
          xp={u.xp}
          title={progressionTitle(new Set(watched.map((watch) => watch.movieId)).size)}
          watches={new Set(watched.map((watch) => watch.movieId)).size}
          minutes={minutes}
          achieved={achieved}
          days={
            new Set(data.watches.map((w) => new Date(w.watchedAt).toISOString().slice(0, 10))).size
          }
          progress={data.achievementProgress}
          go={go}
        />
      </div>
    ),
    stats: (
      <div className="profile-tile">
        <div className="tile-heading">
          <span>
            <BarChart3 size={18} /> Детальная статистика
          </span>
        </div>
        <div className="stats-tabs" role="group" aria-label="Категория статистики">
          <button
            type="button"
            aria-pressed={statTab === 'all'}
            className={statTab === 'all' ? 'active' : ''}
            onClick={() => setStatTab('all')}
          >
            Общая
          </button>
          <button
            type="button"
            aria-pressed={statTab === 'movie'}
            className={statTab === 'movie' ? 'active' : ''}
            onClick={() => setStatTab('movie')}
          >
            Фильмы
          </button>
          <button
            type="button"
            aria-pressed={statTab === 'tv'}
            className={statTab === 'tv' ? 'active' : ''}
            onClick={() => setStatTab('tv')}
          >
            Сериалы
          </button>
          <button
            type="button"
            aria-pressed={statTab === 'anime'}
            className={statTab === 'anime' ? 'active' : ''}
            onClick={() => setStatTab('anime')}
          >
            Аниме
          </button>
          <button
            type="button"
            aria-pressed={statTab === 'cartoon'}
            className={statTab === 'cartoon' ? 'active' : ''}
            onClick={() => setStatTab('cartoon')}
          >
            Мультфильмы
          </button>
        </div>
        <div className="profile-stats-grid expanded-stats">
          <div>
            <span className="stat-icon">
              <Clapperboard size={18} />
            </span>
            <b>{tabData.length}</b>
            <small>просмотров</small>
          </div>
          <div>
            <span className="stat-icon amber">
              <Clock3 size={18} />
            </span>
            <b>
              {Math.floor(tabMins / 60)}
              <small>ч</small> {tabMins % 60}
              <small>м</small>
            </b>
            <small>{statTab === 'all' ? 'в кино' : 'потрачено'}</small>
          </div>
          <div>
            <span className="stat-icon pink-icon">
              <Star size={18} />
            </span>
            <b>{tabAvgRating}</b>
            <small>ср. оценка</small>
          </div>
          <div>
            <span className="stat-icon green">
              <Sparkles size={18} />
            </span>
            <b>{tabTopGenre}</b>
            <small>топ-жанр</small>
          </div>
          <div>
            <span className="stat-icon">
              <Film size={18} />
            </span>
            <b>{new Set(tabData.map((w) => w.movieId)).size}</b>
            <small>уникальных</small>
          </div>
          <div>
            <span className="stat-icon amber">
              <Trophy size={18} />
            </span>
            <b>
              {tabRatings.length > 0 ? Math.max(...tabRatings.map((r) => r.value)).toFixed(1) : '—'}
            </b>
            <small>макс. оценка</small>
          </div>
          <div>
            <span className="stat-icon green">
              <TrendingUp size={18} />
            </span>
            <b>
              {tabData.length > 0 ? Math.round(tabMins / Math.max(1, tabData.length)) : 0}
              <small>м</small>
            </b>
            <small>ср. длительность</small>
          </div>
          <div>
            <span className="stat-icon pink-icon">
              <Flame size={18} />
            </span>
            <b>{new Set(tabData.map((w) => new Date(w.watchedAt).toDateString())).size}</b>
            <small>активных дней</small>
          </div>
        </div>
      </div>
    ),
    genres: (
      <div className="profile-tile">
        <div className="tile-heading">
          <span>
            <Layers3 size={18} /> По категориям
          </span>
        </div>
        <div className="category-bars">
          {categoryCounts.map((c, i) => (
            <div className="category-bar" key={c.name}>
              <div>
                <span>{c.name}</span>
                <b>
                  {c.count}{' '}
                  <small>
                    · {Math.floor(c.mins / 60)} ч {c.mins % 60} мин
                  </small>
                </b>
              </div>
              <div className="bar-track">
                <i
                  style={{
                    width: `${watched.length ? Math.max(3, (c.count / watched.length) * 100) : 0}%`,
                    background: ['#a78bfa', '#67d8c7', '#f8b687', '#f490bc', '#88acff', '#f9d37d'][
                      i
                    ],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    history: (
      <div className="profile-tile orbit-profile-tile">
        <MemoryOrbit
          films={data.films}
          watches={data.watches}
          ratings={data.ratings}
          comments={data.comments}
          userId={u.id}
          editing={editing}
          go={go}
        />
      </div>
    ),
    achievements: (
      <div className="profile-tile">
        <div className="tile-heading">
          <span>
            <Trophy size={18} /> Достижения
          </span>
        </div>
        <div className="profile-badges">
          {achievementDefs.slice(0, 4).map((a) => (
            <div
              key={a.id}
              role="button"
              tabIndex={0}
              aria-label={`Подробнее: ${a.name}`}
              onClick={() => go('/achievements')}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  go('/achievements');
                }
              }}
              className={(data.achievementProgress[a.id] ?? 0) >= a.targets[0] ? 'earned' : ''}
            >
              <span>{a.icon}</span>
              <b>{a.name}</b>
              <small>
                {(data.achievementProgress[a.id] ?? 0) >= a.targets[0] ? 'Открыто' : 'Не открыто'}
              </small>
              <OwnershipBadge stats={data.achievementStats[a.id]?.[0]} tier={1} compact />
            </div>
          ))}
        </div>
        <HiddenTrophies awards={data.hiddenAchievements || []} compact />
        <button className="tile-link" onClick={() => go('/achievements')}>
          Смотреть все достижения <ArrowRight size={15} />
        </button>
      </div>
    ),
    friends: (
      <div className="profile-tile">
        <div className="tile-heading">
          <span>
            <Users size={18} /> Друзья
          </span>
        </div>
        {data.friendsActivity.length ? (
          <>
            <div className="friends-stats-summary">
              <div>
                <b>{data.friendsActivity.length}</b>
                <small>друзей</small>
              </div>
              <div>
                <b>{data.friendsActivity.reduce((n, f) => n + f.commonFilms, 0)}</b>
                <small>общих фильмов</small>
              </div>
              <div>
                <b>{Math.floor(data.friendsActivity.reduce((n, f) => n + f.minutes, 0) / 60)}</b>
                <small>часов у друзей</small>
              </div>
            </div>
            <div className="friends-activity-list">
              {data.friendsActivity.slice(0, 4).map((f) => (
                <button
                  key={f.id}
                  className="friend-activity-row"
                  onClick={() => go('/user/' + f.id)}
                >
                  <Avatar name={f.username} src={f.avatar} size={36} />
                  <span className="friend-activity-info">
                    <b>{f.username}</b>
                    <small>
                      {f.watches} просмотров · {f.commonFilms} общих ·{' '}
                      {f.lastWatch
                        ? `был(а) ${new Date(f.lastWatch).toLocaleDateString('ru-RU')}`
                        : 'нет активности'}
                    </small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="tile-empty">
            Добавь друзей, чтобы видеть их активность.{' '}
            <button onClick={() => go('/friends')}>Найти друзей →</button>
          </div>
        )}
        <button className="tile-link" onClick={() => go('/friends')}>
          Все друзья <ArrowRight size={15} />
        </button>
      </div>
    ),
  };

  return (
    <div className="personal-profile">
      {studioOpen && (
        <React.Suspense fallback={<p role="status">Готовим студию оформления…</p>}>
          <ProfileAppearanceStudio user={u} save={save} close={() => setStudioOpen(false)} />
        </React.Suspense>
      )}
      <PersonalShelves
        active="profile"
        savedCount={savedFilms.length}
        favoriteCount={data.films.filter((film) => data.favoriteIds.includes(film.id)).length}
        go={go}
        en={en}
      />
      <div className="personal-profile-stage">
        <div
          className={`profile-cover hud-profile-cover header-style- effect-${u.profileEffect || 'none'} ${u.headerImage && u.headerStyle === 5 ? 'custom-header' : ''}`}
          style={
            u.headerImage && u.headerStyle === 5
              ? {
                  backgroundImage: `linear-gradient(120deg,rgba(10,12,18,.55),rgba(10,12,18,.2)),url(${u.headerImage})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : undefined
          }
          data-style={u.headerStyle || 1}
          data-frame={u.headerFrame || 'none'}
        >
          <div className="cover-noise" />
          <div className="cover-effect-layer" />
          <span className="cover-label">moviemovie · ЛИЧНЫЙ КИНОПАСПОРТ</span>
          <div className="cover-orbit">✦</div>
          <div className="profile-cover-content">
            <div className="cover-main">
              <div className="cover-badges">
                <span className="role-badge">
                  {u.role === 'admin'
                    ? 'АДМИНИСТРАТОР'
                    : u.role === 'moderator'
                      ? 'МОДЕРАТОР'
                      : u.role === 'vip'
                        ? 'VIP УЧАСТНИК'
                        : 'УЧАСТНИК'}
                </span>
                {u.displayTitle ? (
                  <UserTitleBadge title={u.displayTitle} />
                ) : (
                  u.displayTitle !== null && (
                    <span className="title-badge">✦ {titleFor(u, watched.length)}</span>
                  )
                )}
              </div>
              <h1
                className={`profile-name name-fx-${u.nameEffect || 'none'} name-clr-${u.nameColor || 'default'}`}
              >
                {u.username}
                <span className="verified">✦</span>
              </h1>
              <p>{u.bio}</p>
              <CollectionHeader key={u.id} userId={u.id} owner onOpen={() => setProfileSection('collection')} />
            </div>
            <div className="cover-side">
              <button
                type="button"
                className="avatar-edit"
                aria-label={en ? 'Upload avatar' : 'Загрузить аватар'}
                onClick={() => upload.current?.click()}
              >
                <Avatar name={u.username} src={u.avatar} size={100} frame={u.avatarFrame} />
                <span>
                  <Upload size={15} />
                </span>
              </button>
              <input
                ref={upload}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => handleUpload(e.target.files?.[0])}
              />
              <div className="cover-actions-bar">
                <button className="cover-edit" onClick={() => go('/wrapped')}>
                  <Sparkles size={16} /> Итоги года
                </button>
                <button
                  className="cover-edit"
                  data-primary="true"
                  onClick={() => {
                    if (editing) setEditing(false);
                    else setStudioOpen(true);
                    setProfileSection('diary');
                  }}
                >
                  {editing ? (
                    <>
                      <Check size={16} /> Готово
                    </>
                  ) : (
                    <>
                      <Pencil size={16} /> Настроить профиль
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <nav className="profile-section-tabs" aria-label="Разделы профиля">
        {[
          ['diary', 'Кинодневник', BookOpen],
          ['collection', 'Коллекция', Gem],
          ['card', 'Киновизитка', Clapperboard],
          ['titles', 'Титулы', Crown],
          ['pet', 'Кинопитомец и попкорн', Sparkles],
          ['birthday', 'День рождения', Gift],
          ['security', 'Способы входа', Shield],
        ].map(([id, label, Icon]) => {
          const TabIcon = Icon as typeof BookOpen;
          return (
            <button
              key={String(id)}
              type="button"
              aria-pressed={profileSection === id}
              data-utility={id === 'security' || id === 'birthday' ? 'true' : undefined}
              onClick={() => setProfileSection(String(id))}
            >
              <TabIcon size={17} />
              {String(label)}
            </button>
          );
        })}
      </nav>
      <PremiereProfileAwards go={go} />
      {profileSection === 'security' && <><AccountMethodsSettings /><TelegramAssistantSettings key={u.id} /></>}
      {profileSection === 'birthday' && <BirthdaySettings />}
      {profileSection === 'pet' && (
        <React.Suspense fallback={<p role="status">Загружаем питомца…</p>}>
          <CinemaPetStudio key={u.id} go={go} />
        </React.Suspense>
      )}
      {profileSection === 'card' && (
        <CinemaCardStudio
          user={u}
          films={data.films}
          watches={data.watches}
          progress={data.achievementProgress}
          ownership={data.achievementStats}
          hiddenAchievements={data.hiddenAchievements}
          go={go}
        />
      )}
      {profileSection === 'collection' && <CinemaCollection key={u.id} userId={u.id} />}
      {profileSection === 'titles' && (
        <UserTitleStudio collection={data.titles} username={u.username} action={action} />
      )}
      {profileSection === 'diary' && (
        <>
          <ProfileTileBoard
            saved={u.tileOrder}
            editing={editing}
            tiles={tiles}
            save={(tileOrder) => save({ tileOrder })}
            onCustomize={() => setEditing(true)}
          />
        </>
      )}
    </div>
  );
}
