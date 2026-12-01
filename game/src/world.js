// The world: one state object, the forest it grows from a seed, and the rules
// that move it forward one fixed step at a time — daylight, hunger, gathering,
// building and death. Wolves live in enemies.js; recipes live in craft.js;
// this file owns the shared state both of them read and write.
import { BUSH_REGROW_SECONDS, FOOD, PLAYER, RECIPES, RESOURCES, STEP, WORLD } from './config.js';

export const EVENT_GATHER = 1;
export const EVENT_HURT = 2;
export const EVENT_CRAFT = 4;
export const EVENT_EAT = 8;
export const EVENT_WOLF_DOWN = 16;
export const EVENT_DAY = 32;
export const EVENT_NIGHT = 64;
export const EVENT_OVER = 128;
export const EVENT_WOLF_BITE = 256;

const TREE_COUNT = 46;
const ROCK_COUNT = 22;
const BUSH_COUNT = 18;
const LOG_COUNT = 6;
const FLOWER_COUNT = 60;
const GRASS_COUNT = 260;

function scatter(random, count, margin) {
  const spots = [];
  for (let i = 0; i < count; i += 1) {
    spots.push({
      x: random.range(margin, WORLD.width - margin),
      y: random.range(margin, WORLD.height - margin),
    });
  }
  return spots;
}

function makeResource(kind, x, y, random) {
  const def = RESOURCES[kind];
  return {
    kind,
    x,
    y,
    hits: def.hits,
    maxHits: def.hits,
    // Berry bushes come back after a while; trees and rocks do not.
    regrowIn: 0,
    sway: random.range(0, Math.PI * 2),
    size: random.range(0.85, 1.25),
  };
}

export function createWorld(random) {
  const state = {
    day: 1,
    // Seconds into the current day/night cycle.
    clock: 8,
    time: 0,
    over: false,
    cause: '',
    player: {
      x: WORLD.width / 2,
      y: WORLD.height / 2,
      facing: 1,
      health: PLAYER.maxHealth,
      hunger: PLAYER.maxHunger,
      swingIn: 0,
      gatherIn: 0,
      hurtIn: 0,
      torch: false,
    },
    inventory: { wood: 0, stone: 0, berry: 0, meat: 0 },
    resources: [],
    buildings: [],
    wolves: [],
    weather: { rain: false, rainIn: 26, drops: [] },
    floaters: [],
    toasts: [],
    stats: { gathered: 0, built: 0, wolvesDown: 0, eaten: 0 },
    // Set by staging code (screenshots) to place a wolf on screen in daylight.
    forceWolf: false,
  };

  function reset() {
    state.day = 1;
    state.clock = 8;
    state.time = 0;
    state.over = false;
    state.cause = '';
    state.player.x = WORLD.width / 2;
    state.player.y = WORLD.height / 2;
    state.player.facing = 1;
    state.player.health = PLAYER.maxHealth;
    state.player.hunger = PLAYER.maxHunger;
    state.player.swingIn = 0;
    state.player.gatherIn = 0;
    state.player.hurtIn = 0;
    state.player.torch = false;
    state.inventory = { wood: 0, stone: 0, berry: 0, meat: 0 };
    state.resources = [];
    state.buildings = [];
    state.wolves = [];
    state.weather = { rain: false, rainIn: 26, drops: [] };
    state.floaters = [];
    state.toasts = [];
    state.stats = { gathered: 0, built: 0, wolvesDown: 0, eaten: 0 };
    state.forceWolf = false;
    for (const spot of scatter(random, TREE_COUNT, 90)) state.resources.push(makeResource('tree', spot.x, spot.y, random));
    for (const spot of scatter(random, ROCK_COUNT, 90)) state.resources.push(makeResource('rock', spot.x, spot.y, random));
    for (const spot of scatter(random, BUSH_COUNT, 90)) state.resources.push(makeResource('bush', spot.x, spot.y, random));
    for (const spot of scatter(random, LOG_COUNT, 120)) state.resources.push(makeResource('log', spot.x, spot.y, random));
    state.decor = {
      flowers: scatter(random, FLOWER_COUNT, 60).map((s) => ({ ...s, hue: random.pick(['#e8a2c0', '#f2d06b', '#c9a7eb', '#f6f6f6']) })),
      grass: scatter(random, GRASS_COUNT, 40),
    };
  }

  function toast(text) {
    state.toasts.push({ text, left: 3.2 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function floater(x, y, text, color) {
    state.floaters.push({ x, y, text, color, left: 1.1 });
  }

  function isNight() {
    const cycle = WORLD.dayLength + WORLD.nightLength;
    return (state.clock % cycle) >= WORLD.dayLength;
  }

  function cycleFraction() {
    const cycle = WORLD.dayLength + WORLD.nightLength;
    return (state.clock % cycle) / cycle;
  }

  function daylight() {
    // 1 at noon, 0 deep at night; dawn and dusk ramp between.
    const frac = cycleFraction();
    const dayEnd = WORLD.dayLength / (WORLD.dayLength + WORLD.nightLength);
    if (frac < dayEnd) {
      const t = frac / dayEnd;
      if (t < 0.08) return t / 0.08;
      if (t > 0.9) return 1 - (t - 0.9) / 0.1;
      return 1;
    }
    const t = (frac - dayEnd) / (1 - dayEnd);
    if (t < 0.1) return 1 - t / 0.1;
    if (t > 0.92) return (t - 0.92) / 0.08;
    return 0;
  }

  function nearestResource(x, y, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const resource of state.resources) {
      if (resource.hits <= 0) continue;
      const d = Math.hypot(resource.x - x, resource.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = resource;
      }
    }
    return best;
  }

  function nearestWolf(x, y, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const wolf of state.wolves) {
      if (wolf.health <= 0) continue;
      const d = Math.hypot(wolf.x - x, wolf.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = wolf;
      }
    }
    return best;
  }

  // A click in the world: swing the axe at a wolf first, otherwise gather.
  function actAt(wx, wy) {
    const player = state.player;
    if (player.swingIn > 0 || player.gatherIn > 0 || state.over) return 0;
    const wolf = nearestWolf(wx, wy, PLAYER.reach + 30);
    if (wolf && Math.hypot(wolf.x - player.x, wolf.y - player.y) <= PLAYER.reach + 26) {
      player.swingIn = PLAYER.swingSeconds;
      player.facing = wolf.x >= player.x ? 1 : -1;
      wolf.health -= PLAYER.swingDamage;
      floater(wolf.x, wolf.y - 24, `-${PLAYER.swingDamage}`, '#ffd166');
      if (wolf.health <= 0) {
        state.inventory.meat += 1;
        state.stats.wolvesDown += 1;
        floater(wolf.x, wolf.y - 40, '+1 meat', '#ff9d76');
        toast('Wolf down — +1 meat. Cook your courage.');
        return EVENT_WOLF_DOWN;
      }
      return EVENT_HURT;
    }
    const resource = nearestResource(player.x, player.y, PLAYER.reach);
    if (resource) {
      player.gatherIn = PLAYER.gatherSeconds;
      player.facing = resource.x >= player.x ? 1 : -1;
      resource.hits -= 1;
      const yields = RESOURCES[resource.kind].yields;
      let gained = '';
      for (const [key, amount] of Object.entries(yields)) {
        state.inventory[key] += amount;
        gained += `+${amount} ${key} `;
        state.stats.gathered += amount;
      }
      floater(resource.x, resource.y - 30, gained.trim(), '#b8f29a');
      if (resource.hits <= 0 && resource.kind === 'bush') resource.regrowIn = BUSH_REGROW_SECONDS;
      return EVENT_GATHER;
    }
    // A hopeful swing at empty air still shows the axe, so input feels instant.
    player.swingIn = PLAYER.swingSeconds;
    player.facing = wx >= player.x ? 1 : -1;
    return 0;
  }

  function tryCraft(kind) {
    const recipe = RECIPES[kind];
    if (!recipe || state.over) return 0;
    for (const [key, amount] of Object.entries(recipe)) {
      if (key === 'label' || key === 'key') continue;
      if ((state.inventory[key] ?? 0) < amount) {
        toast(`Need ${amount} ${key} for ${recipe.label} — you have ${state.inventory[key] ?? 0}.`);
        return 0;
      }
    }
    for (const [key, amount] of Object.entries(recipe)) {
      if (key === 'label' || key === 'key') continue;
      state.inventory[key] -= amount;
    }
    const player = state.player;
    if (kind === 'torch') {
      player.torch = true;
      toast('Torch lit — a small circle of safety follows you.');
    } else {
      const place = { kind, x: player.x + player.facing * 64, y: player.y + 30 };
      state.buildings.push(place);
      toast(`${recipe.label} built.`);
    }
    state.stats.built += 1;
    return EVENT_CRAFT;
  }

  function eat() {
    const player = state.player;
    if (state.over) return 0;
    const food = state.inventory.meat > 0 ? 'meat' : state.inventory.berry > 0 ? 'berry' : null;
    if (!food) {
      toast('Nothing to eat — gather berries from the bushes.');
      return 0;
    }
    state.inventory[food] -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD[food].hunger);
    player.health = Math.min(PLAYER.maxHealth, player.health + FOOD[food].health);
    state.stats.eaten += 1;
    floater(player.x, player.y - 34, `+${FOOD[food].hunger} hunger`, '#b8f29a');
    return EVENT_EAT;
  }

  function nearFire() {
    for (const building of state.buildings) {
      if (building.kind !== 'campfire') continue;
      if (Math.hypot(building.x - state.player.x, building.y - state.player.y) < 150) return building;
    }
    return null;
  }

  function insideShelter() {
    for (const building of state.buildings) {
      if (building.kind !== 'shelter') continue;
      if (Math.hypot(building.x - state.player.x, building.y - state.player.y) < 95) return building;
    }
    return null;
  }

  function step(dt, moveX, moveY) {
    if (state.over) return EVENT_OVER;
    let events = 0;
    const player = state.player;
    const wasNight = isNight();

    // Movement, clamped inside the forest.
    const speed = PLAYER.speed * (player.gatherIn > 0 ? 0.35 : 1);
    player.x = Math.min(WORLD.width - 30, Math.max(30, player.x + moveX * speed * dt));
    player.y = Math.min(WORLD.height - 30, Math.max(30, player.y + moveY * speed * dt));
    if (moveX !== 0) player.facing = moveX > 0 ? 1 : -1;
    if (player.swingIn > 0) player.swingIn -= dt;
    if (player.gatherIn > 0) player.gatherIn -= dt;
    if (player.hurtIn > 0) player.hurtIn -= dt;

    // The clock drives the day: dusk, night, dawn, new day.
    state.clock += dt;
    state.time += dt;
    const nowNight = isNight();
    if (!wasNight && nowNight) {
      events |= EVENT_NIGHT;
      toast('Night falls — wolves hunt. Stay near firelight.');
    } else if (wasNight && !nowNight) {
      events |= EVENT_DAY;
      state.day += 1;
      toast(`Day ${state.day} — you survived the night.`);
    }

    // Hunger always falls; starvation eats health instead.
    player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
    if (player.hunger <= 0) player.health -= PLAYER.starveDrain * dt;
    // Warmth and shelter heal; the cold dark hurts a little on its own.
    if (nearFire()) player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.fireHeal * dt);
    if (insideShelter()) player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.shelterHeal * dt);
    if (nowNight && !nearFire() && !insideShelter() && !player.torch) player.health -= 0.35 * dt;

    // Rain comes and goes; it shortens the fire's glow a touch, nothing more.
    const weather = state.weather;
    weather.rainIn -= dt;
    if (weather.rainIn <= 0) {
      weather.rain = !weather.rain;
      weather.rainIn = weather.rain ? 18 + random.range(0, 14) : 26 + random.range(0, 30);
    }
    if (weather.rain) {
      for (let i = 0; i < 3; i += 1) {
        weather.drops.push({
          x: player.x + random.range(-640, 640),
          y: player.y + random.range(-360, 360),
          speed: random.range(420, 620),
        });
      }
    }
    for (let i = weather.drops.length - 1; i >= 0; i -= 1) {
      const drop = weather.drops[i];
      drop.y += drop.speed * dt;
      drop.x -= drop.speed * 0.22 * dt;
      if (drop.y > player.y + 400) weather.drops.splice(i, 1);
    }

    // Berry bushes grow back.
    for (const resource of state.resources) {
      if (resource.hits <= 0 && resource.kind === 'bush' && resource.regrowIn > 0) {
        resource.regrowIn -= dt;
        if (resource.regrowIn <= 0) resource.hits = resource.maxHits;
      }
    }

    // Toasts and floating numbers fade.
    for (let i = state.toasts.length - 1; i >= 0; i -= 1) {
      state.toasts[i].left -= dt;
      if (state.toasts[i].left <= 0) state.toasts.splice(i, 1);
    }
    for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
      const floaterItem = state.floaters[i];
      floaterItem.left -= dt;
      floaterItem.y -= 26 * dt;
      if (floaterItem.left <= 0) state.floaters.splice(i, 1);
    }

    // Death has two honest causes.
    if (player.health <= 0) {
      player.health = 0;
      state.over = true;
      state.cause = player.hunger <= 0 ? 'starved in the Ashenwood' : 'torn down by wolves';
      return events | EVENT_OVER;
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    isNight,
    daylight,
    cycleFraction,
    actAt,
    tryCraft,
    eat,
    nearFire,
    insideShelter,
    nearestResource,
    nearestWolf,
    toast,
  };
}
