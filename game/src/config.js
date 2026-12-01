// Fernfall Vale — tuning constants. One place for every number the rules use,
// so a balance change never means hunting through the simulation.
export const FIELD = {
  width: 2600,
  height: 1800,
  // The clearing at the middle of the vale, where the old stone circle stands.
  circleX: 1300,
  circleY: 900,
  pondX: 560,
  pondY: 1350,
  pondRX: 260,
  pondRY: 150,
};

export const TIME = {
  // One full day (dawn to dawn) in real seconds.
  daySeconds: 150,
  // t = 0 is 06:00. Night runs 22:00–06:00, i.e. t in [0.667, 1).
  nightStart: 2 / 3,
  // Clock shown in the HUD.
  dawnHour: 6,
};

// How fast the forager moves, in pixels per second.
export const PLAYER = {
  radius: 16,
  speed: 165,
  runMultiplier: 1.25,
  // Reach for gathering, attacking and placing.
  reach: 78,
  // Hatchet swing: cooldown and arc.
  swingSeconds: 0.38,
  swingRange: 72,
  swingDamage: 1,
  // Gathering: hits each node needs, and what one hit yields.
  gatherCooldown: 0.34,
};

export const SURVIVAL = {
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains this much per second (a full belly lasts ~200 s).
  hungerDrain: 0.5,
  // Resting in a shelter at night halves the drain.
  shelterHungerFactor: 0.5,
  // Health lost per second on an empty stomach.
  starveDrain: 2,
  // Health lost per second to the night cold, away from fire and shelter.
  coldDrain: 1,
  // Health regained per second beside a campfire.
  fireRegen: 1.5,
  // Health regained per second resting in a shelter at night.
  shelterRegen: 3,
  // Eating. Cooked meat is the best meal in the vale.
  berryHunger: 14,
  mushroomHunger: 10,
  meatHunger: 12,
  meatHealth: -5,
  cookedHunger: 34,
  cookedHealth: 4,
};

export const GATHER = {
  treeHits: 3,
  treeWood: 3,
  rockHits: 2,
  rockStone: 2,
  bushBerries: 3,
  fernFiber: 2,
};

export const BUILD = {
  campfire: { wood: 4, stone: 2, label: 'Campfire', key: '1' },
  shelter: { wood: 6, fiber: 4, label: 'Lean-to', key: '2' },
  spikes: { wood: 3, label: 'Spike trap', key: '3' },
  // A campfire burns this long before it needs more wood; F feeds it.
  fireFuelSeconds: 90,
  fireFeedSeconds: 60,
  fireLightRadius: 230,
  fireWarmRadius: 170,
  shelterRadius: 70,
  spikeDamage: 1,
  spikeHits: 3,
  // Nothing may be built closer than this to a tree, rock or another structure.
  clearRadius: 46,
};

export const WOLF = {
  radius: 15,
  hp: 3,
  speed: 98,
  biteDamage: 8,
  biteCooldown: 1.2,
  biteRange: 30,
  // Wolves will not step inside a campfire's light.
  fireKeepOut: 150,
  // How many may hunt at once: 2 on night one, +1 each night, capped.
  basePack: 2,
  maxPack: 5,
  // They melt away at dawn.
  fleeSpeed: 150,
};

export const SCORE = {
  perDay: 100,
  perGather: 2,
  perWolf: 25,
  perBuild: 10,
};

export const SHOTS = {
  width: 1280,
  height: 720,
};
