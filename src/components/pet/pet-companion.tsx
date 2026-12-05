'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Eye,
  Hand,
  Heart,
  Moon,
  Music2,
  Pause,
  Play,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import CinemaPetArt from './cinema-pet-art';
import { browserStorage } from '@/lib/browser-preferences';
import type { PetPublic } from '@/lib/cinema-pet';
import {
  PET_INTERACTIONS,
  petReaction,
  petTicketProgress,
  type PetInteraction,
} from '@/lib/pet-companion';

const icons = {
  heart: Heart,
  hand: Hand,
  sparkles: Sparkles,
  music: Music2,
  eye: Eye,
  moon: Moon,
};
export default function PetCompanion({
  pet,
  initialAction = 'idle',
}: {
  pet: PetPublic;
  initialAction?: PetInteraction;
}) {
  const [reaction, setReaction] = useState({ kind: initialAction, serial: 0 });
  const [motion, setMotion] = useState(
    () => browserStorage.getItem('mg_pet_motion') !== 'off',
  );
  const [active, setActive] = useState(true);
  const [caught, setCaught] = useState<number | null>(null);
  const host = useRef<HTMLDivElement>(null),
    ticket = useRef<HTMLButtonElement>(null),
    replay = useRef<HTMLButtonElement>(null),
    lookFrame = useRef(0);
  const react = (kind: PetInteraction) =>
    setReaction((current) => ({ kind, serial: current.serial + 1 }));
  useEffect(() => {
    if (reaction.kind === 'idle') return;
    const timer = setTimeout(
      () => setReaction((current) => ({ ...current, kind: 'idle' })),
      petReaction(reaction.kind).duration,
    );
    return () => clearTimeout(timer);
  }, [reaction.kind, reaction.serial]);
  useEffect(() => {
    let inView = true;
    const update = () =>
      setActive(inView && document.visibilityState === 'visible');
    const observer = new IntersectionObserver((entries) => {
      inView = entries[0]?.isIntersecting ?? true;
      update();
    });
    if (host.current) observer.observe(host.current);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
      cancelAnimationFrame(lookFrame.current);
    };
  }, []);
  const progress = petTicketProgress(caught ?? 0),
    playing = caught !== null && !progress.done;
  return (
    <div
      className="pet-companion"
      ref={host}
      data-motion={motion ? 'on' : 'off'}
      data-active={active}
      data-reaction={reaction.kind}
    >
      <div className="pet-companion-toolbar">
        <span>
          <i /> ВМЕСТЕ В КАДРЕ
        </span>
        <button
          type="button"
          className="pet-motion-toggle"
          aria-label="Приостановить анимации питомца"
          aria-pressed={!motion}
          onClick={() => {
            setMotion(!motion);
            browserStorage.setItem('mg_pet_motion', motion ? 'off' : 'on');
          }}
        >
          {motion ? <Pause size={12} /> : <Play size={12} />}
          <span>{motion ? 'Пауза' : 'Оживить'}</span>
        </button>
      </div>
      <div className="pet-play-stage">
        <button
          type="button"
          className="pet-touch"
          aria-label={`Погладить питомца ${pet.name}`}
          onClick={() => react('love')}
          onPointerMove={(event) => {
            if (
              event.pointerType === 'touch' ||
              !motion ||
              matchMedia('(prefers-reduced-motion: reduce)').matches
            )
              return;
            const node = event.currentTarget,
              rect = node.getBoundingClientRect();
            const x = Math.max(
              -3,
              Math.min(
                3,
                ((event.clientX - rect.left - rect.width / 2) / rect.width) * 6,
              ),
            );
            const y = Math.max(
              -2,
              Math.min(
                2,
                ((event.clientY - rect.top - rect.height / 2) / rect.height) *
                  4,
              ),
            );
            cancelAnimationFrame(lookFrame.current);
            lookFrame.current = requestAnimationFrame(() => {
              node.style.setProperty('--pet-look-x', `${x}px`);
              node.style.setProperty('--pet-look-y', `${y}px`);
            });
          }}
          onPointerLeave={(event) => {
            cancelAnimationFrame(lookFrame.current);
            event.currentTarget.style.setProperty('--pet-look-x', '0px');
            event.currentTarget.style.setProperty('--pet-look-y', '0px');
          }}
        >
          <CinemaPetArt
            {...pet}
            key={reaction.serial}
            reaction={reaction.kind}
            animated={motion}
            scene
          />
          <span className="pet-touch-hint">
            <Hand size={12} /> Нажми, чтобы погладить
          </span>
        </button>
        {playing && (
          <button
            ref={ticket}
            className="pet-ticket-target"
            type="button"
            style={
              {
                '--ticket-x': `${progress.spot.x}%`,
                '--ticket-y': `${progress.spot.y}%`,
              } as CSSProperties
            }
            aria-label={`Поймать билет ${progress.count + 1} из ${progress.total}`}
            onClick={() => {
              const next = progress.count + 1;
              setCaught(next);
              react('catch');
              if (next === progress.total)
                requestAnimationFrame(() =>
                  replay.current?.focus({ preventScroll: true }),
                );
            }}
          >
            <Ticket size={22} />
            <span>{progress.count + 1}</span>
          </button>
        )}
      </div>
      <p
        className="pet-speech"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {petReaction(reaction.kind).reply}
      </p>
      <div
        className="pet-free-actions"
        role="group"
        aria-label="Поиграть с питомцем бесплатно"
      >
        {PET_INTERACTIONS.map((item) => {
          const Icon = icons[item.icon];
          return (
            <button
              type="button"
              key={item.id}
              data-interaction={item.id}
              aria-pressed={reaction.kind === item.id}
              onClick={() => react(item.id)}
            >
              <Icon size={15} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
      <div className="pet-ticket-game">
        <div>
          <Ticket size={16} />
          <span>
            {caught === null
              ? 'Поймай пять билетов'
              : progress.done
                ? 'Все билеты пойманы!'
                : `Поймано ${progress.count} из ${progress.total}`}
          </span>
        </div>
        <button
          ref={replay}
          type="button"
          className="pet-game-start"
          onClick={() => {
            setCaught(0);
            react('wave');
            requestAnimationFrame(() =>
              ticket.current?.focus({ preventScroll: true }),
            );
          }}
        >
          {caught === null ? 'Начать игру' : playing ? 'Заново' : 'Ещё партия'}
        </button>
        {playing && (
          <button
            type="button"
            className="pet-game-stop"
            aria-label="Закончить игру с билетами"
            onClick={() => {
              setCaught(null);
              react('wave');
              replay.current?.focus({ preventScroll: true });
            }}
          >
            <X size={14} />
          </button>
        )}
        <p role="status" aria-live="polite">
          {progress.done && caught !== null
            ? 'Отличная команда! Можно сыграть ещё. '
            : ''}
          Без таймера, трат и наград. Только ваша маленькая игра.
        </p>
      </div>
      <p className="pet-free-note">
        Общение бесплатно и без дневного лимита. Опыт и попкорн здесь не
        начисляются.
      </p>
    </div>
  );
}
