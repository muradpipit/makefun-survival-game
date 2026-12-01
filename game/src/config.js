// Ashenwood tuning: every number that shapes how the game feels lives here,
// so balance can change without touching the rules in world.js or enemies.js.
export const STEP = 1 / 60;

export const WORLD = {
  width: 2600,
  height: 1900,
  // One full day (day + night) in seconds of play.
  dayLength: 80,
  nightLength: 50,
  // Fraction of the day that is daylight; the rest is night.
  dayFraction: 80 / 130,
};

export const PLAYER = {
  radius: 16,
  speed: 175,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains this much per second; a full belly lasts about three minutes.
  hungerDrain: 0.55,
  // Health lost per second while starving, and while standing in the dark cold.
  starveDrain: 2.2,
  // Health regained per second while resting beside a lit campfire.
  fireHeal: 1.6,
  // Health regained per second while standing inside a finished shelter.
  shelterHeal: 3.0,
  // Reach, in world pixels, for gathering and for the axe swing.
  reach: 92,
  swingSeconds: 0.34,
  swingDamage: 34,
  gatherSeconds: 0.45,
};

export const WOLF = {
  radius: 15,
  speed: 132,
  nightSpeed: 158,
  maxHealth: 68,
  biteDamage: 9,
  biteSeconds: 0.9,
  // Wolves keep this far from a lit campfire; they circle instead of charging in.
  fireKeepAway: 190,
  // How far a wolf can sense the player and start hunting.
  senseRange: 520,
  // Wolves melt away at dawn.
  fleeAtDawn: true,
};

export const RESOURCES = {
  tree: { hits: 3, yields: { wood: 2 } },
  rock: { hits: 3, yields: { stone: 2 } },
  bush: { hits: 2, yields: { berry: 3 } },
  // A fallen log gives a quick burst of wood for the first campfire.
  log: { hits: 2, yields: { wood: 3 } },
};

export const FOOD = {
  berry: { hunger: 14, health: 0 },
  meat: { hunger: 34, health: 6 },
};

export const RECIPES = {
  campfire: { wood: 5, stone: 3, label: 'Campfire', key: '1' },
  shelter: { wood: 8, stone: 4, label: 'Shelter', key: '2' },
  torch: { wood: 2, label: 'Torch', key: '3' },
};

// How many wolves may hunt on each night; later nights are harder.
export function wolvesForNight(night) {
  return Math.min(2 + night, 6);
}

// Berry bushes regrow this many seconds after being picked bare.
export const BUSH_REGROW_SECONDS = 45;
