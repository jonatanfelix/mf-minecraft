// Rootrise — the run: title, play, pause, a fall into the void, a lit beacon, and
// the restart. Also stages the four real scenes the screenshots are taken from.

import {
  AIR, LOAM, SLATE, SPORE, STALK, BLOOM, BLOCKS, HOTBAR, START_STOCK, TUNING, WORLD,
} from './config.js';
import { World } from './world.js';
import { Renderer } from './renderer.js';
import { Player, findSpawn } from './player.js';
import { raycast } from './raycast.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Audio } from './audio.js';

const params = new URLSearchParams(location.search);
const seedArg = Number.parseInt(params.get('seed') ?? '', 10);
const SEED = Number.isFinite(seedArg) && seedArg > 0 ? seedArg : 11;
const SHOT = params.get('shot');

const canvas = document.getElementById('view');
const renderer = new Renderer(canvas);
const hud = new Hud(renderer.atlasCanvas);
const audio = new Audio();
const input = new Input(canvas);

const game = {
  world: null,
  player: null,
  state: 'title',
  stock: { ...START_STOCK },
  selected: 0,
  embers: 0,
  blooms: 0,
  elapsed: 0,
  target: null,
  frames: 0,
  staged: false,
  orbit: 0,
};

function forwardOf(yaw, pitch) {
  const cp = Math.cos(pitch);
  return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
}

function yawToward(fromX, fromZ, toX, toZ) {
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}

function buildAllChunks(world) {
  for (const key of [...world.dirty]) renderer.buildChunk(world, key);
  world.dirty.clear();
}

function freshRun() {
  renderer.clear();
  game.world = new World(SEED);
  const spawn = findSpawn(game.world);
  game.player = new Player(spawn.x, spawn.y, spawn.z);
  const beacon = game.world.beacon;
  game.player.yaw = beacon ? yawToward(spawn.x, spawn.z, beacon.x + 0.5, beacon.z + 0.5) : -0.8;
  game.player.pitch = beacon ? 0.06 : -0.04;
  game.stock = { ...START_STOCK };
  game.selected = 0;
  game.embers = 0;
  game.blooms = 0;
  game.elapsed = 0;
  game.target = null;
  buildAllChunks(game.world);
  hud.setStock(game.stock, game.selected);
  hud.setEmbers(0);
  hud.setRot(game.world.rotRadius);
  hud.hideToast();
}

// ------------------------------------------------------------------ actions

function insidePlayer(px, py, pz) {
  const p = game.player;
  const h = TUNING.playerHalf;
  return (
    px + 1 > p.x - h && px < p.x + h &&
    pz + 1 > p.z - h && pz < p.z + h &&
    py + 1 > p.y - 0.02 && py < p.y + TUNING.playerHeight + 0.02
  );
}

function addStock(block, n) {
  game.stock[block] = Math.max(0, (game.stock[block] ?? 0) + n);
}

function tryBreak() {
  const t = game.target;
  if (!t) return;
  const { x, y, z, id } = t;
  const world = game.world;

  if (id === BLOOM) {
    world.set(x, y, z, AIR);
    game.embers += 1;
    game.blooms += 1;
    addStock(BLOOM, 1);
    addStock(SPORE, 2);
    renderer.particles.burst(x, y, z, 'ember');
    audio.harvest();
    hud.setEmbers(game.embers);
    hud.setStock(game.stock, game.selected);
    hud.pulse(0);
    hud.toast(`+1 ember   +1 bloom   +2 spores`, 1800);
    if (game.embers >= TUNING.goalEmbers) winRun();
    return;
  }

  if (id === STALK) {
    const removed = world.collapseStalk(x, y, z);
    for (const r of removed) {
      renderer.particles.burst(r.x, r.y, r.z, r.id === BLOOM ? 'leaf' : 'leaf');
    }
    audio.breakBlock();
    hud.toast('the stalk comes down', 1400);
    return;
  }

  if (id === SPORE) {
    world.set(x, y, z, AIR);
    world.plants.delete(world.plantKey(x, y, z));
    addStock(SPORE, 1);
    audio.breakBlock();
    hud.setStock(game.stock, game.selected);
    return;
  }

  world.set(x, y, z, AIR);
  if (id === LOAM) addStock(LOAM, 1);
  if (id === SLATE) addStock(SLATE, 1);
  renderer.particles.burst(x, y, z, 'break');
  audio.breakBlock();
  hud.setStock(game.stock, game.selected);
}

function tryPlace() {
  const t = game.target;
  if (!t) return;
  const item = HOTBAR[game.selected];
  const id = item.block;
  const count = game.stock[id] ?? 0;
  if (count <= 0) {
    hud.toast(`no ${item.label.toLowerCase()} left`, 1200);
    audio.deny();
    return;
  }
  const x = t.x + t.nx;
  const y = t.y + t.ny;
  const z = t.z + t.nz;
  if (y < 0 || y >= WORLD.height) return;
  if (game.world.get(x, y, z) !== AIR) return;
  if (id !== SPORE && insidePlayer(x, y, z)) {
    hud.toast('no room to stand', 1100);
    audio.deny();
    return;
  }

  if (id === SPORE) {
    if (!game.world.plantSpore(x, y, z)) {
      hud.toast('spores only take root in loam', 1800);
      audio.deny();
      return;
    }
    audio.plant();
    hud.toast('spore planted — it will rise', 1500);
  } else {
    game.world.set(x, y, z, id);
    renderer.particles.burst(x, y, z, 'place');
    audio.place();
  }
  addStock(id, -1);
  hud.setStock(game.stock, game.selected);
  hud.pulse(game.selected);
}

// ------------------------------------------------------------------ state changes

function startRun() {
  audio.ensure();
  audio.startAmbient();
  audio.click();
  freshRun();
  hud.hideScreen();
  hud.show(true);
  game.state = 'play';
  game.staged = false;
  input.lock();
  hud.toast('right-click loam to plant a spore', 4200);
}

function pauseRun() {
  if (game.state !== 'play') return;
  game.state = 'paused';
  input.unlock();
  hud.showPause({
    embers: game.embers,
    onResume: () => {
      game.state = 'play';
      hud.hideScreen();
      input.lock();
    },
    onRestart: () => {
      freshRun();
      hud.hideScreen();
      hud.show(true);
      game.state = 'play';
      input.lock();
      audio.click();
    },
  });
}

function restartRun() {
  audio.ensure();
  audio.click();
  freshRun();
  hud.hideScreen();
  hud.show(true);
  game.state = 'play';
  input.lock();
  hud.toast('a new island breathes', 1600);
}

function dieRun() {
  if (game.state !== 'play') return;
  game.state = 'dead';
  input.unlock();
  audio.fail();
  hud.hideToast();
  hud.show(false);
  hud.showFall({
    embers: game.embers,
    blooms: game.blooms,
    seconds: Math.round(game.elapsed),
    onRestart: restartRun,
  });
}

function winRun() {
  if (game.state !== 'play') return;
  game.state = 'win';
  input.unlock();
  const b = game.world.beacon;
  if (b) {
    for (let i = 0; i < 3; i++) {
      renderer.particles.halo(b.x + 0.5, b.y + 0.5, b.z + 0.5, 1.0, 0.74, 0.38, 3.4 + i, 6 + i);
    }
    renderer.particles.burst(b.x, b.y, b.z, 'ember');
  }
  audio.win();
  hud.hideToast();
  hud.show(false);
  hud.showWin({
    embers: game.embers,
    blooms: game.blooms,
    seconds: Math.round(game.elapsed),
    onRestart: restartRun,
  });
}

// ------------------------------------------------------------------ input wiring

input.onBreak = () => { if (game.state === 'play') tryBreak(); };
input.onPlace = () => { if (game.state === 'play') tryPlace(); };
input.onSelect = (i) => {
  if (i >= 0 && i < HOTBAR.length && game.state === 'play') {
    game.selected = i;
    hud.setStock(game.stock, game.selected);
    audio.click();
  }
};
input.onCycle = (dir) => {
  game.selected = (game.selected + dir + HOTBAR.length) % HOTBAR.length;
  hud.setStock(game.stock, game.selected);
  audio.click();
};
input.onKey = (code) => {
  if (code === 'Escape' && game.state === 'play') pauseRun();
  if (code === 'KeyR' && (game.state === 'dead' || game.state === 'win')) restartRun();
  if (code === 'Enter' && game.state === 'title' && !game.staged) startRun();
};
input.onLockChange = (locked) => {
  if (!locked && game.state === 'play' && !game.staged) pauseRun();
};
canvas.addEventListener('click', () => {
  if (game.state === 'play' && !input.locked) input.lock();
});

// ------------------------------------------------------------------ the loop

const hooks = {
  onGrow: (g) => {
    renderer.particles.burst(g.x, g.y, g.z, g.bloom ? 'ember' : 'leaf');
    audio.grow();
  },
  onCrumble: (c) => {
    renderer.particles.burst(c.x, c.y, c.z, 'rot');
  },
  onRot: () => {
    audio.rot();
  },
};

function playTick(dt) {
  const p = game.player;
  const look = input.takeLook();
  p.yaw -= look.x * 0.0023;
  p.pitch -= look.y * 0.0023;
  p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch));
  p.update(dt, game.world, input.moveAxis());
  if (p.step) audio.step();

  game.world.update(dt, hooks);
  hud.setRot(game.world.rotRadius);

  const cam = p.camera;
  const dir = forwardOf(p.yaw, p.pitch);
  game.target = raycast(game.world, cam.x, cam.y, cam.z, dir.x, dir.y, dir.z, TUNING.reach);

  game.elapsed += dt;
  if (p.y < WORLD.voidY) dieRun();
}

let lastTime = performance.now();

function frame(now) {
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (!Number.isFinite(dt) || dt <= 0) dt = 0.016;
  dt = Math.min(dt, 0.05);
  game.frames++;

  if (game.state === 'play') {
    playTick(dt);
    renderer.syncWorld(game.world, 4);
    renderer.render(game.player.camera, game.world, game.target, dt);
  } else if (game.state === 'title') {
    game.orbit += dt;
    const t = game.orbit * 0.045 + 0.9;
    const radius = 40;
    const cx = WORLD.width / 2 + Math.cos(t) * radius;
    const cz = WORLD.depth / 2 + Math.sin(t) * radius;
    const cyy = 33;
    const yaw = yawToward(cx, cz, WORLD.width / 2 - 7, WORLD.depth / 2 - 3) + 0.16;
    const pitch = Math.atan2(18 - cyy, 40);
    renderer.render({ x: cx, y: cyy, z: cz, yaw, pitch }, game.world, null, dt);
  } else if (game.state === 'staged') {
    const cam = game.stagedCamera ?? game.player.camera;
    renderer.render(cam, game.world, game.target, dt);
  } else {
    // paused / dead / win: the world holds still behind the overlay
    renderer.render(game.player.camera, game.world, game.target, dt);
  }

  if (game.staged && game.frames > 26) window.__shotReady = true;
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ staged screenshots

function findFlatLoam(world, cx, cz, radius = 12) {
  let best = null;
  for (let r = 0; r < radius; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = cx + dx;
        const z = cz + dz;
        const top = world.topY(x, z);
        if (top < 8) continue;
        if (world.get(x, top, z) !== LOAM) continue;
        if (world.isSolid(x, top + 1, z) || world.isSolid(x, top + 2, z)) continue;
        const flat =
          world.topY(x + 1, z) === top && world.topY(x - 1, z) === top &&
          world.topY(x, z + 1) === top && world.topY(x, z - 1) === top;
        const score = (flat ? 10 : 0) + Math.min(top, 30) - Math.hypot(dx, dz) * 0.4;
        if (!best || score > best.score) best = { x, z, top, score };
      }
    }
  }
  return best;
}

function growHere(world, x, z, height) {
  const base = world.topY(x, z) + 1;
  for (let k = 0; k < height; k++) world.set(x, base + k, z, STALK);
  world.set(x, base + height, z, BLOOM);
  return { x, y: base + height, z };
}

function stage(title, player, selected, embers, stock, target) {
  game.state = 'staged';
  game.frames = 0;
  game.staged = true;
  game.player = player;
  game.selected = selected;
  game.embers = embers;
  game.stock = { ...stock };
  game.target = target ?? null;
  hud.hideScreen();
  hud.show(true);
  hud.setStock(game.stock, game.selected);
  hud.setEmbers(game.embers);
  hud.setRot(game.world.rotRadius);
}

function stageFarm() {
  const w = game.world;
  // A loam walkway carried out past the rim and planted along its length: the
  // twist, a hand-built structure and the void beneath it, all in one look.
  const a = -2.02;
  const dirX = Math.cos(a);
  const dirZ = Math.sin(a);
  const perpX = -dirZ;
  const perpZ = dirX;
  let rim = null;
  for (let d = 12; d < 36; d += 0.5) {
    const x = Math.round(48 + dirX * d);
    const z = Math.round(48 + dirZ * d);
    if (w.topY(x, z) < 2) {
      rim = { x: Math.round(48 + dirX * (d - 1)), z: Math.round(48 + dirZ * (d - 1)) };
      break;
    }
  }
  if (!rim) rim = { x: 36, z: 22 };
  const top = w.topY(rim.x, rim.z);
  for (let i = -3; i <= 9; i++) {
    for (let j = -1; j <= 1; j++) {
      const x = Math.round(rim.x + dirX * i + perpX * j);
      const z = Math.round(rim.z + dirZ * i + perpZ * j);
      const natural = w.topY(x, z);
      w.set(x, top, z, LOAM);
      if (natural < top) {
        w.set(x, top - 1, z, SLATE);
        w.set(x, top - 2, z, SLATE);
      }
    }
  }

  const rows = [
    [4, -1, 4], [4, 1, 2], [5, 1, 3], [6, -1, 3], [7, 1, 4], [8, 0, 2], [9, -1, 2],
  ];
  let tall = null;
  for (const [i, j, h] of rows) {
    const x = Math.round(rim.x + dirX * i + perpX * j);
    const z = Math.round(rim.z + dirZ * i + perpZ * j);
    const gy = top + 1;
    for (let k = 0; k < h; k++) w.set(x, gy + k, z, STALK);
    w.set(x, gy + h, z, BLOOM);
    if (!tall || h > tall.h) tall = { x, y: gy + h, z, h };
  }
  for (const key of [...w.dirty]) renderer.buildChunk(w, key);
  w.dirty.clear();

  const px = rim.x - dirX * 6;
  const pz = rim.z - dirZ * 6;
  const p = new Player(px + 0.5, w.topY(Math.floor(px), Math.floor(pz)) + 1, pz + 0.5);
  p.yaw = yawToward(p.x, p.z, rim.x + dirX * 8, rim.z + dirZ * 8);
  p.pitch = -0.01;
  stage('farm', p, 0, 9, { [SPORE]: 4, [LOAM]: 12, [SLATE]: 6, [BLOOM]: 2 }, { x: tall.x, y: tall.y, z: tall.z });
  hud.toast('blooms ripen at the top of each stalk', 4000);
}

function stageBuild() {
  const w = game.world;
  // Walk out from the middle toward a far shard until the ground ends, then lay a
  // bridge into the void: loam first, slate where it hangs over nothing.
  const a = 0.66;
  const dirX = Math.cos(a);
  const dirZ = Math.sin(a);
  let rim = null;
  for (let d = 14; d < 36; d += 0.5) {
    const x = Math.round(48 + dirX * d);
    const z = Math.round(48 + dirZ * d);
    if (w.topY(x, z) < 2) {
      rim = { x: Math.round(48 + dirX * (d - 2)), z: Math.round(48 + dirZ * (d - 2)) };
      break;
    }
  }
  if (!rim) rim = { x: Math.round(48 + dirX * 26), z: Math.round(48 + dirZ * 26) };
  const top = w.topY(rim.x, rim.z);
  for (let i = 0; i <= 9; i++) {
    const x = Math.round(rim.x + dirX * i);
    const z = Math.round(rim.z + dirZ * i);
    w.set(x, top, z, i < 5 ? LOAM : SLATE);
    w.set(x, top - 1, z, SLATE);
    w.set(x, top - 2, z, SLATE);
    if (i === 9) w.set(x, top + 1, z, BLOOM);
  }
  for (const key of [...w.dirty]) renderer.buildChunk(w, key);
  w.dirty.clear();

  const perpX = -dirZ;
  const perpZ = dirX;
  const px = rim.x - dirX * 3 + perpX * 4.2;
  const pz = rim.z - dirZ * 3 + perpZ * 4.2;
  const p = new Player(px + 0.5, w.topY(Math.floor(px), Math.floor(pz)) + 1, pz + 0.5);
  p.yaw = yawToward(p.x, p.z, rim.x + dirX * 6, rim.z + dirZ * 6);
  p.pitch = -0.24;
  const end = { x: Math.round(rim.x + dirX * 6), y: top, z: Math.round(rim.z + dirZ * 6) };
  stage('build', p, 2, 12, { [SPORE]: 3, [LOAM]: 7, [SLATE]: 9, [BLOOM]: 3 }, end);
  hud.toast('bridge the gaps before the rim gives way', 4000);
}

function stageFarmScene(name) {
  freshRun();
  hud.hideScreen();
  if (name === 'farm') stageFarm();
  else if (name === 'build') stageBuild();
  else if (name === 'fall') {
    const p = game.player;
    p.x = 48;
    p.y = 2;
    p.z = 78;
    p.yaw = yawToward(p.x, p.z, 48, 48);
    p.pitch = 0.42;
    game.state = 'dead';
    game.staged = true;
    game.frames = 0;
    hud.show(false);
    hud.showFall({ embers: 6, blooms: 2, seconds: 74, onRestart: restartRun });
  }
}

// ------------------------------------------------------------------ boot

if (SHOT === 'title') {
  freshRun();
  hud.show(false);
  hud.showTitle(startRun);
  game.state = 'title';
  game.staged = true;
  game.frames = 0;
} else if (SHOT) {
  stageFarmScene(SHOT);
} else {
  freshRun();
  hud.show(false);
  game.state = 'title';
  hud.showTitle(startRun);
}

window.__rootrise = {
  game, renderer, hud, audio,
  world: () => game.world,
  actions: { tryBreak, tryPlace, startRun, restartRun, pauseRun },
};
requestAnimationFrame(frame);
