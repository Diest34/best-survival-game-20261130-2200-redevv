// A working best-game-01 entry (Node 22, standard library only): the game is this directory's
// game/ folder, plain static files a desktop browser loads offline (game/index.html and its ES
// modules, no library and no network request), and the program hands it in. It copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library. A starting point, not a winner: Block Dodger, a
// plain 2D canvas game where a paddle dodges falling blocks and catches coins, with a title screen,
// score, lives and levels, game over and restart, flat colours and no sound. Build your own game
// (any genre, any library you vendor under game/, or none), put your 3 or 4 PNG or JPEG screenshots
// in screenshots/ (the first by name is the cover) and run it.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';
import { createWorld, stepWorld, isNight, clockText } from './game/src/world.js';
import { createInput } from './game/src/input.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- Fernfall Vale driver: simulate / verify / help ----
// The kit's main.ts only builds the dossier. This block turns the same file
// into a driver for the game it hands in: a headless playthrough that proves
// the survival rules work, and a check that a built output directory is
// complete before it is submitted. Plain `node main.ts` still does exactly
// what the kit does: copy game/ and screenshots/ and write dossier.json.

const fernfallArgs = process.argv.slice(2);
const fernfallMode = fernfallArgs[0] ?? 'build';

function fernfallUsage(): string {
  return [
    'Fernfall Vale — main.ts',
    '  node main.ts                          build the dossier (the kit default)',
    '  node main.ts simulate [--seed N] [--seconds N]',
    '                                      play the game headlessly and report the run',
    '  node main.ts verify [--dir DIR]       check a built output directory',
    '  node main.ts --help                   show this text',
  ].join('\n');
}

function fernfallOption(args: string[], name: string, fallback: number): number {
  const at = args.indexOf(name);
  if (at < 0 || at + 1 >= args.length) return fallback;
  const parsed = Number(args[at + 1]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

if (fernfallMode === '--help' || fernfallMode === '-h' || fernfallMode === 'help') {
  console.log(fernfallUsage());
  process.exit(0);
}
if (fernfallMode === 'simulate') {
  runFernfallSimulation(fernfallArgs.slice(1));
  process.exit(0);
}
if (fernfallMode === 'verify') {
  process.exit(verifyFernfallOutput(fernfallArgs.slice(1)));
}
if (fernfallMode !== 'build') {
  console.error(`main.ts: unknown mode "${fernfallMode}"\n${fernfallUsage()}`);
  process.exit(2);
}

// A headless forager: walks to the nearest thing worth gathering, chops and
// picks it, raises a campfire before dark, cooks and eats, feeds the fire,
// and swings the hatchet at any wolf that comes close. One seed replays
// exactly, so a report from one run can be checked against another.
function runFernfallSimulation(args: string[]): void {
  const seed = fernfallOption(args, '--seed', 7);
  const seconds = Math.max(1, fernfallOption(args, '--seconds', 300));
  const state = createWorld(seed);
  const input = createInput();
  const dt = 1 / 60;
  const steps = Math.floor(seconds / dt);
  const counts: Record<string, number> = {};
  const buildSpots = [[70, 0], [-70, 0], [0, 70], [0, -70], [90, 50]];
  let buildTries = 0;
  let lastBuildAt = -10;

  const nearestForage = () => {
    const p = state.player;
    let best: { node: { x: number; y: number }; d: number } | null = null;
    const consider = (list: { x: number; y: number; fallen?: boolean; taken?: boolean; berries?: number }[]) => {
      for (const n of list) {
        if (n.fallen || n.taken) continue;
        if (n.berries !== undefined && n.berries <= 0) continue;
        const d = Math.hypot(p.x - n.x, p.y - n.y);
        if (!best || d < best.d) best = { node: n, d };
      }
    };
    consider(state.trees);
    consider(state.rocks);
    consider(state.bushes);
    consider(state.mushrooms);
    consider(state.ferns);
    return best;
  };

  const walkToward = (x: number, y: number) => {
    const p = state.player;
    const dx = x - p.x;
    const dy = y - p.y;
    if (dx > 8) input.right = true;
    else if (dx < -8) input.left = true;
    if (dy > 8) input.down = true;
    else if (dy < -8) input.up = true;
  };

  for (let i = 0; i < steps && !state.over; i++) {
    const p = state.player;
    input.up = input.down = input.left = input.right = false;
    input.run = false;
    input.buildSelected = null;
    const litFire = state.fires.find((f) => f.fuel > 0);
    const fireNear = litFire !== undefined && Math.hypot(p.x - litFire.x, p.y - litFire.y) < 170;
    if (p.hunger < 45) input.eatQueued = true;
    if (fireNear && state.inv.meat > 0) input.cookQueued = true;
    if (fireNear && litFire !== undefined && litFire.fuel < 30 && state.inv.wood > 0) input.feedQueued = true;

    const nearWolf = state.wolves
      .filter((w) => !w.fleeing)
      .sort((a, b) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(p.x - b.x, p.y - b.y))[0];
    const wolfClose = nearWolf !== undefined && Math.hypot(p.x - nearWolf.x, p.y - nearWolf.y) < 130;
    if (wolfClose) {
      // Face the wolf and swing; the simulation's own cooldown paces the blows.
      input.mouseX = nearWolf.x;
      input.mouseY = nearWolf.y;
      input.actionQueued = true;
    } else if (isNight(state) && litFire !== undefined) {
      // Night: hold by the fire. Its light keeps the wolves off and its
      // warmth keeps the cold off; forage again at dawn.
      const d = Math.hypot(p.x - litFire.x, p.y - litFire.y);
      if (d > 60) walkToward(litFire.x, litFire.y);
      input.mouseX = litFire.x;
      input.mouseY = litFire.y;
    } else if (
      state.time > 0.5 &&
      state.fires.length === 0 &&
      state.inv.wood >= 4 &&
      state.inv.stone >= 2 &&
      state.elapsed - lastBuildAt > 5
    ) {
      // Dusk with the makings of a fire: raise it before the wolves come.
      // Each try shifts the spot, in case the last one had no clear ground.
      const spot = buildSpots[buildTries % buildSpots.length];
      buildTries += 1;
      lastBuildAt = state.elapsed;
      input.buildSelected = 'campfire';
      input.mouseX = p.x + spot[0];
      input.mouseY = p.y + spot[1];
      input.actionQueued = true;
    } else {
      const target = nearestForage();
      if (target) {
        if (target.d < 70) {
          input.mouseX = target.node.x;
          input.mouseY = target.node.y;
          input.actionQueued = true;
        } else {
          walkToward(target.node.x, target.node.y);
          input.mouseX = target.node.x;
          input.mouseY = target.node.y;
        }
      }
    }
    for (const e of stepWorld(state, input, dt)) counts[e] = (counts[e] ?? 0) + 1;
  }

  const inv = state.inv;
  console.log(
    [
      `Fernfall Vale headless run — seed ${seed}, ${seconds}s simulated`,
      `  ${clockText(state)} · ${state.over ? 'the forager fell' : 'still standing'} · days survived ${state.stats.daysSurvived ?? 0}`,
      `  health ${Math.round(state.player.hp)} · hunger ${Math.round(state.player.hunger)} · score ${state.score}`,
      `  gathered ${state.stats.gathered} · built ${state.stats.built} · cooked ${state.stats.cooked} · eaten ${state.stats.eaten} · wolves driven off ${state.stats.wolvesRepelled}`,
      `  pack: wood ${inv.wood} · stone ${inv.stone} · fiber ${inv.fiber} · berry ${inv.berry} · mushroom ${inv.mushroom} · meat ${inv.meat} · cooked ${inv.cooked}`,
      `  fires ${state.fires.length} · shelters ${state.shelters.length} · spikes ${state.spikes.length} · wolves about ${state.wolves.length}`,
      `  events: ${Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`,
    ].join('\n'),
  );
}

// Check a built output directory the way a submitter would before sending
// it: the dossier parses, the page is there, and every screenshot is a real
// JPEG or PNG inside the size cap. Prints one line per check and returns
// the exit code main.ts should leave with.
function verifyFernfallOutput(args: string[]): number {
  const dirAt = args.indexOf('--dir');
  const dir = dirAt >= 0 && dirAt + 1 < args.length ? String(args[dirAt + 1]) : out;
  const problems: string[] = [];
  const ok: string[] = [];
  const dossierPath = join(dir, 'dossier.json');
  if (!existsSync(dossierPath)) {
    problems.push('dossier.json is missing');
  } else {
    try {
      const text = readFileSync(dossierPath, 'utf8');
      const parsed = JSON.parse(text) as unknown;
      if (typeof parsed !== 'object' || parsed === null) problems.push('dossier.json is not an object');
      else ok.push(`dossier.json parses (${text.length} bytes)`);
    } catch (err) {
      problems.push(`dossier.json does not parse: ${(err as Error).message}`);
    }
  }
  if (!existsSync(join(dir, 'game', 'index.html'))) problems.push('game/index.html is missing');
  else ok.push('game/index.html present');
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) problems.push('screenshots/ holds no image');
    if (shots.length > 4) problems.push(`screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const shotPath = join(shotsDir, name);
      const bytes = statSync(shotPath).size;
      if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
      const head = Buffer.alloc(3);
      const fd = openSync(shotPath, 'r');
      try {
        readSync(fd, head, 0, 3, 0);
      } finally {
        closeSync(fd);
      }
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
      if (!isJpeg && !isPng) problems.push(`screenshots/${name} is neither a JPEG nor a PNG`);
      else ok.push(`screenshots/${name} is ${isJpeg ? 'JPEG' : 'PNG'} (${bytes} bytes)`);
    }
  }
  for (const line of ok) console.log(`  ok: ${line}`);
  if (problems.length > 0) {
    for (const line of problems) console.error(`  fail: ${line}`);
    console.error(`verify: ${problems.length} problem(s) in ${dir}`);
    return 1;
  }
  console.log(`verify: ${dir} is complete`);
  return 0;
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, caps),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap it is over, and exit 1. The
  // grader keeps a run's output from you, so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // The tree, walked as buildDossier walks it: every file, directory and link is an entry, and the files' sizes are summed.
  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    // The entries in each directory at the tree's root, at any depth: where a count over the cap comes from.
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const top = path.split('/')[0]!;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    if (entries > maxEntries) {
      const most = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
    else if (index === undefined) found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: its plain files whose names do not start with '.', in name order, as buildDossier reads them.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal dossierRefusals finds, then buildDossier's own words. */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
