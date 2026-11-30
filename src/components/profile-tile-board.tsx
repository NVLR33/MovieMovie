'use client';

import { useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  EyeOff,
  Globe2,
  GripVertical,
  LayoutGrid,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  DEFAULT_PROFILE_LAYOUT,
  PROFILE_TILES,
  moveProfileTile,
  parseProfileLayout,
  profileTileShape,
  serializeProfileLayout,
  type ProfileTileId,
} from '@/lib/profile-layout';

export default function ProfileTileBoard({
  saved,
  editing,
  tiles,
  save,
  onCustomize,
}: {
  saved?: string | null;
  editing: boolean;
  tiles: Record<ProfileTileId, ReactNode>;
  save: (layout: string) => Promise<boolean>;
  onCustomize: () => void;
}) {
  const [order, setOrder] = useState(() => parseProfileLayout(saved));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [dragged, setDragged] = useState<ProfileTileId | null>(null);
  const [over, setOver] = useState<ProfileTileId | null>(null);
  const locked = useRef(false);
  const manager = useRef<HTMLDivElement>(null);
  const persist = async (next: ProfileTileId[], announcement: string) => {
    if (locked.current || next.join() === order.join()) return;
    locked.current = true;
    const previous = order;
    setOrder(next);
    setPending(true);
    setMessage('Сохраняем расположение…');
    let success = false;
    try {
      success = await save(serializeProfileLayout(next));
    } catch {
      /* Keep the last saved layout on failure. */
    }
    if (!success) setOrder(previous);
    setMessage(
      success
        ? `${announcement}. Сохранено в профиле.`
        : 'Не удалось сохранить. Вернули прежнее расположение. Попробуй ещё раз.',
    );
    setPending(false);
    locked.current = false;
  };
  const move = (id: ProfileTileId, direction: number) => {
    const target = order[order.indexOf(id) + direction];
    if (target)
      void persist(
        moveProfileTile(order, id, target),
        `${PROFILE_TILES.find((tile) => tile.id === id)?.label}: позиция ${order.indexOf(target) + 1}`,
      );
  };
  return (
    <section className="profile-workspace" aria-label="Плитки кинодневника">
      <div
        className="profile-section-heading"
        id="personal-journal"
        tabIndex={-1}
      >
        <div>
          <span className="eyebrow">ТВОЁ КИНО · ТВОИ ПРАВИЛА</span>
          <h2>Мой кинодневник</h2>
          <p>Живые плитки твоего киномира. Только то, что важно тебе.</p>
        </div>
        {!editing && (
          <button type="button" className="outline-btn" onClick={onCustomize}>
            <LayoutGrid size={16} /> Настроить плитки
          </button>
        )}
      </div>
      {editing && (
        <div className="profile-board-manager" ref={manager}>
          <div className="profile-board-manager-heading">
            <div>
              <b>
                <LayoutGrid size={18} /> Собери свой профиль
              </b>
              <p>
                Тяни за ручку ⋮⋮ или используй стрелки. Размер и форма
                подстраиваются под место плитки.
              </p>
            </div>
            <button
              type="button"
              className="outline-btn"
              disabled={pending}
              onClick={() =>
                void persist(
                  [...DEFAULT_PROFILE_LAYOUT],
                  'Стандартный набор восстановлен',
                )
              }
            >
              <RotateCcw size={14} /> Сбросить
            </button>
          </div>
          <div
            className="profile-tile-picker"
            role="group"
            aria-label="Видимые блоки"
          >
            {PROFILE_TILES.map((tile) => (
              <button
                type="button"
                key={tile.id}
                aria-pressed={order.includes(tile.id)}
                disabled={pending}
                onClick={() =>
                  void persist(
                    order.includes(tile.id)
                      ? order.filter((id) => id !== tile.id)
                      : [...order, tile.id],
                    `${tile.label}: ${order.includes(tile.id) ? 'скрыто' : 'добавлено'}`,
                  )
                }
              >
                <span className="profile-picker-icon">
                  {order.includes(tile.id) ? (
                    <Check size={16} />
                  ) : (
                    <Plus size={16} />
                  )}
                </span>
                <span>
                  <b>{tile.label}</b>
                  <small>{tile.description}</small>
                </span>
              </button>
            ))}
          </div>
          <small>
            Скрытие не удаляет просмотры, награды или другие данные. Настройка
            привязана к твоему аккаунту.
          </small>
        </div>
      )}
      <p className="profile-layout-status" role="status" aria-live="polite">
        {message}
      </p>
      {!order.length && (
        <div className="profile-board-empty">
          <LayoutGrid size={30} />
          <h3>Чистый лист — тоже твой стиль</h3>
          <p>
            Все плитки скрыты. Добавь нужные в настройках — твои данные на
            месте.
          </p>
          {!editing && (
            <button type="button" className="outline-btn" onClick={onCustomize}>
              Добавить плитки
            </button>
          )}
        </div>
      )}
      <div
        className="profile-tiles hud-bento profile-live-grid"
        aria-busy={pending}
      >
        {order.map((id, index) => {
          const label = PROFILE_TILES.find((tile) => tile.id === id)!.label;
          return (
            <div
              key={id}
              data-hud-tile={id}
              data-shape={profileTileShape(index, order.length)}
              data-dragging={dragged === id || undefined}
              data-drop-target={over === id || undefined}
              className={`profile-live-tile ${editing ? 'is-editing' : ''}`}
              onDragOver={(event) => {
                if (dragged && !pending) {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'move';
                  setOver(id);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragged && !pending)
                  void persist(
                    moveProfileTile(order, dragged, id),
                    `${PROFILE_TILES.find((tile) => tile.id === dragged)?.label}: позиция ${index + 1}`,
                  );
                setDragged(null);
                setOver(null);
              }}
            >
              {editing && (
                <div
                  className="profile-tile-controls"
                  role="group"
                  aria-label={`Управление: ${label}`}
                >
                  <button
                    type="button"
                    className="profile-drag-handle"
                    aria-label={`Переместить: ${label}`}
                    title="Тяни или используй клавиши ↑ и ↓"
                    draggable={!pending}
                    aria-disabled={pending}
                    onDragStart={(event) => {
                      if (locked.current) {
                        event.preventDefault();
                        return;
                      }
                      setDragged(id);
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', id);
                      const tile =
                        event.currentTarget.closest('.profile-live-tile');
                      if (tile) event.dataTransfer.setDragImage(tile, 20, 20);
                    }}
                    onDragEnd={() => {
                      setDragged(null);
                      setOver(null);
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === 'ArrowUp' ||
                        event.key === 'ArrowDown'
                      ) {
                        event.preventDefault();
                        move(id, event.key === 'ArrowUp' ? -1 : 1);
                      }
                    }}
                  >
                    <GripVertical size={17} />
                    <span>
                      {String(index + 1).padStart(2, '0')} · {label}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Выше: ${label}`}
                    disabled={pending || index === 0}
                    onClick={() => move(id, -1)}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Ниже: ${label}`}
                    disabled={pending || index === order.length - 1}
                    onClick={() => move(id, 1)}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Скрыть: ${label}`}
                    disabled={pending}
                    onClick={() => {
                      manager.current
                        ?.querySelector<HTMLButtonElement>(
                          `button[aria-pressed]`,
                        )
                        ?.focus();
                      void persist(
                        order.filter((tile) => tile !== id),
                        `${label}: скрыто`,
                      );
                    }}
                  >
                    <EyeOff size={16} />
                  </button>
                </div>
              )}
              {tiles[id]}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ProfileAtlas({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="profile-atlas-disclosure"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="eyebrow">ЗА ГРАНИЦАМИ ЭКРАНА</span>
        <strong>
          <Globe2 size={22} /> Твой киноатлас
        </strong>
        <span>Страны, любимые жанры и ритм просмотров — целый мир внутри.</span>
        <span className="profile-atlas-open">
          {open ? 'Свернуть карту' : 'Открыть карту'} <ChevronDown size={16} />
        </span>
      </summary>
      {open && children}
    </details>
  );
}
