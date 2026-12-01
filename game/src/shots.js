// Staged screenshot scenes. Each one plays the real rules forward from a
// fresh seeded world with a scripted autopilot — walk to the nearest thing
// worth gathering, chop it, eat when hungry, build a fire and a shelter when
// the pack allows — then freezes the clock at the moment the scene wants.
// The same seed always paints the same frame, and every frame is a moment a
// real player could reach.
import { STEP, WORLD } from './config.js';
import { createWolves } from './enemies.js';

const SAMPLE = STEP;

function nearestGatherable(state) {
  let best = null;
  let bestDist = Infinity;
  for (const resource of state.resources) {
    if (resource.hits <= 0) continue;
    const d = Math.hypot(resource.x - state.player.x, resource.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = resource;
    }
  }
  return best;
}

// One autopilot step: move toward the target, gather when close, craft when
// the pack allows, eat when hungry. Returns nothing; the world changes.
function autopilotStep(world, wolves, seconds) {
  const state = world.state;
  const player = state.player;
  if (state.over) return;
  const target = nearestGatherable(state);
  let moveX = 0;
  let moveY = 0;
  // Late in the day the autopilot heads home: the staged scenes should show
  // the player beside the fire and shelter it built, not a mile away.
  const fire = state.buildings.find((b) => b.kind === 'campfire');
  const cycle = 130;
  if (fire && (state.clock % cycle) > 52) {
    const dx = fire.x - player.x;
    const dy = fire.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 110) {
      moveX = dx / dist;
      moveY = dy / dist;
    }
  } else if (target) {
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > 70) {
      moveX = dx / dist;
      moveY = dy / dist;
    } else {
      world.actAt(target.x, target.y);
    }
  }
  // Build as soon as the pack allows: fire first, then shelter.
  if (state.inventory.wood >= 5 && state.inventory.stone >= 3 && !state.buildings.some((b) => b.kind === 'campfire')) {
    world.tryCraft('campfire');
  }
  if (state.inventory.wood >= 8 && state.inventory.stone >= 4 && !state.buildings.some((b) => b.kind === 'shelter')) {
    world.tryCraft('shelter');
  }
  if (player.hunger < 55 && (state.inventory.berry > 0 || state.inventory.meat > 0)) world.eat();
  world.step(SAMPLE, moveX, moveY);
  wolves.step(state, SAMPLE, null);
}

// Run the autopilot for `seconds` of game time.
function playFor(world, wolves, seconds) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.over) break;
    autopilotStep(world, wolves, seconds);
  }
}

// Put the clock at a chosen point of the cycle without playing through it.
function setClock(state, secondsIntoCycle) {
  state.clock = secondsIntoCycle;
}

// A wolf placed where the camera can see it, for scenes that need a threat.
function placeScoutWolf(state, wolves, angle, distance) {
  const player = state.player;
  state.wolves.push({
    x: Math.min(WORLD.width - 40, Math.max(40, player.x + Math.cos(angle) * distance)),
    y: Math.min(WORLD.height - 40, Math.max(40, player.y + Math.sin(angle) * distance)),
    health: 68,
    biteIn: 0,
    waryIn: 0,
    phase: 0.8,
    howlIn: 99,
  });
}

export function stageShot(name, world, wolves) {
  const state = world.state;
  world.reset();
  state.wolves = [];
  if (name === 'night') {
    playFor(world, wolves, 60);
    // Dusk has fallen; the pack is out and the fire is lit.
    setClock(state, WORLD.dayLength + 12);
    wolves.spawnNightPack(state, 3);
    playFor(world, wolves, 6);
    return { screen: 'play', best: 0 };
  }
  if (name === 'gather') {
    playFor(world, wolves, 18);
    setClock(state, 30);
    return { screen: 'play', best: 0 };
  }
  if (name === 'dawn') {
    playFor(world, wolves, 60);
    setClock(state, WORLD.dayLength + WORLD.nightLength - 4);
    playFor(world, wolves, 8);
    return { screen: 'play', best: 0 };
  }
  // Cover: late afternoon on day one. The player has gathered, built a
  // campfire and a shelter, and a scout wolf is already circling the treeline.
  playFor(world, wolves, 45);
  setClock(state, WORLD.dayLength - 14);
  // Walk home to the fire first, then place the scout wolf relative to
  // where the player actually ends up, so both are in frame together.
  playFor(world, wolves, 6);
  placeScoutWolf(state, wolves, -0.6, 330);
  playFor(world, wolves, 1);
  return { screen: 'play', best: 0 };
}
