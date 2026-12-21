import {
  petCarePolicy,
  petUpgradeLevel,
  petUpgradePrice,
  type PetUpgrade,
  PET_ITEMS,
  PET_UPGRADES,
  petProgress,
  type PetSnapshot,
  type PetCare,
} from "./cinema-pet";
export function petPurchaseGoals(
  pet: Pick<PetSnapshot, "projectorLevel" | "archiveLevel" | "owned"> & {
    experience?: number;
  },
) {
  return [
    ...Object.entries(PET_UPGRADES).flatMap(([kind, upgrade]) => {
      const level = petUpgradeLevel(pet, kind as PetUpgrade),
        price = petUpgradePrice(kind as PetUpgrade, level, pet.experience);
      return price === undefined
        ? []
        : [
            {
              id: `${kind}:${level}`,
              label: `${upgrade.label} · уровень ${level + 1}`,
              price,
              purchase: {
                action: "upgrade",
                kind,
                expectedLevel: level,
                expectedCost: price,
              } as Record<string, unknown>,
            },
          ];
    }),
    ...PET_ITEMS.filter((item) => !pet.owned.includes(item.id)).map((item) => ({
      id: item.id,
      label: item.label,
      price: item.price,
      purchase: { action: "buy", id: item.id } as Record<string, unknown>,
    })),
  ];
}
/** Display-only state from the same public policies; the server remains authoritative. */
export function petCareState(
  pet: Pick<PetSnapshot, "experience" | "archiveLevel" | "balance" | "cared">,
  kind: PetCare,
) {
  const policy = petCarePolicy(kind, pet.experience, pet.archiveLevel),
    done = pet.cared.includes(kind),
    locked = petProgress(pet.experience).level < policy.level,
    missing = Math.max(0, policy.cost - pet.balance);
  return {
    cost: policy.cost,
    done,
    locked,
    missing,
    ready: !done && !locked && !missing,
    experience: policy.xp,
  };
}
