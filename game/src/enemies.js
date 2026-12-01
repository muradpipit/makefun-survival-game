// Wolves: they sleep in the treeline by day and hunt by night. Each wolf
// picks a behaviour every step — stalk the player, circle a campfire it fears,
// snap at anything close, or slink home at dawn. They never spawn on top of
// the player, and a wounded wolf thinks twice before closing in again.
import { WOLF, WORLD } from './config.js';
import { EVENT_WOLF_BITE } from './world.js';

export function createWolves(random) {
  // Spawn one wolf at the forest edge nearest the given direction.
  function spawnNear(state, angle) {
    const player = state.player;
    const distance = 560;
    const x = Math.min(WORLD.width - 40, Math.max(40, player.x + Math.cos(angle) * distance));
    const y = Math.min(WORLD.height - 40, Math.max(40, player.y + Math.sin(angle) * distance));
    state.wolves.push({
      x,
      y,
      health: WOLF.maxHealth,
      biteIn: 0,
      // A wolf that was just hit hangs back for a while.
      waryIn: 0,
      phase: random.range(0, Math.PI * 2),
      howlIn: random.range(1, 4),
    });
  }

  function spawnNightPack(state, count) {
    for (let i = 0; i < count; i += 1) {
      spawnNear(state, (i / count) * Math.PI * 2 + random.range(-0.4, 0.4));
    }
  }

  // Keep the night's pack at full strength; called once per second by main.js.
  function keepPack(state, wanted) {
    const alive = state.wolves.filter((w) => w.health > 0).length;
    if (alive < wanted) spawnNear(state, random.range(0, Math.PI * 2));
  }

  function step(state, dt, onBite) {
    const player = state.player;
    let events = 0;
    const fire = state.buildings.find((b) => b.kind === 'campfire');
    for (const wolf of state.wolves) {
      if (wolf.health <= 0) continue;
      wolf.phase += dt * 2;
      if (wolf.biteIn > 0) wolf.biteIn -= dt;
      if (wolf.waryIn > 0) wolf.waryIn -= dt;
      if (wolf.howlIn > 0) wolf.howlIn -= dt;

      const dx = player.x - wolf.x;
      const dy = player.y - wolf.y;
      const dist = Math.hypot(dx, dy) || 1;
      const fireDist = fire ? Math.hypot(fire.x - wolf.x, fire.y - wolf.y) : Infinity;

      // Dawn sends every wolf home.
      if (!state.over && wolf.health > 0 && dist > 0) {
        const cycle = 130;
        const nightOver = (state.clock % cycle) >= 130 - 1.5;
        if (nightOver) {
          wolf.x -= (dx / dist) * WOLF.speed * dt * 1.4;
          wolf.y -= (dy / dist) * WOLF.speed * dt * 1.4;
          if (dist > 700) wolf.health = 0;
          continue;
        }
      }

      let speed = WOLF.speed;
      let moveX = 0;
      let moveY = 0;
      if (dist < WOLF.senseRange && wolf.waryIn <= 0) {
        // Hunt, but never charge through a campfire's glow.
        if (fire && fireDist < WOLF.fireKeepAway && dist > 120) {
          const fx = wolf.x - fire.x;
          const fy = wolf.y - fire.y;
          const fl = Math.hypot(fx, fy) || 1;
          const orbit = Math.sin(wolf.phase) * 0.7;
          moveX = (fx / fl) * 0.6 + (-fy / fl) * orbit;
          moveY = (fy / fl) * 0.6 + (fx / fl) * orbit;
          speed = WOLF.speed * 0.8;
        } else {
          moveX = dx / dist;
          moveY = dy / dist;
          speed = WOLF.nightSpeed;
          // A close wolf lunges in a straight line.
          if (dist < 90) speed *= 1.15;
        }
      } else if (wolf.waryIn > 0) {
        // Wounded: back away, then think again.
        moveX = -dx / dist;
        moveY = -dy / dist;
        speed = WOLF.speed * 0.9;
      } else {
        // Idle prowl around its own patch of trees.
        moveX = Math.cos(wolf.phase * 0.5);
        moveY = Math.sin(wolf.phase * 0.5);
        speed = WOLF.speed * 0.35;
      }
      wolf.x = Math.min(WORLD.width - 30, Math.max(30, wolf.x + moveX * speed * dt));
      wolf.y = Math.min(WORLD.height - 30, Math.max(30, wolf.y + moveY * speed * dt));

      // The bite: close, cooled down, and the player is actually there.
      if (dist < WOLF.radius + 18 && wolf.biteIn <= 0 && !state.over) {
        wolf.biteIn = WOLF.biteSeconds;
        player.health -= WOLF.biteDamage;
        player.hurtIn = 0.5;
        wolf.waryIn = 0.4;
        events |= EVENT_WOLF_BITE;
        if (typeof onBite === 'function') onBite(wolf);
      }
    }
    // The dead leave the field (their meat is already in the inventory).
    state.wolves = state.wolves.filter((w) => w.health > 0 && w.x > 10 && w.x < WORLD.width - 10);
    return events;
  }

  return { spawnNear, spawnNightPack, keepPack, step };
}
