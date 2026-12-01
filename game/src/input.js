// Keyboard + mouse for desktop play. Movement keys are polled every frame;
// clicks and single-press keys become one-shot actions the loop consumes.
// The canvas also reports where the pointer is, in canvas pixels, so a click
// can be turned into a world position by the renderer-side camera math.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_CRAFT_FIRE = 8;
export const ACTION_CRAFT_SHELTER = 16;
export const ACTION_CRAFT_TORCH = 32;
export const ACTION_MUTE = 64;

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let click = null;
  const pointer = { x: 0, y: 0, inside: false };

  function press(code) {
    if (code === 'Space' || code === 'Enter') actions |= ACTION_CONFIRM;
    else if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    else if (code === 'KeyQ') actions |= ACTION_EAT;
    else if (code === 'Digit1') actions |= ACTION_CRAFT_FIRE;
    else if (code === 'Digit2') actions |= ACTION_CRAFT_SHELTER;
    else if (code === 'Digit3') actions |= ACTION_CRAFT_TORCH;
    else if (code === 'KeyM') actions |= ACTION_MUTE;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (MOVE_KEYS[event.code]) {
      held.add(event.code);
      event.preventDefault();
    } else if (event.code === 'Space') {
      event.preventDefault();
      press(event.code);
    } else {
      press(event.code);
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.inside = true;
  });
  canvas.addEventListener('pointerleave', () => {
    pointer.inside = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    pointer.x = x;
    pointer.y = y;
    pointer.inside = true;
    click = { x, y, button: event.button };
    if (event.button === 0) actions |= ACTION_CONFIRM;
  });

  return {
    pointer,
    // Normalised movement direction from the held keys, or [0, 0].
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const delta = MOVE_KEYS[code];
        if (delta) {
          x += delta[0];
          y += delta[1];
        }
      }
      if (x === 0 && y === 0) return [0, 0];
      const length = Math.hypot(x, y);
      return [x / length, y / length];
    },
    // The most recent click since the last call, or null.
    takeClick() {
      const value = click;
      click = null;
      return value;
    },
    // One-shot actions queued since the last call.
    takeActions() {
      const value = actions;
      actions = 0;
      return value;
    },
  };
}
