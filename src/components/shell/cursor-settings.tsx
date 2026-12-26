'use client';

import { useId } from 'react';
import { Check, MousePointer2 } from 'lucide-react';
import { CURSOR_COLLECTION } from '@/lib/cursor-collection';
import { useCursorPreference } from '@/hooks/use-cursor-preference';

export default function CursorSettings({ en = false }: { en?: boolean }) {
  const [selected, setSelected] = useCursorPreference();
  const group = useId(),
    helpId = useId();
  return (
    <section className="settings-section settings-cursors">
      <div className="settings-section-heading">
        <MousePointer2 size={18} aria-hidden="true" />
        <div>
          <h3>{en ? 'Cursor collection' : 'Коллекция курсоров'}</h3>
          <p>
            {en
              ? 'Five original shapes. No trails, no lag — choose your pointer.'
              : 'Пять авторских форм. Без шлейфов и задержки — выбери свой указатель.'}
          </p>
        </div>
      </div>
      <fieldset className="settings-cursor-grid" aria-describedby={helpId}>
        <legend className="settings-sr-only">
          {en ? 'Site cursor' : 'Курсор сайта'}
        </legend>
        <label className="settings-cursor-card" data-choice="system">
          <input
            type="radio"
            name={group}
            checked={selected === 'system'}
            onChange={() => setSelected('system')}
            aria-label={en ? 'System cursor' : 'Системный курсор'}
          />
          <span className="settings-cursor-preview" aria-hidden="true">
            <MousePointer2 size={34} />
          </span>
          <span className="settings-cursor-name">
            {en ? 'System' : 'Системный'}
            {selected === 'system' && <Check size={13} aria-hidden="true" />}
          </span>
          <small>
            {en ? 'Your usual OS pointer' : 'Обычный указатель устройства'}
          </small>
        </label>
        {CURSOR_COLLECTION.map((cursor) => (
          <label
            className="settings-cursor-card"
            data-choice={cursor.id}
            key={cursor.id}
          >
            <input
              type="radio"
              name={group}
              checked={selected === cursor.id}
              onChange={() => setSelected(cursor.id)}
              aria-label={en ? cursor.en : cursor.ru}
            />
            {/* Static, local SVGs are also the actual native cursor assets. */}
            <span className="settings-cursor-preview" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/cursors/${cursor.id}.svg`}
                width={48}
                height={48}
                alt=""
                draggable={false}
              />
              <span className="settings-cursor-number">
                0{CURSOR_COLLECTION.indexOf(cursor) + 1}
              </span>
            </span>
            <span className="settings-cursor-name">
              {en ? cursor.en : cursor.ru}
              {selected === cursor.id && <Check size={13} aria-hidden="true" />}
            </span>
            <small>{en ? cursor.descriptionEn : cursor.descriptionRu}</small>
          </label>
        ))}
      </fieldset>
      <p className="settings-context-note" id={helpId}>
        {en
          ? 'Applied instantly and kept in this browser. On touchscreens and in system high contrast, your standard pointer is used. Text, resize and drag cursors remain native. Static even with reduced motion.'
          : 'Меняется сразу и запоминается в браузере. На сенсорных экранах и при системной высокой контрастности остаётся стандартный указатель. Ввод текста, изменение размеров и перетаскивание — системные. Курсоры статичные, в том числе при уменьшении движения.'}
      </p>
      <p className="settings-cursor-status" role="status">
        {en ? 'Selected: ' : 'Выбрано: '}
        {selected === 'system'
          ? en
            ? 'system cursor'
            : 'системный курсор'
          : CURSOR_COLLECTION.find((cursor) => cursor.id === selected)?.[
              en ? 'en' : 'ru'
            ]}
      </p>
    </section>
  );
}
