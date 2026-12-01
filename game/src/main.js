// Fernfall Vale — the shell around the simulation: the frame loop, the screens
// (title, play, paused, game over), the HUD, and the screenshot scenes.
import { BUILD, FIELD, SHOTS, SURVIVAL } from './config.js';
import { attachInput, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';
import { clockText, createWorld, isNight, stepWorld } from './world.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed') || 7);
const shotParam = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = SHOTS.width;
canvas.height = SHOTS.height;

const input = createInput();
const sound = createSound();
const renderer = createRenderer(canvas);

let state = createWorld(seedParam);
let screen = 'title';
let time = 0;
let lastTick = performance.now();
let muted = false;
let shake = 0;

const el = (id) => document.getElementById(id);
const hud = {
  health: el('health-fill'),
  healthText: el('health-text'),
  hunger: el('hunger-fill'),
  hungerText: el('hunger-text'),
  clock: el('clock'),
  threat: el('threat'),
  score: el('score'),
  inv: {},
  build: el('build-bar'),
  toast: el('toast'),
  title: el('title-screen'),
  over: el('over-screen'),
  overStats: el('over-stats'),
  pause: el('pause-screen'),
};
for (const kind of ['wood', 'stone', 'fiber', 'berry', 'mushroom', 'meat', 'cooked']) {
  hud.inv[kind] = el(`inv-${kind}`);
}

function applyShot() {
  if (!shotParam) return false;
  const staged = stageShot(shotParam, state);
  if (!staged) return false;
  state = staged.state;
  screen = staged.screen;
  return true;
}

function syncHud() {
  const p = state.player;
  hud.health.style.width = `${(p.hp / SURVIVAL.maxHealth) * 100}%`;
  hud.healthText.textContent = `${Math.ceil(p.hp)} / ${SURVIVAL.maxHealth}`;
  hud.hunger.style.width = `${(p.hunger / SURVIVAL.maxHunger) * 100}%`;
  hud.hungerText.textContent = `${Math.ceil(p.hunger)} / ${SURVIVAL.maxHunger}`;
  hud.health.style.background = p.hp < 30 ? '#c0392b' : '#5da244';
  hud.clock.textContent = `${clockText(state)}  ·  Score ${state.score}`;
  const wolvesNear = state.wolves.some((w) => Math.hypot(w.x - p.x, w.y - p.y) < 420);
  hud.threat.style.display = wolvesNear ? 'block' : 'none';
  hud.threat.textContent = isNight(state)
    ? `⚠ ${state.wolves.length} ${state.wolves.length === 1 ? 'wolf' : 'wolves'} hunting`
    : '⚠ wolves near';
  for (const [kind, node] of Object.entries(hud.inv)) {
    node.textContent = String(state.inv[kind]);
    node.parentElement.classList.toggle('empty', state.inv[kind] === 0);
  }
  // Build bar: what each blueprint costs, and whether it can be afforded.
  const afford = (kind) => {
    const cost = BUILD[kind];
    return Object.entries(cost).every(([k, v]) => k === 'label' || k === 'key' || state.inv[k] >= v);
  };
  for (const kind of ['campfire', 'shelter', 'spikes']) {
    const btn = document.getElementById(`build-${kind}`);
    const cost = BUILD[kind];
    const need = Object.entries(cost)
      .filter(([k]) => k !== 'label' && k !== 'key')
      .map(([k, v]) => `${v} ${k}`)
      .join(' + ');
    btn.querySelector('.cost').textContent = need;
    btn.classList.toggle('afford', afford(kind));
    btn.classList.toggle('selected', input.buildSelected === kind);
  }
  hud.score.textContent = `Score ${state.score}`;
  const msg = state.messages[state.messages.length - 1];
  hud.toast.textContent = msg ? msg.text : '';
  hud.toast.style.opacity = msg ? '1' : '0';
  // Fire crackle follows the nearest lit fire.
  let nearest = Infinity;
  for (const f of state.fires) {
    if (f.fuel <= 0) continue;
    nearest = Math.min(nearest, Math.hypot(f.x - p.x, f.y - p.y));
  }
  if (nearest < 400) {
    sound.startCrackle();
    sound.setCrackle(0.12 * (1 - nearest / 400));
  } else {
    sound.setCrackle(0);
  }
}

function handleEvents(events) {
  for (const e of events) {
    if (e === 'chop') sound.chop();
    else if (e === 'mine') sound.mine();
    else if (e === 'pickup') sound.pickup();
    else if (e === 'eat') sound.eat();
    else if (e === 'cook') sound.cook();
    else if (e === 'growl') sound.growl();
    else if (e === 'hurt') { sound.hurt(); shake = 8; }
    else if (e === 'yelp') sound.yelp();
    else if (e === 'chime') sound.chime();
    else if (e === 'build') sound.build();
    else if (e === 'gameover') {
      screen = 'over';
      hud.overStats.textContent = `You survived ${state.day - 1} ${state.day - 1 === 1 ? 'day' : 'days'} · gathered ${state.stats.gathered} · repelled ${state.stats.wolvesRepelled} wolves · score ${state.score}`;
      hud.over.style.display = 'flex';
    }
  }
}

function resetGame() {
  state = createWorld(seedParam);
  screen = 'play';
  hud.over.style.display = 'none';
  hud.title.style.display = 'none';
  input.buildSelected = null;
  sound.unlock();
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTick) / 1000);
  lastTick = now;
  time += dt;
  if (input.muteQueued) {
    input.muteQueued = false;
    muted = sound.toggleMute();
  }
  if (input.pauseQueued) {
    input.pauseQueued = false;
    if (screen === 'play') screen = 'paused';
    else if (screen === 'paused') screen = 'play';
  }
  if (input.restartQueued) {
    input.restartQueued = false;
    if (screen === 'over' || screen === 'paused' || screen === 'play') resetGame();
  }
  if (screen === 'title' && input.actionQueued) {
    input.actionQueued = false;
    resetGame();
  }
  if (screen === 'play') {
    // Mouse position in world pixels, for aiming and building.
    const rect = canvas.getBoundingClientRect();
    const scaleX = SHOTS.width / rect.width;
    const scaleY = SHOTS.height / rect.height;
    const wx = (input.mouseX * scaleX) + renderer.camera.x;
    const wy = (input.mouseY * scaleY) + renderer.camera.y;
    const savedX = input.mouseX;
    const savedY = input.mouseY;
    input.mouseX = wx;
    input.mouseY = wy;
    const events = stepWorld(state, input, dt);
    input.mouseX = savedX;
    input.mouseY = savedY;
    input.mouseWX = wx;
    input.mouseWY = wy;
    handleEvents(events);
    if (state.over) screen = 'over';
  }
  if (shake > 0) shake *= 0.88;
  syncHud();
  renderer.draw(state, screen === 'title' ? 'title' : screen === 'over' ? 'over' : screen === 'paused' ? 'paused' : 'play', input, time);
  requestAnimationFrame(frame);
}

attachInput(input, canvas, () => sound.unlock());
for (const kind of ['campfire', 'shelter', 'spikes']) {
  document.getElementById(`build-${kind}`).addEventListener('click', () => {
    input.buildSelected = input.buildSelected === kind ? null : kind;
    sound.unlock();
  });
}
document.getElementById('mute-btn').addEventListener('click', () => {
  muted = sound.toggleMute();
  document.getElementById('mute-btn').textContent = muted ? '🔇 Muted' : '🔊 Sound';
});
document.getElementById('restart-btn').addEventListener('click', resetGame);
document.getElementById('start-btn').addEventListener('click', resetGame);
document.getElementById('again-btn').addEventListener('click', resetGame);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && (screen === 'title' || screen === 'over')) resetGame();
});

// Screenshot mode: stage the scene, draw one frame, stop.
if (shotParam) {
  if (applyShot()) {
    hud.title.style.display = 'none';
    syncHud();
    renderer.draw(state, screen, input, time);
    document.title = `shot:${shotParam}`;
  }
} else {
  requestAnimationFrame(frame);
}
