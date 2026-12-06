// Keyboard and mouse for Farreach Survey.
//
// Held keys steer the ship every frame; one-shot actions (scan, dock, pause, restart, mute,
// confirm) are queued as bits and taken once by the main loop. Clicking the chart sets a nav
// marker; the wheel zooms the chart. Buttons in the HUD call the same action queue, so mouse
// and keyboard never disagree about what happened.

/** One-shot action bits. */
export const ACTION_SCAN = 1;
export const ACTION_DOCK = 2;
export const ACTION_PAUSE = 4;
export const ACTION_CONFIRM = 8;
export const ACTION_RESTART = 16;
export const ACTION_MUTE = 32;

const KEY_ACTIONS = {
  KeyE: ACTION_SCAN,
  KeyF: ACTION_DOCK,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Space: ACTION_CONFIRM,
  Enter: ACTION_CONFIRM,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
};

/** Create the input reader bound to the game canvas. */
export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let navMarker = null;
  let zoomDelta = 0;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action) queued |= action;
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    navMarker = { x: event.clientX - rect.left, y: event.clientY - rect.top, fresh: true };
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoomDelta += event.deltaY < 0 ? 1 : -1;
  }, { passive: false });

  return {
    /** The steering controls for this frame: thrust, turn in [-1, 1], retro, boost. */
    controls() {
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      return {
        thrust: held.has('KeyW') || held.has('ArrowUp'),
        turn: (right ? 1 : 0) - (left ? 1 : 0),
        retro: held.has('KeyS') || held.has('ArrowDown'),
        boost: held.has('ShiftLeft') || held.has('ShiftRight'),
      };
    },
    /** Take the queued one-shot actions, clearing the queue. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    /** Queue an action from a HUD button. */
    queue(action) {
      queued |= action;
    },
    /** Take the latest chart click in screen pixels, or null. */
    takeNavMarker() {
      const marker = navMarker;
      navMarker = null;
      return marker;
    },
    /** Take the accumulated wheel zoom steps, clearing them. */
    takeZoom() {
      const steps = zoomDelta;
      zoomDelta = 0;
      return steps;
    },
  };
}
