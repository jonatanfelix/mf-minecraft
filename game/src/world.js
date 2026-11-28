// Rootrise — the island, one block grid, and the two living systems in it:
// spores that grow into climbable stalks, and the rot that eats the rim inward.

import {
  AIR, LOAM, SLATE, SPORE, STALK, BLOOM, BLOCKS, TUNING, WORLD,
} from './config.js';
import { makeRng, fbm2, clamp } from './noise.js';

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.w = WORLD.width;
    this.h = WORLD.height;
    this.d = WORLD.depth;
    this.cs = WORLD.chunk;
    this.data = new Uint8Array(this.w * this.d * this.h);
    this.plants = new Map(); // "x,y,z" of the spore cell -> plant state
    this.dirty = new Set();  // chunk keys whose mesh must be rebuilt
    this.rotRadius = TUNING.rotStartRadius;
    this.rotTimer = 0;
    this.time = 0;
    this.rng = makeRng(seed * 7919 + 13);
    this.crumbleCount = 0;
    this.score = 0;
    this.generate();
  }

  index(x, y, z) {
    return x + this.w * (z + this.d * y);
  }

  inBounds(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.h && z < this.d;
  }

  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return AIR;
    return this.data[this.index(x, y, z)];
  }

  isSolid(x, y, z) {
    const b = BLOCKS[this.get(x, y, z)];
    return !!(b && b.solid);
  }

  isClimbable(x, y, z) {
    const b = BLOCKS[this.get(x, y, z)];
    return !!(b && b.climb);
  }

  isGlow(x, y, z) {
    const b = BLOCKS[this.get(x, y, z)];
    return !!(b && b.glow);
  }

  markDirty(x, y, z) {
    const cx = Math.floor(x / this.cs);
    const cy = Math.floor(y / this.cs);
    const cz = Math.floor(z / this.cs);
    this.dirty.add(`${cx},${cy},${cz}`);
    const lx = x % this.cs;
    const ly = y % this.cs;
    const lz = z % this.cs;
    if (lx === 0) this.dirty.add(`${cx - 1},${cy},${cz}`);
    if (lx === this.cs - 1) this.dirty.add(`${cx + 1},${cy},${cz}`);
    if (ly === 0) this.dirty.add(`${cx},${cy - 1},${cz}`);
    if (ly === this.cs - 1) this.dirty.add(`${cx},${cy + 1},${cz}`);
    if (lz === 0) this.dirty.add(`${cx},${cy},${cz - 1}`);
    if (lz === this.cs - 1) this.dirty.add(`${cx},${cy},${cz + 1}`);
  }

  set(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return;
    const i = this.index(x, y, z);
    if (this.data[i] === id) return;
    this.data[i] = id;
    this.markDirty(x, y, z);
  }

  /** Highest non-air block in a column, or -1. */
  topY(x, z) {
    for (let y = this.h - 1; y >= 0; y--) {
      if (this.get(x, y, z) !== AIR) return y;
    }
    return -1;
  }

  groundY(x, z) {
    return this.topY(x, z) + 1;
  }

  /** Horizontal distance from the island's middle, in blocks. */
  radial(x, z) {
    const dx = x + 0.5 - WORLD.width / 2;
    const dz = z + 0.5 - WORLD.depth / 2;
    return Math.sqrt(dx * dx + dz * dz);
  }

  // ------------------------------------------------------------------ generation

  generate() {
    const { width: W, depth: D, height: H, islandRadius: R } = WORLD;
    const seed = this.seed;
    const data = this.data;

    const columnHeight = (x, z) => {
      const wobble = fbm2(x * 0.052, z * 0.052, seed + 17, 3);
      const rr = R * (0.82 + wobble * 0.24);
      const dist = Math.hypot(x + 0.5 - W / 2, z + 0.5 - D / 2);
      if (dist > rr) return null;
      const edge = clamp(1 - dist / rr, 0, 1);
      const base = 19 + fbm2(x * 0.075, z * 0.075, seed + 3, 3) * 6.5;
      const lift = Math.pow(edge, 0.55) * 3.4;
      let top = Math.round(base + lift);
      // knee-high shelves of slate break up the meadow
      const shelf = fbm2(x * 0.2, z * 0.2, seed + 41, 2);
      if (shelf > 0.66) top += 1;
      const depthBelow = Math.round(2 + Math.pow(edge, 0.7) * 11 + fbm2(x * 0.11, z * 0.11, seed + 91, 2) * 3);
      return { top, bottom: Math.max(1, top - depthBelow), edge };
    };

    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const c = columnHeight(x, z);
        if (!c) continue;
        for (let y = c.bottom; y <= c.top; y++) {
          const isSkin = y > c.top - 3;
          const isRimDust = c.edge < 0.08 && y > c.top - 2;
          data[this.index(x, y, z)] = isSkin || isRimDust ? LOAM : SLATE;
        }
      }
    }

    // Satellite shards drifting nearby: depth, and a second place to explore.
    const shards = [
      { cx: 15, cz: 17, r: 6.5, top: 24 },
      { cx: 80, cz: 81, r: 7.5, top: 27 },
      { cx: 18, cz: 79, r: 4.6, top: 32 },
      { cx: 84, cz: 16, r: 4.2, top: 21 },
    ];
    for (const s of shards) {
      for (let z = Math.floor(s.cz - s.r - 2); z <= s.cz + s.r + 2; z++) {
        for (let x = Math.floor(s.cx - s.r - 2); x <= s.cx + s.r + 2; x++) {
          if (x < 0 || z < 0 || x >= W || z >= D) continue;
          const dist = Math.hypot(x + 0.5 - s.cx, z + 0.5 - s.cz);
          const wob = fbm2(x * 0.16, z * 0.16, seed + 200 + s.cx, 2);
          if (dist > s.r * (0.8 + wob * 0.3)) continue;
          const edge = clamp(1 - dist / s.r, 0, 1);
          const top = Math.round(s.top + edge * 1.6 - (1 - edge) * 1.2);
          const bottom = Math.round(top - 2 - edge * 6.5);
          for (let y = Math.max(1, bottom); y <= top; y++) {
            const isSkin = y > top - 2;
            data[this.index(x, y, z)] = isSkin ? LOAM : SLATE;
          }
        }
      }
    }

    // Surface boulders and slate outcrops, seeded so layouts repeat.
    const rng = makeRng(seed * 31 + 5);
    for (let i = 0; i < 46; i++) {
      const x = Math.floor(rng() * W);
      const z = Math.floor(rng() * D);
      const top = this.topY(x, z);
      if (top < 3) continue;
      if (this.get(x, top, z) !== LOAM) continue;
      if (this.radial(x, z) > R * 0.9) continue;
      const size = 1 + Math.floor(rng() * 3);
      for (let k = 0; k < size; k++) {
        const bx = x + Math.floor(rng() * 2);
        const bz = z + Math.floor(rng() * 2);
        const by = this.topY(bx, bz);
        if (by >= 0) this.data[this.index(bx, by, bz)] = SLATE;
        if (rng() > 0.55) this.data[this.index(bx, by + 1, bz)] = SLATE;
      }
    }

    // A ring of thin slate spires on the meadow's high side, for landmarks.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng() * 0.5;
      const rad = 10 + rng() * 12;
      const x = Math.floor(W / 2 + Math.cos(a) * rad);
      const z = Math.floor(D / 2 + Math.sin(a) * rad);
      const base = this.topY(x, z);
      if (base < 2) continue;
      const tall = 2 + Math.floor(rng() * 3);
      for (let k = 1; k <= tall; k++) {
        if (base + k < H) data[this.index(x, base + k, z)] = SLATE;
      }
    }

    // A handful of wild blooms already rooted: a first taste of the loop, and a light
    // for the title view. They are the only stalks on the island when you arrive.
    let wild = 0;
    for (let tries = 0; tries < 200 && wild < 7; tries++) {
      const x = Math.floor(rng() * W);
      const z = Math.floor(rng() * D);
      if (this.radial(x, z) > R * 0.82) continue;
      const base = this.topY(x, z) + 1;
      if (this.get(x, base - 1, z) !== LOAM) continue;
      if (this.get(x, base, z) !== AIR || this.get(x, base + 1, z) !== AIR) continue;
      if (this.get(x, base + 2, z) !== AIR || this.get(x, base + 3, z) !== AIR) continue;
      const segs = 2 + Math.floor(rng() * 3);
      for (let k = 0; k < segs; k++) this.data[this.index(x, base + k, z)] = STALK;
      this.data[this.index(x, base + segs, z)] = BLOOM;
      wild++;
    }

    // The beacon: a slate needle on the meadow's highest shoulder, capped with one
    // bloom. It is what the embers are for, and the first thing you see from spawn.
    let best = null;
    for (let i = 0; i < 1600; i++) {
      const a = rng() * Math.PI * 2;
      const rad = 8 + rng() * 9;
      const x = Math.round(W / 2 + Math.cos(a) * rad);
      const z = Math.round(D / 2 + Math.sin(a) * rad);
      if (x < 3 || z < 3 || x >= W - 3 || z >= D - 3) continue;
      const top = this.topY(x, z);
      if (top < 6) continue;
      if (this.get(x, top, z) !== LOAM) continue;
      if (!best || top > best.top) best = { x, z, top };
    }
    if (best) {
      const b = best;
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const bx = b.x + dx;
        const bz = b.z + dz;
        const by = this.topY(bx, bz);
        this.data[this.index(bx, by, bz)] = SLATE;
      }
      for (let k = 1; k <= 6; k++) this.data[this.index(b.x, b.top + k, b.z)] = SLATE;
      this.data[this.index(b.x, b.top + 7, b.z)] = BLOOM;
      this.beacon = { x: b.x, y: b.top + 7, z: b.z };
    } else {
      this.beacon = null;
    }

    this.dirty.clear();
    for (let cy = 0; cy * this.cs < H; cy++) {
      for (let cz = 0; cz * this.cs < D; cz++) {
        for (let cx = 0; cx * this.cs < W; cx++) {
          if (this.chunkHasBlocks(cx, cy, cz)) this.dirty.add(`${cx},${cy},${cz}`);
        }
      }
    }
  }

  chunkHasBlocks(cx, cy, cz) {
    const cs = this.cs;
    const x0 = cx * cs;
    const y0 = cy * cs;
    const z0 = cz * cs;
    for (let y = y0; y < Math.min(y0 + cs, this.h); y++) {
      for (let z = z0; z < Math.min(z0 + cs, this.d); z++) {
        for (let x = x0; x < Math.min(x0 + cs, this.w); x++) {
          if (this.data[this.index(x, y, z)] !== AIR) return true;
        }
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ spores & stalks

  plantKey(x, y, z) {
    return `${x},${y},${z}`;
  }

  /** Put a spore in the soil. Returns false if the cell cannot hold one. */
  plantSpore(x, y, z) {
    if (this.get(x, y, z) !== AIR) return false;
    if (!BLOCKS[this.get(x, y - 1, z)]?.soil) return false;
    this.set(x, y, z, SPORE);
    this.plants.set(this.plantKey(x, y, z), {
      x, y, z,
      stage: 'spore',
      segs: 0,
      max: TUNING.minSegments + Math.floor(this.rng() * (TUNING.maxSegments - TUNING.minSegments + 1)),
      timer: TUNING.sporeWait,
    });
    return true;
  }

  /** Remove the plant that owns this cell, if any (used when rot eats its base). */
  dropPlantCovering(x, y, z) {
    for (const [key, p] of this.plants) {
      if (p.x === x && p.z === z && y >= p.y && y <= p.y + Math.max(p.segs, 1)) {
        this.plants.delete(key);
        return true;
      }
    }
    return false;
  }

  /**
   * Break the living column containing (x,y,z): the stalk above falls with it.
   * Returns the cells removed, so the game can throw dust from each.
   */
  collapseStalk(x, y, z) {
    const removed = [];
    let yy = y;
    while (this.get(x, yy, z) === STALK) yy++;
    const top = yy - 1;
    for (let b = y; b <= top; b++) {
      this.set(x, b, z, AIR);
      removed.push({ x, y: b, z, id: STALK, lost: true });
    }
    if (this.get(x, top + 1, z) === BLOOM) {
      this.set(x, top + 1, z, AIR);
      removed.push({ x, y: top + 1, z, id: BLOOM, lost: true });
    }
    this.dropPlantCovering(x, y, z);
    return removed;
  }

  // ------------------------------------------------------------------ the clock

  update(dt, hooks = {}) {
    this.time += dt;
    const growth = [];

    for (const [key, p] of [...this.plants]) {
      p.timer -= dt;
      if (p.timer > 0) continue;
      if (p.stage === 'spore') {
        if (this.get(p.x, p.y, p.z) !== SPORE) { this.plants.delete(key); continue; }
        this.set(p.x, p.y, p.z, STALK);
        p.segs = 1;
        p.stage = 'stalk';
        p.timer = TUNING.segmentTime;
        growth.push({ x: p.x, y: p.y, z: p.z });
      } else if (p.stage === 'stalk') {
        const above = this.get(p.x, p.y + p.segs, p.z);
        if (p.segs < p.max && above === AIR) {
          this.set(p.x, p.y + p.segs, p.z, STALK);
          p.segs += 1;
          p.timer = TUNING.segmentTime;
          growth.push({ x: p.x, y: p.y + p.segs - 1, z: p.z });
        } else {
          p.stage = 'bloom';
          p.timer = TUNING.bloomDelay;
        }
      } else if (p.stage === 'bloom') {
        const cell = this.get(p.x, p.y + p.segs, p.z);
        if (cell === AIR) {
          this.set(p.x, p.y + p.segs, p.z, BLOOM);
          growth.push({ x: p.x, y: p.y + p.segs, z: p.z, bloom: true });
        }
        this.plants.delete(key);
      }
    }

    if (growth.length && hooks.onGrow) {
      for (const g of growth) hooks.onGrow(g);
    }

    this.rotRadius = Math.max(5, this.rotRadius - TUNING.rotRate * dt);
    this.rotTimer += dt;
    if (this.rotTimer >= TUNING.rotTick) {
      this.rotTimer = 0;
      this.crumble(hooks);
    }
  }

  /** The rim dies a few blocks at a time, always from the outside in. */
  crumble(hooks = {}) {
    const rng = this.rng;
    let removed = 0;
    let attempts = 0;
    const reach = this.rotRadius;
    while (removed < TUNING.rotBlocksPerTick && attempts < 260) {
      attempts++;
      const x = Math.floor(rng() * this.w);
      const z = Math.floor(rng() * this.d);
      const d = this.radial(x, z);
      if (d < reach + 0.2) continue;
      const top = this.topY(x, z);
      if (top < 1) continue;
      const id = this.get(x, top, z);
      if (id === AIR) continue;
      const drop = 1 + (rng() > 0.6 ? 1 : 0);
      for (let k = 0; k < drop && top - k >= 1; k++) {
                  const y = top - k;
        const cellId = this.get(x, y, z);
        if (cellId === AIR) continue;
        this.set(x, y, z, AIR);
        this.dropPlantCovering(x, y, z);
        removed++;
        this.crumbleCount++;
        if (hooks.onCrumble) hooks.onCrumble({ x, y, z, id: cellId });
      }
    }
    if (removed > 0 && hooks.onRot) hooks.onRot(removed);
  }
}
