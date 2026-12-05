'use client';
import React from 'react';
import { Award, ChevronDown, Clapperboard } from 'lucide-react';
import type { Film } from '@/lib/data';

export function InfoInlineLinks({
  value,
  param = 'search',
  go,
}: {
  value?: string | null;
  param?: string;
  go: (url: string) => void;
}) {
  const items = (value || 'Неизвестно')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

  return (
    <span className="info-inline-links">
      {items.map((item, index) => (
        <React.Fragment key={index}>
          {index > 0 && (
            <span className="info-inline-separator">, </span>
          )}

          <button
            type="button"
            className="info-inline-link"
            onClick={() =>
              go(`/catalog?${param}=${encodeURIComponent(item)}`)
            }
          >
            {item}
          </button>
        </React.Fragment>
      ))}
    </span>
  );
}

/** Credits live with the title, not in a second dossier below the rating. */
export function TitleHeaderFacts({ film, go }: { film: Pick<Film, 'director' | 'country' | 'franchise' | 'festivalRecognized' | 'cast' | 'studio'>; go: (url: string) => void }) {
  const creditList = (value: string, label: string, param = 'search') => {
    const items = value.split(/[,;\n\r]+/).map(item => item.trim()).filter(Boolean);
    if (!items.length) return <span className="detail-credit-empty">Пока не указано</span>;
    if (items.length <= 2) return <InfoInlineLinks value={items.join(', ')} param={param} go={go} />;
    return <details className="detail-credit-list"><summary aria-label={`${label}: показать полный список`}><span><span className="detail-credit-preview">{items.slice(0, 2).join(', ')}</span><small>ещё {items.length - 2}</small></span><ChevronDown size={13} aria-hidden="true" /></summary><div className="detail-credit-expanded"><InfoInlineLinks value={items.join(', ')} param={param} go={go} /></div></details>;
  };
  return <section className="detail-header-facts" id="story-file" tabIndex={-1} aria-label="Сведения о тайтле">
    <header><span><Clapperboard size={13} />Сведения о тайтле</span>{film.festivalRecognized && <span className="detail-festival-credit"><Award size={12} />Фестивальное кино</span>}</header>
    <dl>
      <div className="detail-credit"><dt>Режиссёр</dt><dd>{film.director?.trim() ? <InfoInlineLinks value={film.director} go={go} /> : <span className="detail-credit-empty">Пока не указан</span>}</dd></div>
      {!!film.country?.trim() && <div className="detail-credit"><dt>Страна</dt><dd><InfoInlineLinks value={film.country} go={go} /></dd></div>}
      {!!film.franchise?.trim() && <div className="detail-credit detail-credit-wide"><dt>Франшиза</dt><dd><InfoInlineLinks value={film.franchise} go={go} /></dd></div>}
      {!!film.cast?.trim() && <div className="detail-credit detail-credit-wide detail-credit-cast"><dt>В ролях</dt><dd>{creditList(film.cast, 'В ролях')}</dd></div>}
      {!!film.studio?.trim() && <div className="detail-credit detail-credit-wide"><dt>Студии</dt><dd>{creditList(film.studio, 'Студии', 'studio')}</dd></div>}
    </dl>
  </section>;
}
