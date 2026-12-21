"use client";

import { useEffect, useState } from "react";
import CinemaPetArt from "./cinema-pet-art";
import { PET_FLAVORS, petStageName, type PetPublic } from "@/lib/cinema-pet";

export default function PublicCinemaPet({ userId }: { userId: number }) {
  const [pet, setPet] = useState<{ userId: number; data: PetPublic } | null>(
    null,
  );
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/pet?userId=${userId}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((result) => {
        if (!controller.signal.aborted && result?.pet)
          setPet({ userId, data: result.pet });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [userId]);
  if (pet?.userId !== userId) return null;
  const p = pet.data;
  return (
    <section
      className={`public-cinema-pet pet-theme-${p.theme}`}
      aria-label="Кинопитомец"
    >
      <CinemaPetArt {...p} />
      <div>
        <span className="eyebrow">КИНОСПУТНИК</span>
        <h3>{p.name}</h3>
        <p>
          {petStageName(p.experience, p.branch)} · уровень {p.level}{p.flavor ? ` · ${PET_FLAVORS.find(item => item.id === p.flavor)?.label}` : ""}
        </p>
        <small>
          Личный питомец киномана. Баланс и история действий приватны.
        </small>
      </div>
    </section>
  );
}
