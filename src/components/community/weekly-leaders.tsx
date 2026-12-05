'use client';

import { Crown, Flame } from 'lucide-react';
import type { WeeklyLeader } from '@/lib/weekly-leaderboard';
import Avatar from '../shared/avatar';

export default function WeeklyLeaders({
  leaders,
  go,
  en,
  currentUserId,
}: {
  leaders: WeeklyLeader[];
  go: (url: string) => void;
  en: boolean;
  currentUserId?: number;
}) {
  const plurals = new Intl.PluralRules(en ? 'en' : 'ru');
  const watchLabel = (count: number) => {
    const form = plurals.select(count);
    return en
      ? form === 'one'
        ? 'view'
        : 'views'
      : form === 'one'
        ? 'просмотр'
        : form === 'few'
          ? 'просмотра'
          : 'просмотров';
  };
  return (
    <div className="weekly-preview">
      <div className="weekly-preview-heading">
        <b>
          <Flame size={14} />
          {en ? 'Weekly leaders' : 'Лидеры недели'}
        </b>
        <small>{en ? 'Views in the last 7 days' : 'Просмотры за последние 7 дней'}</small>
      </div>
      {leaders.length ? (
        <ol
          className="weekly-leaders"
          aria-label={en ? 'Top 3 viewers this week' : 'Топ-3 зрителей недели'}
        >
          {leaders.map((person, index) => (
            <li key={person.id}>
              <a
                className={`weekly-leader ${person.id === currentUserId ? 'is-me' : ''}`}
                href={`/user/${person.id}`}
                onClick={(event) => {
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  event.preventDefault();
                  go(`/user/${person.id}`);
                }}
              >
                <span
                  className={`weekly-place weekly-place-${index + 1}`}
                  aria-label={`${en ? 'Place' : 'Место'} ${index + 1}`}
                >
                  {index === 0 ? <Crown size={15} /> : index + 1}
                </span>
                <Avatar name={person.username} src={person.avatar} size={34} />
                <span className="weekly-person">
                  <strong title={person.username}>{person.username}</strong>
                  <small>
                    {en ? 'Level' : 'Уровень'} {person.level}
                    {person.id === currentUserId ? (en ? ' · You' : ' · Ты') : ''}
                  </small>
                </span>
                <span className="weekly-count">
                  <b>{person.watches.toLocaleString(en ? 'en-US' : 'ru-RU')}</b>
                  <small>{watchLabel(person.watches)}</small>
                </span>
              </a>
            </li>
          ))}
        </ol>
      ) : (
        <p className="weekly-empty">
          {en
            ? 'No views in the last 7 days. Watch a film and be the first!'
            : 'За последние 7 дней пока нет просмотров. Посмотри фильм — стань первым!'}
        </p>
      )}
    </div>
  );
}
