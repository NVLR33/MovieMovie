'use client';

import type { CSSProperties } from 'react';
import {
  Aperture,
  ArrowUpRight,
  Clapperboard,
  Film as FilmIcon,
  MoonStar,
  Sparkles,
  Star,
  Ticket,
  Zap,
} from 'lucide-react';
import type { Film } from '@/lib/data';
import {
  type RouletteStyle,
  rouletteReel,
  rouletteChambers,
  rouletteCylinderRotation,
  rouletteWheelRotation,
} from '@/lib/roulette-presentation';
import MaterialCover from '../movie/material-cover';

export type RouletteDraw = {
  items: Film[];
  winner: Film;
  phase: 'spinning' | 'done';
  serial: number;
};
type Props = {
  pool: Film[];
  style: RouletteStyle;
  draw: RouletteDraw | null;
  en: boolean;
  onSpin?: () => void;
  disabled?: boolean;
};

const stories = {
  cylinder: {
    number: '05',
    label: 'THE FINAL TAKE',
    title: 'Заряди вечер историей.',
    titleEn: 'Load your evening with a story.',
    text: 'Шесть камор. Один щелчок. Барабан замедляется — и выбранный тайтл выходит на первый план.',
    textEn: 'Six chambers. One click. The cylinder slows and your chosen title takes the spotlight.',
    hint: 'В каморах — до 6 постеров. Равные шансы у всей выборки, а не только у видимых тайтлов.',
    hintEn: 'Up to 6 posters in the chambers. Your entire selection has equal chances, not just the visible titles.',
  },
  wheel: {
    number: '01',
    label: 'THE STORY WHEEL',
    title: 'У случая хороший вкус.',
    titleEn: 'Chance has good taste.',
    text: 'Один оборот может изменить планы на вечер. Отпусти выбор — следи за стрелкой.',
    textEn:
      'One turn can change your evening. Let go of the choice. Follow the pointer.',
    hint: 'На колесе — до 8 историй. В выборе участвует вся твоя выборка.',
    hintEn:
      'Up to 8 titles on the wheel. Your entire filtered pool enters the draw.',
  },
  oracle: {
    number: '02',
    label: 'THE STORY ORACLE',
    title: 'История за пеленой.',
    titleEn: 'A story behind the mist.',
    text: 'Туман рассеется, и появится история из выбранной тобой категории. Никаких спойлеров от судьбы.',
    textEn:
      'The mist will reveal a story from your selected source. No spoilers from fate.',
    hint: 'Шар раскрывает одну из историй твоей выборки.',
    hintEn: 'The oracle reveals one title from your selection.',
  },
  slots: {
    number: '03',
    label: 'THE CINEMA JACKPOT',
    title: 'Когда-нибудь — это сегодня.',
    titleEn: 'Someday starts tonight.',
    text: 'Три барабана. Одна история. Пусть совпадение решит, что смотреть дальше.',
    textEn: 'Three reels. One story. Let a match decide what to watch next.',
    hint: 'Без ставок и трат. Все истории из выбранной категории.',
    hintEn: 'No bets, no spending. Every title from your selected source.',
  },
  projector: {
    number: '04',
    label: 'THE MIDNIGHT PICTURE HOUSE',
    title: 'Твой личный поздний сеанс.',
    titleEn: 'Your own late-night show.',
    text: 'Гаснет свет. Оживает плёнка. Киномеханик подбирает историю из твоей выборки.',
    textEn:
      'Lights down. Film rolling. The projectionist finds a story from your selection.',
    hint: 'На экране — история из выбранной категории.',
    hintEn: 'On screen: a story from your selected source.',
  },
};

function Cover({ film, className = '' }: { film: Film; className?: string }) {
  return (
    <MaterialCover
      className={className}
      film={film}
      preview={false}
      badges={false}
    />
  );
}

function Wheel({ items, draw }: { items: Film[]; draw: RouletteDraw | null }) {
  const count = items.length;
  const step = count ? 360 / count : 360;
  const selected = draw
    ? items.findIndex((film) => film.id === draw.winner.id)
    : -1;
  const point = (angle: number) => ({
    x: 160 + 145 * Math.sin((angle * Math.PI) / 180),
    y: 160 - 145 * Math.cos((angle * Math.PI) / 180),
  });
  return (
    <div className="rr-wheel-art" aria-hidden="true">
      <div className="rr-wheel-plinth" />
      <div className="rr-wheel-rim">
        <div className="rr-wheel-lights" />
        <svg
          key={draw?.serial || 0}
          viewBox="0 0 320 320"
          className="rr-wheel-disc"
          style={
            {
              '--rr-wheel-stop': `${rouletteWheelRotation(count, selected)}deg`,
            } as CSSProperties
          }
        >
          {items.map((film, index) => {
            const a = point(index * step),
              b = point((index + 1) * step);
            return (
              <g
                key={film.id}
                className={`rr-wheel-sector ${draw?.phase === 'done' && index === selected ? 'is-selected' : ''}`}
                data-film-id={film.id}
                data-index={index}
              >
                {count === 1 ? (
                  <circle cx="160" cy="160" r="145" />
                ) : (
                  <path
                    d={`M160,160 L${a.x},${a.y} A145,145 0 ${step > 180 ? 1 : 0},1 ${b.x},${b.y} Z`}
                  />
                )}
                <g transform={`rotate(${(index + 0.5) * step} 160 160)`}>
                  <text
                    x="160"
                    y="37"
                    className="rr-wheel-number"
                    textAnchor="middle"
                  >
                    {String(index + 1).padStart(2, '0')}
                  </text>
                  <text x="160" y="65" textAnchor="middle">
                    {film.title.length > 16
                      ? film.title.slice(0, 15) + '…'
                      : film.title}
                  </text>
                  <circle cx="160" cy="82" r="2" className="rr-wheel-dot" />
                </g>
              </g>
            );
          })}
        </svg>
        <div className="rr-wheel-hub">
          <Aperture size={27} />
          <span>moviemovie</span>
        </div>
        <div className="rr-wheel-pointer">
          <i />
        </div>
      </div>
      <span className="rr-wheel-plate">EST. FOR THE UNEXPECTED</span>
    </div>
  );
}

function Oracle({ draw, en }: { draw: RouletteDraw | null; en: boolean }) {
  return (
    <div className="rr-oracle-art" aria-hidden="true">
      <div className="rr-oracle-orbit orbit-one" />
      <div className="rr-oracle-orbit orbit-two" />
      <span className="rr-oracle-star star-one">✧</span>
      <span className="rr-oracle-star star-two">✦</span>
      <span className="rr-oracle-star star-three">✧</span>
      <div className="rr-oracle-ball">
        <div className="rr-oracle-mist mist-one" />
        <div className="rr-oracle-mist mist-two" />
        <div className="rr-oracle-facet" />
        <div
          className="rr-oracle-vision"
          data-film-id={draw?.phase === 'done' ? draw.winner.id : undefined}
          key={draw?.serial || 0}
        >
          {draw?.phase === 'done' ? (
            <>
              <Cover film={draw.winner} />
              <span>{en ? 'A NEW CHAPTER' : 'НОВАЯ ГЛАВА'}</span>
            </>
          ) : (
            <>
              <Sparkles size={35} />
              <b>{draw ? '···' : '?'}</b>
              <span>{en ? 'A STORY AWAITS' : 'ИСТОРИЯ УЖЕ БЛИЗКО'}</span>
            </>
          )}
        </div>
        <div className="rr-oracle-reflection" />
      </div>
      <div className="rr-oracle-neck" />
      <div className="rr-oracle-base">
        <span>✦ &nbsp; M M &nbsp; ✦</span>
      </div>
      <div className="rr-oracle-floor" />
    </div>
  );
}

function Slots({
  items,
  draw,
  en,
}: {
  items: Film[];
  draw: RouletteDraw | null;
  en: boolean;
}) {
  return (
    <div className="rr-slots-art" aria-hidden="true">
      <div className="rr-slot-cabinet">
        <div className="rr-slot-marquee">
          <Star size={13} fill="currentColor" />
          <span>
            CINEMA
            <br />
            <b>JACKPOT</b>
          </span>
          <Star size={13} fill="currentColor" />
        </div>
        <div className="rr-slot-display">
          {[0, 1, 2].map((column) => (
            <div className="rr-reel-window" key={column}>
              {draw ? (
                <div
                  key={draw.serial}
                  className="rr-reel-tape"
                  style={
                    {
                      '--rr-reel-duration': `${2.7 + column * 0.35}s`,
                    } as CSSProperties
                  }
                >
                  {rouletteReel(items, draw.winner, column * 2).map(
                    (film, row) => (
                      <div
                        key={row}
                        className={`rr-reel-cell ${row === 7 ? 'rr-reel-final' : ''}`}
                        data-film-id={row === 7 ? film.id : undefined}
                      >
                        <Cover film={film} />
                      </div>
                    ),
                  )}
                </div>
              ) : (
                <div className="rr-reel-idle">
                  {column === 0 ? (
                    <Ticket />
                  ) : column === 1 ? (
                    <FilmIcon />
                  ) : (
                    <Star />
                  )}
                  <b>{column === 0 ? 'M' : column === 1 ? 'O' : 'V'}</b>
                </div>
              )}
            </div>
          ))}
          <span className="rr-slot-payline" />
        </div>
        <div className="rr-slot-console">
          <i />
          <span>
            {draw?.phase === 'done'
              ? en
                ? 'ONE STORY. THREE OF A KIND.'
                : 'ТРИ СОВПАДЕНИЯ. ОДНА ИСТОРИЯ.'
              : en
                ? 'YOUR SELECTION. EQUAL CHANCES.'
                : 'ТВОЯ ВЫБОРКА. РАВНЫЕ ШАНСЫ.'}
          </span>
          <i />
        </div>
        <div className="rr-slot-tray">
          <span>NO COINS. JUST CINEMA.</span>
        </div>
      </div>
      <div className="rr-slot-lever">
        <i />
        <b />
      </div>
      <div className="rr-slot-feet">
        <i />
        <i />
      </div>
    </div>
  );
}

function Projector({
  items,
  draw,
  en,
}: {
  items: Film[];
  draw: RouletteDraw | null;
  en: boolean;
}) {
  return (
    <div className="rr-projector-art" aria-hidden="true">
      <div className="rr-projector-stars">
        ✦<span>✧</span>
        <i>✦</i>
      </div>
      <div className="rr-projector-beam" />
      <div className="rr-projector-unit">
        <div className="rr-projector-reels">
          {[0, 1].map((i) => (
            <div className="rr-projector-reel" key={i}>
              <i />
              <i />
              <i />
              <b />
            </div>
          ))}
        </div>
        <div className="rr-projector-body">
          <Aperture size={22} />
          <div className="rr-projector-grille" />
          <span>MM / 35</span>
        </div>
        <div className="rr-projector-lens" />
        <div className="rr-projector-stand" />
      </div>
      <div className="rr-projector-screen">
        <div className="rr-projector-screen-top">
          <i />
          {en ? 'A PRIVATE SCREENING' : 'ЗАКРЫТЫЙ ПОКАЗ'}
          <i />
        </div>
        <div className="rr-projector-picture">
          {draw ? (
            <div key={draw.serial} className="rr-projection-tape">
              {rouletteReel(items, draw.winner, 1).map((film, index) => (
                <div
                  className="rr-projection-frame"
                  key={index}
                  data-film-id={index === 7 ? film.id : undefined}
                >
                  <Cover film={film} />
                  <span>{film.year}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rr-projector-countdown">
              <MoonStar size={20} />
              <b>35</b>
              <span>mm / AFTER HOURS</span>
            </div>
          )}
          <div className="rr-projection-grain" />
        </div>
        <div className="rr-projector-screen-bottom">
          {draw?.phase === 'done' ? (
            <>
              <span>
                {['Фильм', 'Мультфильм', 'Аниме-фильм'].includes(
                  draw.winner.category,
                ) && draw.winner.duration > 0
                  ? `${draw.winner.duration} ${en ? 'MIN' : 'МИН'}`
                  : draw.winner.category}
              </span>
              <Star size={10} />
              <span>{en ? 'LIGHTS DOWN' : 'ГАСИМ СВЕТ'}</span>
            </>
          ) : (
            <>
              <Clapperboard size={11} />
              <span>
                {en
                  ? 'YOUR EVENING. YOUR PREMIERE.'
                  : 'ТВОЙ ВЕЧЕР. ТВОЯ ПРЕМЬЕРА.'}
              </span>
            </>
          )}
        </div>
      </div>
      <div className="rr-projector-floor" />
    </div>
  );
}

function Cylinder({ items, draw, en }: { items: Film[]; draw: RouletteDraw | null; en: boolean }) {
  const chambers = rouletteChambers(items, draw?.winner);
  const selected = draw ? chambers.findIndex(film => film.id === draw.winner.id) : -1;
  return (
    <div className="rr-cylinder-art" aria-hidden="true">
      <span className="rr-cylinder-caption">MM / SIX-SHOT CINEMA</span>
      <div className="rr-cylinder-sight"><i />{en ? 'NEXT STORY' : 'СЛЕДУЮЩАЯ ИСТОРИЯ'}</div>
      <div className="rr-cylinder-frame">
        <div className="rr-cylinder-disc" key={draw?.serial ?? 0}
          style={{ '--rr-cylinder-stop': `${rouletteCylinderRotation(selected)}deg` } as CSSProperties}>
          {Array.from({ length: 6 }, (_, index) => {
            const film = chambers[index];
            return <div key={index} className={`rr-cylinder-chamber ${draw?.phase === 'done' && index === selected ? 'is-selected' : ''}`}
              data-index={index} data-film-id={film?.id}
              style={{ '--chamber-angle': `${index * 60}deg` } as CSSProperties}>
              <span className="rr-cylinder-load">{film ? <Cover film={film} /> : <span className="rr-cylinder-empty">MM</span>}</span>
            </div>;
          })}
          <div className="rr-cylinder-hub"><Aperture size={27} /><span>TAKE / 01</span></div>
        </div>
      </div>
      {draw?.phase === 'done' && <div key={`shot-${draw.serial}`} className="rr-cylinder-shot" data-film-id={draw.winner.id}>
        <Cover film={draw.winner} /><span>{en ? 'YOUR NEXT STORY' : 'ТВОЯ СЛЕДУЮЩАЯ ИСТОРИЯ'}</span>
      </div>}
      <span className="rr-cylinder-footnote">{en ? 'NO STAKES. JUST STORIES.' : 'БЕЗ СТАВОК. ТОЛЬКО ИСТОРИИ.'}</span>
    </div>
  );
}

export default function RouletteMachine({
  pool,
  style,
  draw,
  en,
  onSpin,
  disabled,
}: Props) {
  const story = stories[style];
  const items = draw?.items || pool.slice(0, 8);
  return (
    <div
      className="rr-machine"
      data-machine={style}
      data-phase={draw?.phase || 'idle'}
      data-displayed-winner={
        draw?.phase === 'done' ? draw.winner.id : undefined
      }
    >
      <div className="rr-machine-topline">
        <span>
          <i />
          {story.label}
        </span>
        <span>VOL. {story.number}</span>
      </div>
      <div className="rr-machine-layout">
        <div className="rr-art-group">
          {style === 'cylinder' ? (
            <Cylinder items={items} draw={draw} en={en} />
          ) : style === 'wheel' ? (
            <Wheel items={items} draw={draw} />
          ) : style === 'oracle' ? (
            <Oracle draw={draw} en={en} />
          ) : style === 'slots' ? (
            <Slots items={items} draw={draw} en={en} />
          ) : (
            <Projector items={items} draw={draw} en={en} />
          )}
          {onSpin && (
            <button
              type="button"
              className="rr-machine-trigger"
              onClick={onSpin}
              disabled={disabled}
              aria-label={
                en ? 'Start this cinema machine' : 'Запустить этот киномеханизм'
              }
            >
              <span className="rr-machine-trigger-label">
                {en ? 'Tap to discover' : 'Нажми, чтобы выбрать'}
              </span>
            </button>
          )}
        </div>
        <div className="rr-machine-copy">
          <span className="rr-machine-number">
            {story.number}
            <ArrowUpRight size={17} />
          </span>
          <h3>{en ? story.titleEn : story.title}</h3>
          <p>{en ? story.textEn : story.text}</p>
          <span className="rr-machine-rule" />
          <small>{en ? story.hintEn : story.hint}</small>
        </div>
      </div>
      <div className="rr-machine-bottomline">
        <span>
          {draw?.phase === 'spinning' ? (
            <Zap size={11} />
          ) : (
            <Sparkles size={11} />
          )}{' '}
          {draw?.phase === 'done'
            ? en
              ? 'THE STORY IS YOURS'
              : 'ЭТА ИСТОРИЯ — ТВОЯ'
            : en
              ? 'LET CHANCE DIRECT'
              : 'СЛУЧАЙ В РЕЖИССЁРСКОМ КРЕСЛЕ'}
        </span>
        <span className="rr-machine-lamps">
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  );
}
