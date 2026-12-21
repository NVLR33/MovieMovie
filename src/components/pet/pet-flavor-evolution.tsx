"use client";

import { useEffect, useRef, useState } from "react";
import {
  PET_FLAVORS,
  petProgress,
  type PetFlavor,
  type PetSnapshot,
} from "@/lib/cinema-pet";
import CinemaPetArt from "./cinema-pet-art";

export default function PetFlavorEvolution({
  pet,
  busy,
  mutate,
  error,
}: {
  error: string;
  pet: PetSnapshot;
  busy: boolean;
  mutate: (body: Record<string, unknown>) => Promise<void>;
}) {
  const [dismissed, setDismissed] = useState(false);
  const [selected, setSelected] = useState<PetFlavor>("caramel");
  const [confirmed, setConfirmed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const eligible = petProgress(pet.experience).level === 12 && !pet.flavor;
  const open = eligible && !dismissed;
  useEffect(() => {
    if (!open) return;
    const el = dialog.current;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const overflow = document.body.style.overflow;
    el?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el?.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);
  if (!eligible) return null;
  return (
    <div className="pet-evolution-invite">
      <b>Легенда заслужила свой вкус</b>
      <p>
        12 уровень открыт. Шесть образов, один бесплатный постоянный выбор.
        Опыт, покупки и ветка характера сохранятся.
      </p>
      <button
        type="button"
        className="primary-btn"
        onClick={() => setDismissed(false)}
      >
        Выбрать финальный вкус
      </button>
      {open && (
        <dialog
          ref={dialog}
          className="pet-flavor-dialog"
          aria-labelledby="pet-flavor-title"
          onKeyDown={(event) => {
            if (event.key !== "Tab") return;
            const items = [
              ...event.currentTarget.querySelectorAll<HTMLElement>(
                'button:not(:disabled), input:not(:disabled), [tabindex="0"]',
              ),
            ];
            const first = items[0],
              last = items[items.length - 1];
            if (
              (event.shiftKey && document.activeElement === first) ||
              (!event.shiftKey && document.activeElement === last)
            ) {
              event.preventDefault();
              (event.shiftKey ? last : first)?.focus();
            }
          }}
          onCancel={(event) => {
            event.preventDefault();
            if (!busy) setDismissed(true);
          }}
        >
          <header>
            <span className="eyebrow">ФИНАЛЬНАЯ ЭВОЛЮЦИЯ · УРОВЕНЬ 12</span>
            <button
              type="button"
              className="outline-btn small"
              disabled={busy}
              onClick={() => setDismissed(true)}
            >
              Выбрать позже
            </button>
          </header>
          <h2 id="pet-flavor-title">Какой ты попкорн?</h2>
          <p>
            Бесплатно и без случайности. Примерь все вкусы. Выбор сохраняется
            навсегда; смена вкуса пока не предусмотрена. Никакого преимущества в
            рейтинге.
          </p>
          <div
            className="pet-flavor-choices"
            role="group"
            aria-label="Шесть вкусов питомца"
          >
            {PET_FLAVORS.map((flavor) => (
              <button
                type="button"
                className={`pet-flavor-choice pet-theme-${pet.theme}`}
                key={flavor.id}
                aria-pressed={selected === flavor.id}
                disabled={busy}
                onClick={() => {
                  setSelected(flavor.id);
                  setConfirmed(false);
                }}
              >
                <CinemaPetArt
                  {...pet}
                  flavor={flavor.id}
                  scene={false}
                  animated={false}
                />
                <strong>{flavor.label}</strong>
                <small>{flavor.note}</small>
              </button>
            ))}
          </div>
          <footer>
            <label>
              <input
                type="checkbox"
                checked={confirmed}
                disabled={busy}
                onChange={(event) => setConfirmed(event.target.checked)}
              />{" "}
              Сохранить «
              {PET_FLAVORS.find((flavor) => flavor.id === selected)?.label}»
              навсегда
            </label>
            <button
              type="button"
              className="primary-btn"
              disabled={busy || !confirmed}
              onClick={() =>
                void mutate({ action: "evolve", flavor: selected })
              }
            >
              {busy ? "Сохраняем…" : "Подтвердить эволюцию · бесплатно"}
            </button>
            {error && (
              <p role="alert" className="pet-error">
                {error}
              </p>
            )}
          </footer>
        </dialog>
      )}
    </div>
  );
}
