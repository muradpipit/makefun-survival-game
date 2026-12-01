// Crafting: what each recipe costs, whether the player can afford it, and the
// one-line description the HUD shows. The actual building is done by
// world.tryCraft; this file only answers "can I?" and "what does it do?" so the
// HUD and the rules never disagree about a recipe.
import { RECIPES } from './config.js';

export const CRAFT_INFO = {
  campfire: {
    ...RECIPES.campfire,
    description: 'Light + warmth. Wolves keep their distance, wounds mend nearby.',
  },
  shelter: {
    ...RECIPES.shelter,
    description: 'A lean-to of boughs. Stand inside to heal fast through the night.',
  },
  torch: {
    ...RECIPES.torch,
    description: 'A pine torch. Carries a small ring of light and warmth with you.',
  },
};

export function craftCost(kind) {
  const info = CRAFT_INFO[kind];
  if (!info) return null;
  const cost = {};
  for (const [key, value] of Object.entries(info)) {
    if (key === 'label' || key === 'key' || key === 'description') continue;
    cost[key] = value;
  }
  return cost;
}

export function canCraft(inventory, kind) {
  const cost = craftCost(kind);
  if (!cost) return false;
  return Object.entries(cost).every(([key, amount]) => (inventory[key] ?? 0) >= amount);
}

export function missingFor(inventory, kind) {
  const cost = craftCost(kind);
  if (!cost) return [];
  return Object.entries(cost)
    .filter(([key, amount]) => (inventory[key] ?? 0) < amount)
    .map(([key, amount]) => `${amount - (inventory[key] ?? 0)} more ${key}`);
}
