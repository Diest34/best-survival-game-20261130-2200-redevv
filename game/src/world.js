// Fernfall Vale — the simulation. Pure logic: no DOM, no canvas, no sound
// calls here, only events the shell (main.js) turns into sound and toasts.
// A headless test can import this file and play whole days by stepping it.
import { BUILD, FIELD, GATHER, PLAYER, SCORE, SURVIVAL, TIME, WOLF } from './config.js';
import { clamp, distance, mulberry32, pick, range } from './random.js';

export function lightLevel(state) {
  // 1 at noon, 0 in the deep night, smooth at the edges.
  const t = state.time;
  if (t < 0.5) return 1;
  if (t < TIME.nightStart) return 1 - (t - 0.5) / (TIME.nightStart - 0.5) * 0.55;
  if (t < 0.92) return 0.45 - (t - TIME.nightStart) / (0.92 - TIME.nightStart) * 0.45;
  return 0;
}

export function isNight(state) {
  return state.time >= TIME.nightStart;
}

export function clockText(state) {
  const hours = (TIME.dawnHour + state.time * 24) % 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  const pad = (n) => String(n).padStart(2, '0');
  return `Day ${state.day} · ${pad(h)}:${pad(m)}`;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const state = {
    seed,
    time: 0.12, // Morning of day one, just after dawn.
    day: 1,
    elapsed: 0,
    over: false,
    won: false,
    player: {
      x: FIELD.circleX,
      y: FIELD.circleY + 90,
      hp: SURVIVAL.maxHealth,
      hunger: SURVIVAL.maxHunger,
      aimX: FIELD.circleX,
      aimY: FIELD.circleY,
      swing: 0,
      swingId: 0,
      swingHit: new Set(),
      gatherCool: 0,
      moving: false,
    },
    inv: { wood: 0, stone: 0, fiber: 0, berry: 2, mushroom: 0, meat: 0, cooked: 0 },
    trees: [],
    rocks: [],
    bushes: [],
    mushrooms: [],
    ferns: [],
    fires: [],
    shelters: [],
    spikes: [],
    wolves: [],
    particles: [],
    messages: [],
    stats: { gathered: 0, wolvesRepelled: 0, built: 0, cooked: 0, eaten: 0 },
    score: 0,
    spawnTimer: 6,
    nightWarned: false,
    _rng: rng,
  };
  scatter(state, rng);
  return state;
}

function farFromFeatures(x, y) {
  if (distance(x, y, FIELD.circleX, FIELD.circleY) < 150) return false;
  const px = (x - FIELD.pondX) / FIELD.pondRX;
  const py = (y - FIELD.pondY) / FIELD.pondRY;
  if (px * px + py * py < 1.4) return false;
  return true;
}

function scatterPoint(state, rng, margin) {
  for (let tries = 0; tries < 40; tries++) {
    const x = range(rng, margin, FIELD.width - margin);
    const y = range(rng, margin, FIELD.height - margin);
    if (farFromFeatures(x, y)) return { x, y };
  }
  return { x: range(rng, margin, FIELD.width - margin), y: range(rng, margin, FIELD.height - margin) };
}

function scatter(state, rng) {
  for (let i = 0; i < 74; i++) {
    const p = scatterPoint(state, rng, 60);
    state.trees.push({ ...p, kind: pick(rng, ['pine', 'pine', 'oak']), hp: GATHER.treeHits, maxHp: GATHER.treeHits, fallen: false, sway: rng() * Math.PI * 2 });
  }
  for (let i = 0; i < 30; i++) {
    const p = scatterPoint(state, rng, 60);
    state.rocks.push({ ...p, hp: GATHER.rockHits, maxHp: GATHER.rockHits });
  }
  for (let i = 0; i < 18; i++) {
    const p = scatterPoint(state, rng, 60);
    state.bushes.push({ ...p, berries: GATHER.bushBerries, maxBerries: GATHER.bushBerries });
  }
  for (let i = 0; i < 26; i++) {
    const p = scatterPoint(state, rng, 50);
    state.mushrooms.push({ ...p, taken: false });
  }
  for (let i = 0; i < 42; i++) {
    const p = scatterPoint(state, rng, 50);
    state.ferns.push({ ...p, taken: false });
  }
}

function say(state, text) {
  state.messages.push({ text, ttl: 4 });
  if (state.messages.length > 4) state.messages.shift();
}

function burst(state, x, y, color, n) {
  for (let i = 0; i < (n || 8); i++) {
    const a = state._rng() * Math.PI * 2;
    const sp = 40 + state._rng() * 90;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0.6, color });
  }
}

function nearFire(state, radius) {
  for (const f of state.fires) {
    if (f.fuel > 0 && distance(state.player.x, state.player.y, f.x, f.y) < radius) return f;
  }
  return null;
}

function nearShelter(state) {
  for (const s of state.shelters) {
    if (distance(state.player.x, state.player.y, s.x, s.y) < BUILD.shelterRadius) return s;
  }
  return null;
}

function nearestNode(state) {
  const p = state.player;
  let best = null;
  let bestD = PLAYER.reach;
  const consider = (list, kind) => {
    for (const n of list) {
      if (n.fallen || n.taken) continue;
      if (kind === 'bush' && n.berries <= 0) continue;
      const d = distance(p.x, p.y, n.x, n.y);
      if (d < bestD) { bestD = d; best = { kind, node: n, d }; }
    }
  };
  consider(state.trees, 'tree');
  consider(state.rocks, 'rock');
  consider(state.bushes, 'bush');
  consider(state.mushrooms, 'mushroom');
  consider(state.ferns, 'fern');
  return best;
}

function gather(state, events) {
  const target = nearestNode(state);
  if (!target) return;
  const p = state.player;
  const { kind, node } = target;
  if (kind === 'tree') {
    node.hp -= 1;
    events.push('chop');
    burst(state, node.x, node.y - 20, '#8a6b3f', 7);
    if (node.hp <= 0) {
      node.fallen = true;
      state.inv.wood += GATHER.treeWood;
      state.stats.gathered += GATHER.treeWood;
      state.score += SCORE.perGather * GATHER.treeWood;
      events.push('pickup');
      say(state, `+${GATHER.treeWood} wood — the pine comes down`);
      burst(state, node.x, node.y - 10, '#5d8a4a', 12);
    }
  } else if (kind === 'rock') {
    node.hp -= 1;
    events.push('mine');
    burst(state, node.x, node.y - 8, '#9aa0a8', 7);
    if (node.hp <= 0) {
      state.rocks.splice(state.rocks.indexOf(node), 1);
      state.inv.stone += GATHER.rockStone;
      state.stats.gathered += GATHER.rockStone;
      state.score += SCORE.perGather * GATHER.rockStone;
      events.push('pickup');
      say(state, `+${GATHER.rockStone} stone`);
      burst(state, node.x, node.y, '#c8ccd2', 10);
    }
  } else if (kind === 'bush') {
    node.berries -= 1;
    state.inv.berry += 1;
    state.stats.gathered += 1;
    state.score += SCORE.perGather;
    events.push('pickup');
    burst(state, node.x, node.y - 6, '#c94f6d', 6);
    if (node.berries <= 0) say(state, 'Bush picked clean — it will fruit again by dawn');
  } else if (kind === 'mushroom') {
    node.taken = true;
    state.inv.mushroom += 1;
    state.stats.gathered += 1;
    state.score += SCORE.perGather;
    events.push('pickup');
    burst(state, node.x, node.y - 4, '#d8c9a3', 5);
  } else if (kind === 'fern') {
    node.taken = true;
    state.inv.fiber += GATHER.fernFiber;
    state.stats.gathered += GATHER.fernFiber;
    state.score += SCORE.perGather * GATHER.fernFiber;
    events.push('pickup');
    burst(state, node.x, node.y - 6, '#7fae62', 6);
  }
}

function swingAtWolves(state, events) {
  const p = state.player;
  const rangePx = PLAYER.swingRange;
  let hitAny = false;
  for (const w of state.wolves) {
    if (state.player.swingHit.has(w)) continue;
    const d = distance(p.x, p.y, w.x, w.y);
    if (d > rangePx + WOLF.radius) continue;
    // The hatchet only lands where the forager is facing.
    const aimDx = p.aimX - p.x;
    const aimDy = p.aimY - p.y;
    const aimLen = Math.hypot(aimDx, aimDy) || 1;
    const dot = ((w.x - p.x) * aimDx + (w.y - p.y) * aimDy) / (d * aimLen || 1);
    if (d > 24 && dot < 0.1) continue;
    w.hp -= PLAYER.swingDamage;
    state.player.swingHit.add(w);
    hitAny = true;
    const kb = 130;
    const nx = (w.x - p.x) / (d || 1);
    const ny = (w.y - p.y) / (d || 1);
    w.x += nx * kb * 0.12;
    w.y += ny * kb * 0.12;
    burst(state, w.x, w.y - 8, '#b8b0a4', 8);
    if (w.hp <= 0) {
      w.dead = true;
      state.inv.meat += 1;
      state.stats.wolvesRepelled += 1;
      state.score += SCORE.perWolf;
      events.push('yelp');
      say(state, 'Wolf driven off — +1 meat');
    }
  }
  if (hitAny) events.push('chop');
  state.wolves = state.wolves.filter((w) => !w.dead);
}

function canAfford(state, kind) {
  const cost = BUILD[kind];
  for (const [res, n] of Object.entries(cost)) {
    if (res === 'label' || res === 'key') continue;
    if ((state.inv[res] || 0) < n) return false;
  }
  return true;
}

function payCost(state, kind) {
  const cost = BUILD[kind];
  for (const [res, n] of Object.entries(cost)) {
    if (res === 'label' || res === 'key') continue;
    state.inv[res] -= n;
  }
}

function spotClear(state, x, y) {
  for (const t of state.trees) {
    if (!t.fallen && distance(x, y, t.x, t.y) < BUILD.clearRadius + 14) return false;
  }
  for (const r of state.rocks) {
    if (distance(x, y, r.x, r.y) < BUILD.clearRadius + 10) return false;
  }
  for (const f of state.fires) {
    if (distance(x, y, f.x, f.y) < BUILD.clearRadius * 2) return false;
  }
  for (const s of state.shelters) {
    if (distance(x, y, s.x, s.y) < BUILD.clearRadius * 2) return false;
  }
  for (const s of state.spikes) {
    if (distance(x, y, s.x, s.y) < BUILD.clearRadius) return false;
  }
  const px = (x - FIELD.pondX) / FIELD.pondRX;
  const py = (y - FIELD.pondY) / FIELD.pondRY;
  if (px * px + py * py < 1.1) return false;
  if (distance(x, y, FIELD.circleX, FIELD.circleY) < 90) return false;
  return x > 40 && y > 40 && x < FIELD.width - 40 && y < FIELD.height - 40;
}

function tryBuild(state, kind, x, y, events) {
  const p = state.player;
  if (distance(p.x, p.y, x, y) > 320) {
    say(state, 'Too far to build there — walk closer');
    return false;
  }
  if (!canAfford(state, kind)) {
    const cost = BUILD[kind];
    const need = Object.entries(cost)
      .filter(([k]) => k !== 'label' && k !== 'key')
      .map(([k, v]) => `${v} ${k}`)
      .join(' + ');
    say(state, `Need ${need} for a ${cost.label.toLowerCase()}`);
    return false;
  }
  if (!spotClear(state, x, y)) {
    say(state, 'No room here — find clear ground');
    return false;
  }
  payCost(state, kind);
  if (kind === 'campfire') state.fires.push({ x, y, fuel: BUILD.fireFuelSeconds });
  else if (kind === 'shelter') state.shelters.push({ x, y });
  else if (kind === 'spikes') state.spikes.push({ x, y, hp: BUILD.spikeHits });
  state.stats.built += 1;
  state.score += SCORE.perBuild;
  events.push('build');
  say(state, `${BUILD[kind].label} raised`);
  burst(state, x, y - 10, '#e8b64c', 10);
  return true;
}

function dawn(state, events) {
  state.day += 1;
  state.score += SCORE.perDay;
  state.stats.daysSurvived = state.day - 1;
  events.push('chime');
  say(state, `Dawn of day ${state.day} — you survived the night`);
  for (const t of state.trees) {
    if (t.fallen) { t.fallen = false; t.hp = t.maxHp; }
  }
  for (const b of state.bushes) b.berries = b.maxBerries;
  for (const m of state.mushrooms) m.taken = false;
  for (const f of state.ferns) f.taken = false;
  // The wolves melt back into the treeline.
  for (const w of state.wolves) w.fleeing = true;
  state.nightWarned = false;
}

function spawnWolves(state, dt, events) {
  if (!isNight(state) || state.over) return;
  const want = Math.min(WOLF.basePack + (state.day - 1), WOLF.maxPack);
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0 && state.wolves.filter((w) => !w.fleeing).length < want) {
    state.spawnTimer = 14;
    const p = state.player;
    const angle = state._rng() * Math.PI * 2;
    const dist = 620 + state._rng() * 160;
    const x = clamp(p.x + Math.cos(angle) * dist, 60, FIELD.width - 60);
    const y = clamp(p.y + Math.sin(angle) * dist, 60, FIELD.height - 60);
    state.wolves.push({ x, y, hp: WOLF.hp, biteCool: 0, fleeing: false, growled: false });
    events.push('growl');
    say(state, 'Something moves in the dark…');
  }
}

function stepWolves(state, dt, events) {
  const p = state.player;
  for (const w of state.wolves) {
    w.biteCool -= dt;
    if (w.fleeing || !isNight(state)) {
      // Run for the treeline at dawn.
      const cx = FIELD.width / 2;
      const cy = FIELD.height / 2;
      const d = distance(w.x, w.y, cx, cy) || 1;
      const away = distance(w.x, w.y, p.x, p.y) < 200 ? 1 : -1;
      const tx = away > 0 ? w.x + (w.x - p.x) : cx;
      const ty = away > 0 ? w.y + (w.y - p.y) : cy;
      const td = distance(w.x, w.y, tx, ty) || 1;
      w.x += ((tx - w.x) / td) * WOLF.fleeSpeed * dt;
      w.y += ((ty - w.y) / td) * WOLF.fleeSpeed * dt;
      void d;
      continue;
    }
    const d = distance(w.x, w.y, p.x, p.y);
    // Wolves will not step inside a campfire's light.
    let blocked = false;
    for (const f of state.fires) {
      if (f.fuel > 0 && distance(w.x, w.y, f.x, f.y) < WOLF.fireKeepOut) {
        blocked = true;
        break;
      }
    }
    let mx = 0;
    let my = 0;
    if (blocked) {
      // Circle the fire, waiting.
      const f = state.fires[0];
      const ang = Math.atan2(w.y - f.y, w.x - f.x) + dt * 0.5;
      const nx = f.x + Math.cos(ang) * (WOLF.fireKeepOut + 10);
      const ny = f.y + Math.sin(ang) * (WOLF.fireKeepOut + 10);
      mx = nx - w.x;
      my = ny - w.y;
    } else {
      mx = p.x - w.x;
      my = p.y - w.y;
    }
    const len = Math.hypot(mx, my) || 1;
    const step = WOLF.speed * dt;
    w.x += (mx / len) * step;
    w.y += (my / len) * step;
    if (!w.growled && d < 320) {
      w.growled = true;
      events.push('growl');
    }
    // Spike traps bite back.
    for (const s of state.spikes) {
      if (distance(w.x, w.y, s.x, s.y) < 26) {
        w.hp -= BUILD.spikeDamage;
        s.hp -= 1;
        const nx = (w.x - s.x) / (distance(w.x, w.y, s.x, s.y) || 1);
        const ny = (w.y - s.y) / (distance(w.x, w.y, s.x, s.y) || 1);
        w.x += nx * 40;
        w.y += ny * 40;
        burst(state, w.x, w.y - 6, '#b8b0a4', 6);
        if (w.hp <= 0) {
          w.dead = true;
          state.stats.wolvesRepelled += 1;
          state.score += SCORE.perWolf;
          events.push('yelp');
          say(state, 'A wolf falls to your spikes');
        }
      }
    }
    state.spikes = state.spikes.filter((s) => s.hp > 0);
    // The bite.
    if (d < WOLF.biteRange + WOLF.radius && w.biteCool <= 0 && !w.dead) {
      w.biteCool = WOLF.biteCooldown;
      p.hp -= WOLF.biteDamage;
      events.push('hurt');
      say(state, `A wolf bites you — ${WOLF.biteDamage} health`);
      burst(state, p.x, p.y - 8, '#c0392b', 10);
      const nx = (p.x - w.x) / (d || 1);
      const ny = (p.y - w.y) / (d || 1);
      p.x = clamp(p.x + nx * 26, 20, FIELD.width - 20);
      p.y = clamp(p.y + ny * 26, 20, FIELD.height - 20);
    }
  }
  state.wolves = state.wolves.filter((w) => !w.dead && distance(w.x, w.y, p.x, p.y) < 1400);
}

// One simulation step. Returns the events of this step.
export function stepWorld(state, input, dt) {
  const events = [];
  if (state.over) return events;
  const p = state.player;

  // --- the clock ---
  const before = state.time;
  state.time += dt / TIME.daySeconds;
  state.elapsed += dt;
  if (state.time >= 1) {
    state.time -= 1;
    dawn(state, events);
  }
  if (!state.nightWarned && isNight(state)) {
    state.nightWarned = true;
    events.push('growl');
    say(state, 'Night falls — wolves hunt in Fernfall Vale');
  }
  void before;

  // --- movement ---
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(mx, my);
  p.moving = len > 0;
  if (len > 0) {
    const speed = PLAYER.speed * (input.run ? PLAYER.runMultiplier : 1);
    p.x = clamp(p.x + (mx / len) * speed * dt, 20, FIELD.width - 20);
    p.y = clamp(p.y + (my / len) * speed * dt, 20, FIELD.height - 20);
  }
  // The pond is waded, not walked through quickly — it slows the forager.
  const px = (p.x - FIELD.pondX) / FIELD.pondRX;
  const py = (p.y - FIELD.pondY) / FIELD.pondRY;
  if (px * px + py * py < 1) {
    p.x = clamp(p.x - mx * 0.4, 20, FIELD.width - 20);
    p.y = clamp(p.y - my * 0.4, 20, FIELD.height - 20);
  }
  // Trees and rocks are solid.
  for (const t of state.trees) {
    if (t.fallen) continue;
    const d = distance(p.x, p.y, t.x, t.y);
    if (d < 26 && d > 0.01) {
      p.x = t.x + ((p.x - t.x) / d) * 26;
      p.y = t.y + ((p.y - t.y) / d) * 26;
    }
  }
  for (const r of state.rocks) {
    const d = distance(p.x, p.y, r.x, r.y);
    if (d < 26 && d > 0.01) {
      p.x = r.x + ((p.x - r.x) / d) * 26;
      p.y = r.y + ((p.y - r.y) / d) * 26;
    }
  }
  p.aimX = input.mouseX;
  p.aimY = input.mouseY;

  // --- the hatchet ---
  p.gatherCool -= dt;
  if (p.swing > 0) {
    p.swing -= dt;
    swingAtWolves(state, events);
  }
  if (input.actionQueued) {
    input.actionQueued = false;
    if (input.buildSelected) {
      tryBuild(state, input.buildSelected, input.mouseX, input.mouseY, events);
    } else if (p.swing <= 0 && p.gatherCool <= 0) {
      const wolfNear = state.wolves.some((w) => distance(p.x, p.y, w.x, w.y) < PLAYER.swingRange + WOLF.radius);
      if (wolfNear) {
        p.swing = PLAYER.swingSeconds;
        p.swingId += 1;
        p.swingHit = new Set();
        swingAtWolves(state, events);
      } else {
        p.gatherCool = PLAYER.gatherCooldown;
        gather(state, events);
      }
    }
  }

  // --- one-shot keys ---
  if (input.cancelQueued) {
    input.cancelQueued = false;
    input.buildSelected = null;
  }
  if (input.cookQueued) {
    input.cookQueued = false;
    const fire = nearFire(state, BUILD.fireWarmRadius);
    if (fire && state.inv.meat > 0) {
      state.inv.meat -= 1;
      state.inv.cooked += 1;
      state.stats.cooked += 1;
      events.push('cook');
      say(state, 'Meat roasts over the fire — +1 cooked meat');
    } else if (!fire) say(state, 'Stand by a campfire to cook');
    else say(state, 'No raw meat to cook');
  }
  if (input.eatQueued) {
    input.eatQueued = false;
    eat(state, events);
  }
  if (input.feedQueued) {
    input.feedQueued = false;
    const fire = nearFire(state, BUILD.fireWarmRadius);
    if (fire && state.inv.wood > 0) {
      state.inv.wood -= 1;
      fire.fuel += BUILD.fireFeedSeconds;
      events.push('pickup');
      say(state, 'You feed the fire — it burns brighter');
    } else if (!fire) say(state, 'Stand by a campfire to feed it');
    else say(state, 'No wood to feed the fire');
  }

  // --- fire fuel ---
  for (const f of state.fires) {
    if (f.fuel > 0) {
      f.fuel -= dt;
      if (f.fuel <= 0) {
        f.fuel = 0;
        say(state, 'Your campfire burns out — feed it wood (F)');
      }
    }
  }

  // --- hunger, cold, rest ---
  const shelter = nearShelter(state);
  const fire = nearFire(state, BUILD.fireWarmRadius);
  const resting = shelter && isNight(state);
  state.player.hunger -= SURVIVAL.hungerDrain * (resting ? SURVIVAL.shelterHungerFactor : 1) * dt;
  if (state.player.hunger <= 0) {
    state.player.hunger = 0;
    state.player.hp -= SURVIVAL.starveDrain * dt;
    if (Math.floor(state.elapsed) !== Math.floor(state.elapsed - dt)) say(state, 'You are starving — eat something (E)');
  }
  if (isNight(state) && !fire && !shelter) {
    state.player.hp -= SURVIVAL.coldDrain * dt;
  }
  if (fire) state.player.hp += SURVIVAL.fireRegen * dt;
  if (resting) state.player.hp += SURVIVAL.shelterRegen * dt;
  state.player.hp = clamp(state.player.hp, 0, SURVIVAL.maxHealth);
  state.player.hunger = clamp(state.player.hunger, 0, SURVIVAL.maxHunger);

  // --- wolves ---
  spawnWolves(state, dt, events);
  stepWolves(state, dt, events);

  // --- particles and messages age ---
  for (const pt of state.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 160 * dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const m of state.messages) m.ttl -= dt;
  state.messages = state.messages.filter((m) => m.ttl > 0);

  // --- the end ---
  if (state.player.hp <= 0) {
    state.player.hp = 0;
    state.over = true;
    events.push('gameover');
    say(state, 'The vale claims another forager…');
  }
  return events;
}

function eat(state, events) {
  const p = state.player;
  const inv = state.inv;
  const meals = [
    ['berry', SURVIVAL.berryHunger, 0, 'You eat a handful of berries'],
    ['mushroom', SURVIVAL.mushroomHunger, 0, 'You eat a mushroom — earthy, filling'],
    ['cooked', SURVIVAL.cookedHunger, SURVIVAL.cookedHealth, 'You eat roast meat — warm and filling'],
    ['meat', SURVIVAL.meatHunger, SURVIVAL.meatHealth, 'You eat raw meat — it sits badly'],
  ];
  for (const [kind, hunger, health, text] of meals) {
    if (inv[kind] > 0) {
      inv[kind] -= 1;
      p.hunger = clamp(p.hunger + hunger, 0, SURVIVAL.maxHunger);
      p.hp = clamp(p.hp + health, 0, SURVIVAL.maxHealth);
      state.stats.eaten += 1;
      events.push('eat');
      say(state, text);
      return true;
    }
  }
  say(state, 'Nothing to eat — gather berries or hunt');
  return false;
}

// A fresh world for a screenshot scene: the shell stages it, then steps it.
export function stageWorld(seed, time, day) {
  const state = createWorld(seed);
  state.time = time;
  state.day = day || 1;
  return state;
}
