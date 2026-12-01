// Boot and the one loop. Input is read every frame, the world advances in
// fixed 1/60 s steps, wolves move on their own clock, and the renderer paints
// what is there. Screens: title, play, paused, game over.
//
// ?seed=N fixes the forest. ?shot=cover|gather|night|dawn (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP, WOLF, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRAFT, EVENT_DAY, EVENT_EAT, EVENT_GATHER, EVENT_HURT, EVENT_NIGHT, EVENT_OVER, EVENT_WOLF_BITE, EVENT_WOLF_DOWN } from './world.js';
import { createWolves } from './enemies.js';
import { ACTION_CONFIRM, ACTION_CRAFT_FIRE, ACTION_CRAFT_SHELTER, ACTION_CRAFT_TORCH, ACTION_EAT, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const BEST_KEY = 'ashenwood-best-day';
const NIGHT_PACK_CHECK_SECONDS = 1;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const wolves = createWolves(random);
const renderer = createRenderer(canvas);
const audio = createAudio();

// A handle for play-testing from the console; the game never reads it.
window.__ashenwood = { world, wolves, audio };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best day then lasts this visit only.
  }
}

// Values the renderer reads straight off the state each frame.
function syncDerived(state) {
  state.night = world.isNight();
  state.daylightValue = world.daylight();
  state.cycleFraction = world.cycleFraction();
}

function runShot(name) {
  const scene = stageShot(name, world, wolves);
  syncDerived(world.state);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.state.time, audio.isMuted());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let nightPackTimer = 0;
  let lastNight = false;
  let packWanted = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    wolves.spawnNightPack(world.state, 0);
    accumulator = 0;
    nightPackTimer = 0;
    lastNight = false;
    packWanted = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather by day, survive the night.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    announce(`Game over. You ${world.state.cause} on day ${world.state.day}.`);
  }

  function handleClick(click) {
    if (!click) return;
    // Craft buttons eat the click first.
    for (const button of renderer.craftButtons()) {
      if (click.x >= button.x && click.x <= button.x + button.width && click.y >= button.y && click.y <= button.y + button.height) {
        const result = world.tryCraft(button.kind);
        if (result & EVENT_CRAFT) audio.craft();
        return;
      }
    }
    const target = renderer.screenToWorld(click.x, click.y);
    const result = world.actAt(target.x, target.y);
    if (result & EVENT_GATHER) audio.chop();
    else if (result & EVENT_WOLF_DOWN) audio.wolfDown();
    else if (result & EVENT_HURT) audio.chop();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
        startGame();
        return;
      }
      if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
        return;
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_EAT) {
      if (world.eat() & EVENT_EAT) audio.eat();
    }
    if (actions & ACTION_CRAFT_FIRE) {
      if (world.tryCraft('campfire') & EVENT_CRAFT) audio.craft();
    }
    if (actions & ACTION_CRAFT_SHELTER) {
      if (world.tryCraft('shelter') & EVENT_CRAFT) audio.craft();
    }
    if (actions & ACTION_CRAFT_TORCH) {
      if (world.tryCraft('torch') & EVENT_CRAFT) audio.craft();
    }
    const click = input.takeClick();
    if (click) handleClick(click);
  }

  function step() {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      // The title screen shows the living forest: time drifts, nothing hunts.
      state.clock += STEP;
      state.time += STEP;
      return;
    }
    const [moveX, moveY] = input.direction();
    state.moving = moveX !== 0 || moveY !== 0;
    const events = world.step(STEP, moveX, moveY);
    const wolfEvents = wolves.step(state, STEP, () => audio.hurt());
    const night = world.isNight();
    if (night && !lastNight) {
      packWanted = Math.min(2 + state.day, 6);
      wolves.spawnNightPack(state, packWanted);
      audio.howl();
    }
    if (night) {
      nightPackTimer += STEP;
      if (nightPackTimer >= NIGHT_PACK_CHECK_SECONDS) {
        nightPackTimer = 0;
        wolves.keepPack(state, packWanted);
      }
    }
    lastNight = night;
    const all = events | wolfEvents;
    if (all & EVENT_GATHER) audio.pickup();
    if (all & EVENT_WOLF_BITE) audio.hurt();
    if (all & EVENT_WOLF_DOWN) audio.wolfDown();
    if (all & EVENT_NIGHT) announce('Night falls — wolves hunt.');
    if (all & EVENT_DAY) audio.daybreak();
    if (all & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    syncDerived(world.state);
    renderer.draw(world.state, screen, best, world.state.time, audio.isMuted());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ashenwood. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
