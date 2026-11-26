// Keyboard and mouse: arrows/WASD fly, W/S and Shift/Ctrl work the throttle,
// the mouse steers by dragging, Space confirms, P pauses, M mutes.
export const ACTION_NONE = 0;
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = ACTION_NONE;
  let drag = null; // { x, y } of the drag start, in canvas pixels
  let steer = { pitch: 0, roll: 0 }; // held mouse-steer, -1..1
  let throttleKeys = 0;

  function keyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }
  function keyUp(event) { keys.delete(event.code); }
  function pointerDown(event) {
    drag = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture?.(event.pointerId);
  }
  function pointerMove(event) {
    if (!drag) return;
    const rect = canvas.getBoundingClientRect();
    const dx = (event.clientX - drag.x) / (rect.width / 2);
    const dy = (event.clientY - drag.y) / (rect.height / 2);
    steer = {
      roll: Math.max(-1, Math.min(1, dx * 1.4)),
      pitch: Math.max(-1, Math.min(1, -dy * 1.4)),
    };
  }
  function pointerUp() { drag = null; steer = { pitch: 0, roll: 0 }; }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  window.addEventListener('blur', () => { keys.clear(); drag = null; steer = { pitch: 0, roll: 0 }; });

  /** Stick position this frame: keyboard and mouse steer add together. */
  function stick() {
    let pitch = 0, roll = 0;
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    pitch = Math.max(-1, Math.min(1, pitch + steer.pitch));
    roll = Math.max(-1, Math.min(1, roll + steer.roll));
    // W/S (and Shift/Ctrl) work the throttle; arrows stay on pitch/roll.
    let throttle = 0;
    if (keys.has('KeyW')) throttle += 1;
    if (keys.has('KeyS')) throttle -= 1;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight')) throttle += 1;
    if (keys.has('ControlLeft') || keys.has('ControlRight')) throttle -= 1;
    throttleKeys = throttle;
    return { pitch, roll, throttle };
  }

  function takeActions() {
    const taken = actions;
    actions = ACTION_NONE;
    return taken;
  }

  return { stick, takeActions };
}
