// The renderer: everything the eye sees. The world is drawn in world space
// through a camera that follows the player; the HUD is drawn in screen space
// on top. Night is a dark veil with holes of warm light cut around every fire.
// All art is drawn with canvas shapes — no images, no network.
import { PLAYER, WORLD } from './config.js';
import { CRAFT_INFO, canCraft } from './craft.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CRAFT_ORDER = ['campfire', 'shelter', 'torch'];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const nightCanvas = document.createElement('canvas');
  const nightCtx = nightCanvas.getContext('2d');
  let view = { width: 1280, height: 720, scale: 1 };
  let camera = { x: 0, y: 0 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    view = { width, height, scale: dpr };
    nightCanvas.width = canvas.width;
    nightCanvas.height = canvas.height;
  }

  window.addEventListener('resize', resize);
  resize();

  function screenToWorld(px, py) {
    return {
      x: camera.x + px / view.scale - view.width / 2,
      y: camera.y + py / view.scale - view.height / 2,
    };
  }

  // Craft buttons live bottom-right; main.js asks for their rects to hit-test.
  function craftButtons() {
    const buttons = [];
    const width = 196;
    const height = 46;
    const gap = 10;
    const total = CRAFT_ORDER.length * height + (CRAFT_ORDER.length - 1) * gap;
    let y = view.height - total - 16;
    for (const kind of CRAFT_ORDER) {
      buttons.push({ kind, x: view.width - width - 16, y, width, height });
      y += height + gap;
    }
    return buttons;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawGround(state, time) {
    const day = state.daylightValue ?? 1;
    const ground = ctx.createLinearGradient(0, camera.y - view.height / 2, 0, camera.y + view.height / 2);
    if (day > 0.5) {
      ground.addColorStop(0, '#5d7a44');
      ground.addColorStop(1, '#4a6338');
    } else {
      ground.addColorStop(0, '#3d5230');
      ground.addColorStop(1, '#2f4025');
    }
    ctx.fillStyle = ground;
    ctx.fillRect(camera.x - view.width / 2, camera.y - view.height / 2, view.width, view.height);
    // Mossy patches.
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 40; i += 1) {
      const px = ((i * 397) % WORLD.width) - 200;
      const py = ((i * 251) % WORLD.height) - 200;
      if (Math.abs(px - camera.x) > view.width || Math.abs(py - camera.y) > view.height) continue;
      ctx.beginPath();
      ctx.ellipse(px, py, 60 + (i % 5) * 14, 34 + (i % 3) * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grass tufts and flowers.
    for (const blade of state.decor.grass) {
      if (Math.abs(blade.x - camera.x) > view.width / 2 + 40 || Math.abs(blade.y - camera.y) > view.height / 2 + 40) continue;
      ctx.strokeStyle = 'rgba(30,60,25,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(blade.x, blade.y);
      ctx.lineTo(blade.x - 3, blade.y - 9);
      ctx.moveTo(blade.x + 3, blade.y);
      ctx.lineTo(blade.x + 5, blade.y - 8);
      ctx.stroke();
    }
    for (const flower of state.decor.flowers) {
      if (Math.abs(flower.x - camera.x) > view.width / 2 + 40 || Math.abs(flower.y - camera.y) > view.height / 2 + 40) continue;
      ctx.fillStyle = flower.hue;
      ctx.beginPath();
      ctx.arc(flower.x, flower.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // The forest edge: a dark tree line hems the playable world in.
    ctx.strokeStyle = 'rgba(20,35,15,0.9)';
    ctx.lineWidth = 26;
    ctx.strokeRect(14, 14, WORLD.width - 28, WORLD.height - 28);
  }

  function drawTree(resource, time) {
    const sway = Math.sin(time * 1.1 + resource.sway) * 3 * resource.size;
    const x = resource.x;
    const y = resource.y;
    const s = resource.size;
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x - 4 * s, y - 8 * s, 8 * s, 16 * s);
    ctx.fillStyle = resource.hits <= 0 ? '#5a6b4a' : '#2e5d33';
    for (let i = 0; i < 3; i += 1) {
      const w = (34 - i * 9) * s;
      const top = y - (14 + i * 18) * s;
      ctx.beginPath();
      ctx.moveTo(x + sway * (i + 1) * 0.3 - w / 2, top + 22 * s);
      ctx.lineTo(x + sway * (i + 1) * 0.3, top);
      ctx.lineTo(x + sway * (i + 1) * 0.3 + w / 2, top + 22 * s);
      ctx.closePath();
      ctx.fill();
    }
    if (resource.hits <= 0) {
      ctx.fillStyle = '#7a5a38';
      ctx.fillRect(x - 5 * s, y - 10 * s, 10 * s, 10 * s);
      ctx.fillStyle = '#e8e0c8';
      ctx.font = '11px sans-serif';
      ctx.fillText('stump', x - 14, y + 22);
    } else if (resource.hits < resource.maxHits) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('×'.repeat(resource.maxHits - resource.hits), x - 8, y - 52 * s);
    }
  }

  function drawRock(resource) {
    const x = resource.x;
    const y = resource.y;
    const s = resource.size;
    ctx.fillStyle = '#8d9299';
    ctx.beginPath();
    ctx.moveTo(x - 20 * s, y + 6);
    ctx.lineTo(x - 12 * s, y - 16 * s);
    ctx.lineTo(x + 8 * s, y - 18 * s);
    ctx.lineTo(x + 20 * s, y + 2);
    ctx.lineTo(x + 10 * s, y + 10);
    ctx.lineTo(x - 12 * s, y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a9adb3';
    ctx.beginPath();
    ctx.moveTo(x - 12 * s, y - 16 * s);
    ctx.lineTo(x + 8 * s, y - 18 * s);
    ctx.lineTo(x + 2 * s, y - 4);
    ctx.closePath();
    ctx.fill();
    if (resource.hits < resource.maxHits) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('×'.repeat(resource.maxHits - resource.hits), x - 8, y - 26);
    }
  }

  function drawBush(resource) {
    const x = resource.x;
    const y = resource.y;
    const s = resource.size;
    ctx.fillStyle = '#3f7a3a';
    ctx.beginPath();
    ctx.arc(x - 12 * s, y, 13 * s, 0, Math.PI * 2);
    ctx.arc(x + 12 * s, y, 13 * s, 0, Math.PI * 2);
    ctx.arc(x, y - 8 * s, 15 * s, 0, Math.PI * 2);
    ctx.fill();
    if (resource.hits > 0) {
      ctx.fillStyle = '#e5484d';
      for (const [bx, by] of [[-10, -4], [8, -10], [0, 4], [14, 2]]) {
        ctx.beginPath();
        ctx.arc(x + bx * s, y + by * s, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#cfe8c0';
      ctx.font = '11px sans-serif';
      ctx.fillText('regrowing…', x - 26, y + 24);
    }
  }

  function drawLog(resource) {
    const x = resource.x;
    const y = resource.y;
    ctx.fillStyle = '#7a5230';
    roundRect(x - 26, y - 9, 52, 18, 8);
    ctx.fill();
    ctx.fillStyle = '#a97a4a';
    ctx.beginPath();
    ctx.arc(x + 26, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a5230';
    ctx.beginPath();
    ctx.arc(x + 26, y, 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawCampfire(building, time) {
    const x = building.x;
    const y = building.y;
    const flicker = Math.sin(time * 9) * 2 + Math.sin(time * 23) * 1.2;
    ctx.fillStyle = '#5b4632';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2d20';
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 8);
    ctx.lineTo(x + 14, y + 8);
    ctx.moveTo(x + 14, y - 8);
    ctx.lineTo(x - 14, y + 8);
    ctx.stroke();
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(x, y - 26 - flicker);
    ctx.quadraticCurveTo(x + 10, y - 8, x, y + 2);
    ctx.quadraticCurveTo(x - 10, y - 8, x, y - 26 - flicker);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.moveTo(x, y - 16 - flicker * 0.6);
    ctx.quadraticCurveTo(x + 6, y - 4, x, y + 2);
    ctx.quadraticCurveTo(x - 6, y - 4, x, y - 16 - flicker * 0.6);
    ctx.fill();
  }

  function drawShelter(building) {
    const x = building.x;
    const y = building.y;
    ctx.fillStyle = '#6b4a2f';
    ctx.beginPath();
    ctx.moveTo(x - 44, y + 18);
    ctx.lineTo(x, y - 34);
    ctx.lineTo(x + 44, y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a6b35';
    ctx.beginPath();
    ctx.moveTo(x - 40, y + 12);
    ctx.lineTo(x, y - 28);
    ctx.lineTo(x + 40, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b1d12';
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 16);
    ctx.lineTo(x, y - 8);
    ctx.lineTo(x + 14, y + 16);
    ctx.closePath();
    ctx.fill();
  }

  function drawWolf(wolf, time, night) {
    const x = wolf.x;
    const y = wolf.y;
    const bob = Math.sin(time * 8 + wolf.phase) * 2;
    const facing = wolf.x < 0 ? 1 : 1;
    void facing;
    ctx.fillStyle = '#5d6673';
    ctx.beginPath();
    ctx.ellipse(x, y + bob, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head, ears, snout, tail.
    ctx.beginPath();
    ctx.arc(x + 22, y - 6 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 16, y - 14 + bob);
    ctx.lineTo(x + 19, y - 24 + bob);
    ctx.lineTo(x + 24, y - 14 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 26, y - 14 + bob);
    ctx.lineTo(x + 29, y - 24 + bob);
    ctx.lineTo(x + 33, y - 13 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3d444e';
    ctx.beginPath();
    ctx.moveTo(x + 30, y - 4 + bob);
    ctx.lineTo(x + 40, y - 1 + bob);
    ctx.lineTo(x + 30, y + 2 + bob);
    ctx.closePath();
    ctx.fill();
    const tailSwing = Math.sin(time * 5 + wolf.phase) * 6;
    ctx.strokeStyle = '#5d6673';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - 22, y + bob);
    ctx.quadraticCurveTo(x - 34, y - 6 + tailSwing, x - 30, y - 14 + tailSwing);
    ctx.stroke();
    // Legs.
    ctx.strokeStyle = '#4a515c';
    ctx.lineWidth = 4;
    for (const lx of [-12, -2, 8, 16]) {
      ctx.beginPath();
      ctx.moveTo(x + lx, y + 8);
      ctx.lineTo(x + lx + Math.sin(time * 8 + lx) * 3, y + 18);
      ctx.stroke();
    }
    // Eyes glow at night; wounds show as a red mark.
    ctx.fillStyle = night ? '#ffd166' : '#1d2126';
    ctx.beginPath();
    ctx.arc(x + 25, y - 9 + bob, 2.4, 0, Math.PI * 2);
    ctx.fill();
    if (wolf.health < 40) {
      ctx.fillStyle = '#e5484d';
      ctx.beginPath();
      ctx.arc(x - 4, y - 4 + bob, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Health bar when hurt.
    if (wolf.health < 68) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - 18, y - 34 + bob, 36, 5);
      ctx.fillStyle = '#e5484d';
      ctx.fillRect(x - 18, y - 34 + bob, 36 * (wolf.health / 68), 5);
    }
  }

  function drawPlayer(state, time) {
    const player = state.player;
    const x = player.x;
    const y = player.y;
    const bob = Math.sin(time * 10) * (player.moving ? 2 : 0.6);
    const hurt = player.hurtIn > 0;
    ctx.save();
    if (hurt && Math.floor(time * 12) % 2 === 0) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 16, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = '#7a4a2b';
    ctx.beginPath();
    ctx.moveTo(x, y - 22 + bob);
    ctx.quadraticCurveTo(x - 15, y + 4, x - 12, y + 16);
    ctx.lineTo(x + 12, y + 16);
    ctx.quadraticCurveTo(x + 15, y + 4, x, y - 22 + bob);
    ctx.fill();
    // Hood + face.
    ctx.fillStyle = '#5d3620';
    ctx.beginPath();
    ctx.arc(x, y - 16 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(x + player.facing * 3, y - 14 + bob, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b1d12';
    ctx.beginPath();
    ctx.arc(x + player.facing * 3, y - 15 + bob, 6.5, Math.PI * 0.15, Math.PI * 0.85);
    ctx.fill();
    // Axe: raised while swinging or gathering.
    const swinging = player.swingIn > 0 || player.gatherIn > 0;
    const armAngle = swinging ? -0.9 - (1 - player.swingIn / PLAYER.swingSeconds) * 0.9 : 0.5;
    const handX = x + player.facing * 14;
    const handY = y - 4 + bob;
    const axeX = handX + Math.cos(armAngle) * player.facing * 18;
    const axeY = handY + Math.sin(armAngle) * 18;
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(axeX, axeY);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.arc(axeX, axeY, 7, 0, Math.PI * 2);
    ctx.fill();
    // Torch glow in hand.
    if (player.torch) {
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.arc(x - player.facing * 16, y - 10 + bob, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFloaters(state) {
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    for (const item of state.floaters) {
      ctx.globalAlpha = Math.min(1, item.left);
      ctx.fillStyle = item.color;
      ctx.fillText(item.text, item.x, item.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawRain(state) {
    if (!state.weather.rain) return;
    ctx.strokeStyle = 'rgba(180,200,230,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const drop of state.weather.drops) {
      if (Math.abs(drop.x - camera.x) > view.width / 2 + 40 || Math.abs(drop.y - camera.y) > view.height / 2 + 40) continue;
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x + 6, drop.y + 14);
    }
    ctx.stroke();
  }

  function drawNight(state, daylightValue) {
    const darkness = 1 - daylightValue;
    if (darkness <= 0.02) return;
    nightCtx.clearRect(0, 0, nightCanvas.width, nightCanvas.height);
    nightCtx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    nightCtx.fillStyle = `rgba(8,12,34,${0.72 * darkness})`;
    nightCtx.fillRect(0, 0, view.width, view.height);
    // Punch warm holes of light: campfires, the torch, the player, the moon.
    nightCtx.globalCompositeOperation = 'destination-out';
    function hole(wx, wy, radius, strength) {
      const sx = (wx - camera.x) * 1 + view.width / 2;
      const sy = (wy - camera.y) * 1 + view.height / 2;
      const gradient = nightCtx.createRadialGradient(sx, sy, 10, sx, sy, radius);
      gradient.addColorStop(0, `rgba(0,0,0,${strength})`);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      nightCtx.fillStyle = gradient;
      nightCtx.beginPath();
      nightCtx.arc(sx, sy, radius, 0, Math.PI * 2);
      nightCtx.fill();
    }
    for (const building of state.buildings) {
      if (building.kind === 'campfire') hole(building.x, building.y, 260, 0.95);
    }
    if (state.player.torch) hole(state.player.x, state.player.y, 150, 0.85);
    hole(state.player.x, state.player.y, 70, 0.5);
    nightCtx.globalCompositeOperation = 'source-over';
    nightCtx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(nightCanvas, 0, 0, view.width, view.height);
  }

  function drawDangerArrow(state) {
    // A red arrow at the screen edge points at the nearest wolf the camera
    // cannot see yet, so danger is readable before it arrives.
    let nearest = null;
    let nearestDist = Infinity;
    for (const wolf of state.wolves) {
      if (wolf.health <= 0) continue;
      const d = Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = wolf;
      }
    }
    if (!nearest) return;
    const sx = nearest.x - camera.x + view.width / 2;
    const sy = nearest.y - camera.y + view.height / 2;
    if (sx > 0 && sx < view.width && sy > 0 && sy < view.height) return;
    const cx = view.width / 2;
    const cy = view.height / 2;
    const angle = Math.atan2(sy - cy, sx - cx);
    const ax = cx + Math.cos(angle) * (Math.min(view.width, view.height) / 2 - 46);
    const ay = cy + Math.sin(angle) * (Math.min(view.width, view.height) / 2 - 46);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.fillStyle = '#e5484d';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#e5484d';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WOLF', ax, ay + 26);
    ctx.textAlign = 'left';
  }

  function bar(x, y, w, h, fraction, fill, label, text) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(x - 2, y - 2, w + 4, h + 4, 6);
    ctx.fill();
    ctx.fillStyle = '#2b2b2b';
    roundRect(x, y, w, h, 5);
    ctx.fill();
    ctx.fillStyle = fill;
    if (fraction > 0) {
      roundRect(x, y, Math.max(6, w * fraction), h, 5);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(label, x + 6, y + h / 2 + 4);
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w - 6, y + h / 2 + 4);
    ctx.textAlign = 'left';
  }

  function drawHud(state, screen, muted) {
    const player = state.player;
    ctx.save();
    // Top-left: health and hunger.
    bar(16, 16, 250, 22, player.health / PLAYER.maxHealth, player.health < 30 ? '#e5484d' : '#57b25e', 'HEALTH', `${Math.ceil(player.health)}`);
    bar(16, 44, 250, 22, player.hunger / PLAYER.maxHunger, player.hunger < 25 ? '#e8a13a' : '#d99a4e', 'HUNGER', `${Math.ceil(player.hunger)}`);
    // Top-center: day and the sun/moon dial.
    const cycle = state.cycleFraction ?? 0;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(view.width / 2 - 110, 14, 220, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${state.day}`, view.width / 2, 34);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(state.night ? 'Night — wolves hunt' : state.weather.rain ? 'Rain — fire burns low' : 'Daylight — gather while you can', view.width / 2, 54);
    ctx.textAlign = 'left';
    // Dial: a dot travels the arc from dawn (left) to dusk (right), moon after.
    // It hangs below the day box so it never collides with the subtitle.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(view.width / 2, 88, 20, Math.PI, 0);
    ctx.stroke();
    const arc = Math.min(1, cycle * 1.3);
    const dotX = view.width / 2 + Math.cos(Math.PI * (1 - arc)) * 20;
    const dotY = 88 - Math.sin(Math.PI * arc) * 20;
    ctx.fillStyle = state.night ? '#dfe6ff' : '#ffd166';
    ctx.beginPath();
    ctx.arc(dotX, Math.max(dotY, 70), 7, 0, Math.PI * 2);
    ctx.fill();
    // Top-right: score.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(view.width - 216, 14, 200, 68, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`Gathered: ${state.stats.gathered}`, view.width - 204, 34);
    ctx.fillText(`Wolves down: ${state.stats.wolvesDown}`, view.width - 204, 54);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#c9c9c9';
    ctx.fillText(muted ? 'M — sound off' : 'M — mute · P — pause', view.width - 204, 70);
    // Bottom-left: inventory slots.
    const slots = [
      ['wood', '🪵', '#a97a4a'],
      ['stone', '🪨', '#8d9299'],
      ['berry', '🫐', '#7a4a8a'],
      ['meat', '🍖', '#b25e57'],
    ];
    let sx = 16;
    for (const [key, icon, color] of slots) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(sx, view.height - 64, 64, 48, 8);
      ctx.fill();
      ctx.fillStyle = color;
      roundRect(sx + 4, view.height - 60, 56, 20, 5);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${icon} ${key}`, sx + 32, view.height - 45);
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(String(state.inventory[key] ?? 0), sx + 32, view.height - 26);
      ctx.textAlign = 'left';
      sx += 72;
    }
    ctx.fillStyle = '#fff';
    ctx.font = '12px sans-serif';
    ctx.fillText('Q — eat berries / meat', 16, view.height - 72);
    // Bottom-right: craft buttons.
    for (const button of craftButtons()) {
      const info = CRAFT_INFO[button.kind];
      const afford = canCraft(state.inventory, button.kind);
      const cost = Object.entries(info)
        .filter(([k, v]) => k !== 'label' && k !== 'key' && k !== 'description' && v > 0)
        .map(([k, v]) => `${v} ${k}`)
        .join(' + ');
      ctx.fillStyle = afford ? 'rgba(46,93,51,0.92)' : 'rgba(0,0,0,0.6)';
      roundRect(button.x, button.y, button.width, button.height, 8);
      ctx.fill();
      ctx.strokeStyle = afford ? '#b8f29a' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`[${info.key}] ${info.label}`, button.x + 10, button.y + 18);
      ctx.font = '11px sans-serif';
      ctx.fillStyle = afford ? '#d9f7c9' : '#c9c9c9';
      ctx.fillText(afford ? `${cost} — ready` : `${cost} — need more`, button.x + 10, button.y + 34);
    }
    // Toasts.
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    state.toasts.forEach((toast, i) => {
      ctx.globalAlpha = Math.min(1, toast.left);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      const w = ctx.measureText(toast.text).width + 24;
      roundRect(view.width / 2 - w / 2, 112 + i * 28, w, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(toast.text, view.width / 2, 112 + i * 28 + 17);
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    // Controls hint during play.
    if (screen === SCREEN_PLAY) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '12px sans-serif';
      ctx.fillText('WASD / arrows — move · Click — chop, mine, pick, attack · 1/2/3 — craft', 16, view.height - 84);
    }
    ctx.restore();
  }

  function drawOverlay(screen, state, best) {
    if (screen === SCREEN_PLAY) return;
    ctx.fillStyle = 'rgba(8,12,20,0.72)';
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.textAlign = 'center';
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 64px Georgia, serif';
      ctx.fillText('ASHENWOOD', view.width / 2, view.height / 2 - 110);
      ctx.fillStyle = '#f2e8d5';
      ctx.font = '20px Georgia, serif';
      ctx.fillText('A survival game of daylight, firelight, and wolves', view.width / 2, view.height / 2 - 72);
      ctx.fillStyle = '#fff';
      ctx.font = '16px sans-serif';
      ctx.fillText('Gather wood, stone and berries by day. Build a campfire and a shelter.', view.width / 2, view.height / 2 - 28);
      ctx.fillText('When night falls the wolves come — and hunger never waits.', view.width / 2, view.height / 2 - 4);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('Click or press Space to begin', view.width / 2, view.height / 2 + 44);
      ctx.fillStyle = '#c9c9c9';
      ctx.font = '14px sans-serif';
      ctx.fillText('WASD / arrows move · Click gathers and fights · Q eats · 1/2/3 crafts · P pauses', view.width / 2, view.height / 2 + 76);
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px Georgia, serif';
      ctx.fillText('Paused', view.width / 2, view.height / 2 - 10);
      ctx.font = '16px sans-serif';
      ctx.fillText('Press P or click to keep surviving.', view.width / 2, view.height / 2 + 26);
    } else if (screen === SCREEN_OVER) {
      ctx.fillStyle = '#e5484d';
      ctx.font = 'bold 52px Georgia, serif';
      ctx.fillText('The wood keeps you', view.width / 2, view.height / 2 - 60);
      ctx.fillStyle = '#fff';
      ctx.font = '18px sans-serif';
      ctx.fillText(`You ${state.cause || 'fell in the Ashenwood'} on day ${state.day}.`, view.width / 2, view.height / 2 - 18);
      ctx.fillText(`Gathered ${state.stats.gathered} · built ${state.stats.built} · wolves down ${state.stats.wolvesDown}`, view.width / 2, view.height / 2 + 12);
      if (best > 0) {
        ctx.fillStyle = '#ffd166';
        ctx.fillText(`Best: survived to day ${best}`, view.width / 2, view.height / 2 + 42);
      }
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('Click or press Space to try again', view.width / 2, view.height / 2 + 84);
    }
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best, time, muted) {
    const player = state.player;
    player.moving = state.moving || false;
    camera.x = Math.min(WORLD.width - view.width / 2, Math.max(view.width / 2, player.x));
    camera.y = Math.min(WORLD.height - view.height / 2, Math.max(view.height / 2, player.y));
    // Clamp the camera for small windows so the world edge never shows void.
    camera.x = Math.max(Math.min(camera.x, WORLD.width - view.width / 2), view.width / 2);
    camera.y = Math.max(Math.min(camera.y, WORLD.height - view.height / 2), view.height / 2);
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.save();
    ctx.translate(view.width / 2 - camera.x, view.height / 2 - camera.y);
    drawGround(state, time);
    const night = state.night;
    // Everything standing in the world, painted back to front by height.
    const drawables = [];
    for (const resource of state.resources) {
      if (resource.hits <= 0 && resource.kind !== 'bush') continue;
      if (Math.abs(resource.x - camera.x) > view.width / 2 + 80 || Math.abs(resource.y - camera.y) > view.height / 2 + 80) continue;
      drawables.push({ y: resource.y, draw: () => {
        if (resource.kind === 'tree') drawTree(resource, time);
        else if (resource.kind === 'rock') drawRock(resource);
        else if (resource.kind === 'bush') drawBush(resource);
        else drawLog(resource);
      } });
    }
    for (const building of state.buildings) {
      drawables.push({ y: building.y, draw: () => {
        if (building.kind === 'campfire') drawCampfire(building, time);
        else drawShelter(building);
      } });
    }
    for (const wolf of state.wolves) {
      if (wolf.health <= 0) continue;
      drawables.push({ y: wolf.y, draw: () => drawWolf(wolf, time, night) });
    }
    drawables.push({ y: player.y, draw: () => drawPlayer(state, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) item.draw();
    drawFloaters(state);
    drawRain(state);
    ctx.restore();
    drawNight(state, state.daylightValue ?? 1);
    drawDangerArrow(state);
    drawHud(state, screen, muted);
    drawOverlay(screen, state, best);
  }

  return { draw, resize, screenToWorld, craftButtons, view: () => view };
}
