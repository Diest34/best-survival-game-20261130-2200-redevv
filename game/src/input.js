// Keyboard and mouse state for Fernfall Vale. The simulation reads only this
// object, so a headless test can drive the game by poking the same fields.
export function createInput() {
  return {
    // Held movement keys, as world axes.
    up: false,
    down: false,
    left: false,
    right: false,
    run: false,
    // Mouse position in world pixels (main.js converts from the canvas).
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    // Edge-triggered actions, consumed by the simulation once each.
    actionQueued: false,
    // Build blueprint selected with 1/2/3, or null.
    buildSelected: null,
    // One-shot keys, set by the key handler and cleared after the step.
    cookQueued: false,
    eatQueued: false,
    feedQueued: false,
    cancelQueued: false,
    pauseQueued: false,
    restartQueued: false,
    muteQueued: false,
  };
}

const KEYMAP = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'run',
  ShiftRight: 'run',
};

export function attachInput(input, canvas, onAction) {
  const down = (event) => {
    if (event.code === 'Space') {
      input.actionQueued = true;
      event.preventDefault();
      return;
    }
    const field = KEYMAP[event.code];
    if (field) {
      input[field] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Digit1') input.buildSelected = 'campfire';
    else if (event.code === 'Digit2') input.buildSelected = 'shelter';
    else if (event.code === 'Digit3') input.buildSelected = 'spikes';
    else if (event.code === 'KeyC') input.cookQueued = true;
    else if (event.code === 'KeyE') input.eatQueued = true;
    else if (event.code === 'KeyF') input.feedQueued = true;
    else if (event.code === 'KeyP') input.pauseQueued = true;
    else if (event.code === 'KeyR') input.restartQueued = true;
    else if (event.code === 'KeyM') input.muteQueued = true;
    else if (event.code === 'Escape') input.cancelQueued = true;
  };
  const up = (event) => {
    const field = KEYMAP[event.code];
    if (field) input[field] = false;
  };
  const move = (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
    if (onAction) onAction();
  };
  const press = (event) => {
    if (event.button === 0) {
      input.mouseDown = true;
      input.actionQueued = true;
    } else if (event.button === 2) {
      input.cancelQueued = true;
    }
  };
  const release = (event) => {
    if (event.button === 0) input.mouseDown = false;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('mousemove', move);
  canvas.addEventListener('mousedown', press);
  window.addEventListener('mouseup', release);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}
