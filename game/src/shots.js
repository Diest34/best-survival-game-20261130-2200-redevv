// The screenshot scenes behind ?shot=start|gather|dusk|night. Each one plays
// the real rules forward from a fresh world for a fixed number of steps, so
// the frame is what a short game really looks like and the same seed always
// gives the same frame.
//
// - start: the title screen over the morning vale, the forager by the stones.
// - gather: mid-morning, the forager chopping a pine, berries in the pocket.
// - dusk: golden hour, a lean-to and a campfire built, spikes set, wolf on the way.
// - night: deep night, the campfire's glow, two wolves closing in.
import { BUILD, FIELD } from './config.js';
import { createInput } from './input.js';
import { stageWorld, stepWorld } from './world.js';

const STEP = 1 / 60;

function idleInput() {
  return createInput();
}

function walkTo(state, tx, ty, seconds) {
  const input = idleInput();
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const dx = tx - state.player.x;
    const dy = ty - state.player.y;
    if (Math.hypot(dx, dy) < 12) break;
    input.up = dy < -8;
    input.down = dy > 8;
    input.left = dx < -8;
    input.right = dx > 8;
    stepWorld(state, input, STEP);
  }
  input.up = input.down = input.left = input.right = false;
  return input;
}

function chopNearestTree(state, seconds) {
  const input = idleInput();
  // Face the nearest standing tree and swing until it falls.
  let tree = null;
  let best = Infinity;
  for (const t of state.trees) {
    if (t.fallen) continue;
    const d = Math.hypot(t.x - state.player.x, t.y - state.player.y);
    if (d < best) { best = d; tree = t; }
  }
  if (!tree) return;
  walkTo(state, tree.x + 30, tree.y + 10, 6);
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    input.mouseX = tree.x;
    input.mouseY = tree.y;
    input.actionQueued = i % 24 === 0;
    stepWorld(state, input, STEP);
    if (tree.fallen) break;
  }
}

function buildAt(state, kind, x, y) {
  const input = idleInput();
  input.buildSelected = kind;
  input.mouseX = x;
  input.mouseY = y;
  input.actionQueued = true;
  stepWorld(state, input, STEP);
  input.buildSelected = null;
}

// Try each candidate spot until the build lands: a staged scene must show
// the build, not the "no room" toast of a spot a tree happened to occupy.
function buildAtAny(state, kind, spots) {
  for (const [dx, dy] of spots) {
    const before = kind === 'campfire' ? state.fires.length
      : kind === 'shelter' ? state.shelters.length : state.spikes.length;
    buildAt(state, kind, state.player.x + dx, state.player.y + dy);
    const after = kind === 'campfire' ? state.fires.length
      : kind === 'shelter' ? state.shelters.length : state.spikes.length;
    if (after > before) return true;
  }
  return false;
}

function give(state, inv) {
  Object.assign(state.inv, inv);
}

export function stageShot(name, state) {
  const seed = state.seed;
  if (name === 'gather') {
    const s = stageWorld(seed, 0.3, 1);
    s.player.x = FIELD.circleX - 120;
    s.player.y = FIELD.circleY + 160;
    give(s, { wood: 2, stone: 1, fiber: 1, berry: 4, mushroom: 1, meat: 0, cooked: 0 });
    chopNearestTree(s, 2.2);
    return { state: s, screen: 'play' };
  }
  if (name === 'dusk') {
    const s = stageWorld(seed, 0.6, 2);
    s.player.x = FIELD.circleX + 40;
    s.player.y = FIELD.circleY + 150;
    give(s, { wood: 20, stone: 8, fiber: 10, berry: 6, mushroom: 2, meat: 1, cooked: 1 });
    buildAt(s, 'campfire', s.player.x + 90, s.player.y + 30);
    buildAt(s, 'shelter', s.player.x - 110, s.player.y + 60);
    buildAt(s, 'spikes', s.player.x + 60, s.player.y - 90);
    buildAtAny(s, 'spikes', [[190, 130], [-200, -150], [220, -60], [-60, 200]]);
    // A wolf on the treeline, arriving with the dark.
    s.wolves.push({ x: s.player.x + 420, y: s.player.y - 160, hp: 3, biteCool: 0, fleeing: false, growled: true });
    const input = idleInput();
    for (let i = 0; i < 2 * 60; i++) stepWorld(s, input, STEP);
    return { state: s, screen: 'play' };
  }
  if (name === 'night') {
    const s = stageWorld(seed, 0.8, 3);
    s.player.x = FIELD.circleX + 30;
    s.player.y = FIELD.circleY + 140;
    give(s, { wood: 12, stone: 4, fiber: 6, berry: 3, mushroom: 1, meat: 2, cooked: 2 });
    s.player.hp = 74;
    s.player.hunger = 58;
    buildAt(s, 'campfire', s.player.x + 80, s.player.y + 20);
    buildAt(s, 'shelter', s.player.x - 120, s.player.y + 50);
    s.wolves.push({ x: s.player.x + 300, y: s.player.y - 120, hp: 3, biteCool: 0, fleeing: false, growled: true });
    s.wolves.push({ x: s.player.x - 260, y: s.player.y - 200, hp: 2, biteCool: 0, fleeing: false, growled: true });
    const input = idleInput();
    for (let i = 0; i < 3 * 60; i++) stepWorld(s, input, STEP);
    return { state: s, screen: 'play' };
  }
  // start (and anything unknown): title over a settled morning vale.
  const s = stageWorld(seed, 0.12, 1);
  s.player.x = FIELD.circleX;
  s.player.y = FIELD.circleY + 120;
  const input = idleInput();
  for (let i = 0; i < 1 * 60; i++) stepWorld(s, input, STEP);
  return { state: s, screen: 'title' };
}
