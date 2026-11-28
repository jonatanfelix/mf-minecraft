// Rootrise — every texture is painted here at load, 16x16 pixels at a time, into one
// atlas. No image files, no borrowed art: just seeded noise and a small palette.

import { makeRng } from './noise.js';

export const TILE_SIZE = 16;
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 4;

function px(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

function fill(ctx, x0, y0, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x0, y0, w, h);
}

/** Scatter single-pixel grit over a tile with a seeded generator. */
function grit(ctx, ox, oy, seed, colors, count = 26) {
  const rng = makeRng(seed);
  for (let i = 0; i < count; i++) {
    const x = ox + Math.floor(rng() * TILE_SIZE);
    const y = oy + Math.floor(rng() * TILE_SIZE);
    px(ctx, x, y, colors[Math.floor(rng() * colors.length)]);
  }
}

function tile(ctx, index, paint) {
  const ox = (index % ATLAS_COLS) * TILE_SIZE;
  const oy = Math.floor(index / ATLAS_COLS) * TILE_SIZE;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, TILE_SIZE, TILE_SIZE);
  ctx.clip();
  paint(ctx, ox, oy);
  ctx.restore();
}

function loamTop(ctx, ox, oy) {
  fill(ctx, ox, oy, 16, 16, '#5f9440');
  grit(ctx, ox, oy, 11, ['#71a94b', '#527f36', '#7fbb57', '#476f30'], 44);
  const rng = makeRng(23);
  for (let i = 0; i < 9; i++) {
    const x = ox + 1 + Math.floor(rng() * 14);
    const y = oy + 1 + Math.floor(rng() * 14);
    px(ctx, x, y, '#8fce62');
    px(ctx, x, y + 1, '#3f6629');
  }
  fill(ctx, ox, oy, 16, 1, '#86bd5d');
}

function loamSide(ctx, ox, oy) {
  fill(ctx, ox, oy, 16, 16, '#5a4630');
  grit(ctx, ox, oy, 31, ['#6b5439', '#4a3826', '#674f35', '#3f3020'], 46);
  // a fringe of living green spilling over the top edge
  fill(ctx, ox, oy, 16, 3, '#5f9440');
  const rng = makeRng(37);
  for (let x = 0; x < 16; x++) {
    const depth = Math.floor(rng() * 3);
    for (let y = 3; y < 3 + depth; y++) px(ctx, ox + x, oy + y, '#527f36');
    if (rng() > 0.55) px(ctx, ox + x, oy + 3 + depth, '#71a94b');
  }
  for (let i = 0; i < 6; i++) {
    px(ctx, ox + Math.floor(rng() * 16), oy + 6 + Math.floor(rng() * 9), '#3b2d1d');
  }
}

function slate(ctx, ox, oy) {
  fill(ctx, ox, oy, 16, 16, '#646b80');
  grit(ctx, ox, oy, 47, ['#727a91', '#575d71', '#7d859c', '#4b5163'], 40);
  const rng = makeRng(53);
  for (let i = 0; i < 4; i++) {
    let x = ox + Math.floor(rng() * 16);
    let y = oy + Math.floor(rng() * 16);
    for (let s = 0; s < 4; s++) {
      px(ctx, (x + 16) % (ox + 16), y, '#464c5e');
      x += rng() > 0.4 ? 1 : 0;
      y += rng() > 0.5 ? 1 : -1;
      if (y < oy) y = oy;
      if (y > oy + 15) y = oy + 15;
    }
  }
}

function slateTop(ctx, ox, oy) {
  fill(ctx, ox, oy, 16, 16, '#767e96');
  grit(ctx, ox, oy, 59, ['#858da6', '#666d82', '#8f97b0', '#5b6275'], 42);
  fill(ctx, ox, oy, 16, 1, '#969eb8');
  const rng = makeRng(61);
  for (let i = 0; i < 4; i++) {
    const x = ox + 2 + Math.floor(rng() * 12);
    const y = oy + 2 + Math.floor(rng() * 12);
    px(ctx, x, y, '#5b6275');
    px(ctx, x + 1, y, '#6d7488');
  }
}

function stalkSide(ctx, ox, oy) {
  fill(ctx, ox, oy, 16, 16, '#74bc50');
  grit(ctx, ox, oy, 67, ['#82cd5a', '#63a844', '#8dd766', '#57953c'], 30);
  // two climbing vines with paired leaves, so a tower of stalks reads as a plant
  const rng = makeRng(71);
  for (const vx of [3, 11]) {
    for (let y = 0; y < 16; y += 2) {
      px(ctx, ox + vx, oy + y, '#4d8636');
      px(ctx, ox + vx + 1, oy + y, '#93dc6a');
      if ((y / 2) % 2 === 0) {
        px(ctx, ox + vx - 1, oy + y, '#a9e87e');
        px(ctx, ox + vx + 2, oy + y + 1, '#3f7330');
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    const y = oy + 2 + Math.floor(rng() * 12);
    const x = ox + 1 + Math.floor(rng() * 9);
    px(ctx, x, y, '#b6ec8b');
    px(ctx, x + 1, y, '#4f8a36');
  }
}

function stalkTop(ctx, ox, oy) {
  fill(ctx, ox, oy, 16, 16, '#93d96b');
  grit(ctx, ox, oy, 73, ['#a5e77d', '#7fc55b', '#b7f08e'], 24);
  for (let r = 6; r > 0; r -= 2) {
    ctx.strokeStyle = '#5f9d41';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ox + 8, oy + 8, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  fill(ctx, ox + 7, oy + 7, 2, 2, '#c9f5a2');
}

function sporeTop(ctx, ox, oy) {
  fill(ctx, ox, oy, 16, 16, '#3f4a2e');
  grit(ctx, ox, oy, 79, ['#4a5636', '#35402a', '#556340'], 30);
  fill(ctx, ox + 6, oy + 6, 4, 4, '#8a5330');
  fill(ctx, ox + 7, oy + 7, 2, 2, '#ffce7a');
  const rng = makeRng(83);
  for (let i = 0; i < 5; i++) {
    const a = rng() * Math.PI * 2;
    const r = 5 + rng() * 1.5;
    px(ctx, ox + Math.round(8 + Math.cos(a) * r), oy + Math.round(8 + Math.sin(a) * r), '#c98a4a');
  }
}

function sporeSide(ctx, ox, oy) {
  fill(ctx, ox, oy, 16, 16, '#41502f');
  grit(ctx, ox, oy, 89, ['#4c5c38', '#37452a', '#566840'], 28);
  fill(ctx, ox + 6, oy + 9, 4, 7, '#7cc456');
  fill(ctx, ox + 7, oy + 8, 2, 2, '#b6ec8b');
  fill(ctx, ox + 6, oy + 12, 4, 1, '#5f9d41');
}

function bloomSide(ctx, ox, oy) {
  fill(ctx, ox, oy, 16, 16, '#c96a26');
  grit(ctx, ox, oy, 97, ['#e08334', '#a9541d', '#f3a052'], 22);
  // petals: warm lobes around a pale heart
  const petals = [
    [2, 3, 5, 5], [9, 3, 5, 5], [2, 8, 5, 5], [9, 8, 5, 5],
  ];
  for (const [x, y, w, h] of petals) fill(ctx, ox + x, oy + y, w, h, '#ffab4e');
  fill(ctx, ox + 5, oy + 5, 6, 6, '#ffd98a');
  fill(ctx, ox + 7, oy + 7, 2, 2, '#fff3d2');
  fill(ctx, ox + 1, oy + 1, 14, 1, '#f7b968');
  fill(ctx, ox + 1, oy + 14, 14, 1, '#8f4517');
}

function bloomTop(ctx, ox, oy) {
  fill(ctx, ox, oy, 16, 16, '#d77c2c');
  grit(ctx, ox, oy, 101, ['#ffb257', '#b66420', '#ffc777'], 22);
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2;
    for (let r = 0; r < 6; r++) {
      const x = ox + Math.round(8 + Math.cos(ang) * r - 0.5);
      const y = oy + Math.round(8 + Math.sin(ang) * r - 0.5);
      px(ctx, x, y, r > 4 ? '#ffe6a6' : '#ffc777');
    }
  }
  fill(ctx, ox + 6, oy + 6, 4, 4, '#ffeeb8');
  fill(ctx, ox + 7, oy + 7, 2, 2, '#fffdf0');
}

/** Paint the whole 64x64 atlas and return its canvas. */
export function createAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE * ATLAS_COLS;
  canvas.height = TILE_SIZE * ATLAS_ROWS;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#222';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  tile(ctx, 0, loamTop);
  tile(ctx, 1, loamSide);
  tile(ctx, 2, slate);
  tile(ctx, 3, stalkSide);
  tile(ctx, 4, stalkTop);
  tile(ctx, 5, sporeTop);
  tile(ctx, 6, sporeSide);
  tile(ctx, 7, bloomSide);
  tile(ctx, 8, bloomTop);
  tile(ctx, 9, slateTop);
  return canvas;
}

/** A soft round sprite used for pollen motes and bloom halos. */
export function createGlowSprite() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,240,205,0.72)');
  g.addColorStop(0.55, 'rgba(255,200,120,0.18)');
  g.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/** Draw one atlas tile into a HUD canvas, nearest-neighbour. */
export function drawTileIcon(canvas, atlas, tileIndex, size) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);
  const sx = (tileIndex % ATLAS_COLS) * TILE_SIZE;
  const sy = Math.floor(tileIndex / ATLAS_COLS) * TILE_SIZE;
  // scale into 3x3 block chunks so the icon reads as a little cube face
  ctx.drawImage(atlas, sx, sy, TILE_SIZE, TILE_SIZE, 0, 0, size, size);
}
