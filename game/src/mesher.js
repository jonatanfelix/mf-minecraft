// Rootrise — turns the block grid into triangles: only faces that touch air are
// emitted, each corner darkens where its neighbours crowd it (ambient occlusion).

import { AIR, BLOCKS } from './config.js';

const FACES = [
  // +X
  { dir: [1, 0, 0], corners: [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]], uvs: [[0, 1], [1, 1], [1, 0], [0, 0]], tile: 'side', shade: 0.74 },
  // -X
  { dir: [-1, 0, 0], corners: [[0, 0, 1], [0, 0, 0], [0, 1, 0], [0, 1, 1]], uvs: [[0, 1], [1, 1], [1, 0], [0, 0]], tile: 'side', shade: 0.74 },
  // +Y
  { dir: [0, 1, 0], corners: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], tile: 'top', shade: 1.0 },
  // -Y
  { dir: [0, -1, 0], corners: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]], uvs: [[0, 1], [1, 1], [1, 0], [0, 0]], tile: 'bottom', shade: 0.44 },
  // +Z
  { dir: [0, 0, 1], corners: [[1, 0, 1], [0, 0, 1], [0, 1, 1], [1, 1, 1]], uvs: [[1, 1], [0, 1], [0, 0], [1, 0]], tile: 'side', shade: 0.88 },
  // -Z
  { dir: [0, 0, -1], corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], uvs: [[1, 1], [0, 1], [0, 0], [1, 0]], tile: 'side', shade: 0.88 },
];

const AO_LEVELS = [0.5, 0.68, 0.85, 1.0];

function vertexAO(side1, side2, corner) {
  if (side1 && side2) return 0;
  return 3 - ((side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0));
}

/**
 * Build one 16^3 chunk's geometry in world coordinates.
 * Returns null for a chunk with nothing visible in it.
 */
export function meshChunk(world, cx, cy, cz) {
  const cs = world.cs;
  const x0 = cx * cs;
  const y0 = cy * cs;
  const z0 = cz * cs;
  const x1 = Math.min(x0 + cs, world.w);
  const y1 = Math.min(y0 + cs, world.h);
  const z1 = Math.min(z0 + cs, world.d);
  if (x0 >= world.w || y0 >= world.h || z0 >= world.d) return null;

  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];
  let v = 0;
  const ATLAS = 4;

  for (let y = y0; y < y1; y++) {
    for (let z = z0; z < z1; z++) {
      for (let x = x0; x < x1; x++) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const def = BLOCKS[id];
        if (!def) continue;
        const glow = def.glow;

        for (let f = 0; f < 6; f++) {
          const face = FACES[f];
          const nx = x + face.dir[0];
          const ny = y + face.dir[1];
          const nz = z + face.dir[2];
          if (world.isSolid(nx, ny, nz)) continue;

          const tile = face.tile === 'top' ? def.tiles.top : face.tile === 'bottom' ? def.tiles.bottom : def.tiles.side;
          const tu = tile % ATLAS;
          const tv = Math.floor(tile / ATLAS);

          // Two tangent axes for ambient occlusion, both perpendicular to the normal.
          const axis = face.dir[0] !== 0 ? 0 : face.dir[1] !== 0 ? 1 : 2;
          const perp = axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];

          for (let c = 0; c < 4; c++) {
            const corner = face.corners[c];
            const off1 = [0, 0, 0];
            const off2 = [0, 0, 0];
            off1[perp[0]] = corner[perp[0]] === 1 ? 1 : -1;
            off2[perp[1]] = corner[perp[1]] === 1 ? 1 : -1;
            const bx = nx;
            const by = ny;
            const bz = nz;
            const s1 = world.isSolid(bx + off1[0], by + off1[1], bz + off1[2]) ? 1 : 0;
            const s2 = world.isSolid(bx + off2[0], by + off2[1], bz + off2[2]) ? 1 : 0;
            const s3 = world.isSolid(
              bx + off1[0] + off2[0],
              by + off1[1] + off2[1],
              bz + off1[2] + off2[2],
            ) ? 1 : 0;
            const ao = AO_LEVELS[vertexAO(s1, s2, s3)];

            positions.push(x + corner[0], y + corner[1], z + corner[2]);
            const u = face.uvs[c][0];
            const vv = face.uvs[c][1];
            uvs.push((tu + u) / ATLAS, (tv + vv) / ATLAS);
            shades.push(glow ? 1.14 : face.shade * ao);
          }
          indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
          v += 4;
        }
      }
    }
  }

  if (indices.length === 0) return null;
  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    shades: new Float32Array(shades),
    indices: v > 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
    big: v > 65535,
    vertexCount: v,
  };
}
