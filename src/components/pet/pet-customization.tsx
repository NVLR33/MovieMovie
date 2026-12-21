'use client';

import { useState } from 'react';
import { Check, Eye, LockKeyhole } from 'lucide-react';
import CinemaPetArt from './cinema-pet-art';
import {
  PET_FORM_DETAILS,
  PET_ITEMS,
  PET_LEVEL_XP,
  PET_STAGE_LEVELS,
  petProgress,
  petStageName,
  type PetSnapshot,
} from '@/lib/cinema-pet';

export function PetFittingRoom({
  pet,
  itemId,
  reset,
}: {
  pet: PetSnapshot;
  itemId: string | null;
  reset: () => void;
}) {
  const item = PET_ITEMS.find((item) => item.id === itemId);
  const theme = item?.id.startsWith('theme:')
    ? item.id.split(':')[1]
    : pet.theme;
  const accessory = item?.id.startsWith('accessory:')
    ? item.id.split(':')[1]
    : pet.accessory;
  const equipped =
    item?.id === `theme:${pet.theme}` ||
    item?.id === `accessory:${pet.accessory}`;
  return (
    <section
      className={`pet-fitting-room pet-theme-${theme}`}
      aria-label="Примерочная питомца"
    >
      <CinemaPetArt {...pet} accessory={accessory} scene />
      <div>
        <span className="eyebrow">
          <Eye size={12} /> БЕСПЛАТНАЯ ПРИМЕРКА
        </span>
        <h4>{item?.label || 'Твой текущий образ'}</h4>
        <p>
          {!item || equipped
            ? 'Так питомец выглядит сейчас. Образ сохранён.'
            : 'Только предпросмотр. Предмет ещё не надет и попкорн не потрачен.'}
        </p>
        {item && !equipped && (
          <button type="button" className="outline-btn small" onClick={reset}>
            Вернуть текущий образ
          </button>
        )}
      </div>
    </section>
  );
}
export function PetEvolutionRoad({ pet }: { pet: PetSnapshot }) {
  const [selected, setSelected] = useState<number | null>(null);
  const current = petProgress(pet.experience),
    stage = selected ?? current.stage;
  const level = PET_STAGE_LEVELS[stage],
    experience = PET_LEVEL_XP[level - 1],
    earned = current.level >= level;
  return (
    <div className="pet-form-gallery">
      <p className="pet-small-note">
        Новая форма на каждом из 12 уровней. Пороги опыта не изменились: твой
        прогресс и открытая финальная форма сохранены.
      </p>
      <div
        className={`pet-form-preview ${earned ? 'is-earned' : ''}`}
        aria-label="Предпросмотр формы питомца"
      >
        <CinemaPetArt
          flavor={pet.flavor}
          room={pet.room}
          experience={experience}
          branch={pet.branch}
          name={pet.name}
        />
        <div>
          <span className="eyebrow">
            {earned ? <Check size={12} /> : <LockKeyhole size={12} />}{' '}
            {earned ? 'ФОРМА ОТКРЫТА' : 'ПРЕДПРОСМОТР БУДУЩЕГО'}
          </span>
          <h4>{petStageName(experience, pet.branch)}</h4>
          <p>{PET_FORM_DETAILS[stage]}</p>
          <small>
            {earned
              ? `Уровень ${level} · уже в вашей истории`
              : `Ещё ${Math.max(0, experience - pet.experience)} опыта до уровня ${level}. Предпросмотр не меняет прогресс.`}
          </small>
        </div>
      </div>
      <div
        className="pet-evolution-road"
        role="group"
        aria-label="Двенадцать форм питомца"
      >
        {PET_STAGE_LEVELS.map((level, index) => {
          const xp = PET_LEVEL_XP[level - 1],
            open = current.level >= level;
          return (
            <button
              type="button"
              key={level}
              className={`pet-form-step ${open ? 'is-open' : ''} ${current.stage === index ? 'is-current' : ''}`}
              aria-pressed={stage === index}
              aria-label={`Посмотреть форму ${level}: ${petStageName(xp, pet.branch)}${open ? ', открыта' : ', пока не открыта'}`}
              onClick={() => setSelected(index)}
            >
              <span className="pet-form-index">
                {String(level).padStart(2, '0')}
                {open ? <Check size={11} /> : <LockKeyhole size={11} />}
              </span>
              <CinemaPetArt experience={xp} branch={pet.branch} />
              <b>{petStageName(xp, pet.branch)}</b>
              <small>
                Уровень {level} · {xp} опыта
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
