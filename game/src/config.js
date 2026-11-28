// Rootrise — block kinds, palette and tuning constants. One small world, five block kinds.

export const AIR = 0;
export const LOAM = 1;   // the island's living soil: spores only take root in it
export const SLATE = 2;  // the island's cold bone, good for bridging
export const SPORE = 3;  // a seed sitting in the soil, waiting to rise
export const STALK = 4;  // grown living block, climbable
export const BLOOM = 5;  // the ember at the top of a stalk

// Tile indices into the 4x4 procedural texture atlas made in textures.js.
export const TILE = {
  loamTop: 0,
  loamSide: 1,
  slate: 2,
  stalkSide: 3,
  stalkTop: 4,
  sporeTop: 5,
  sporeSide: 6,
  bloomSide: 7,
  bloomTop: 8,
  slateTop: 9,
};

export const BLOCKS = [
  null,
  { id: LOAM,  name: 'Loam',  solid: true,  soil: true,  climb: false, glow: false, tiles: { top: TILE.loamTop,  side: TILE.loamSide,  bottom: TILE.loamSide } },
  { id: SLATE, name: 'Slate', solid: true,  soil: false, climb: false, glow: false, tiles: { top: TILE.slateTop, side: TILE.slate,     bottom: TILE.slate } },
  { id: SPORE, name: 'Spore', solid: false, soil: false, climb: false, glow: false, tiles: { top: TILE.sporeTop,  side: TILE.sporeSide,  bottom: TILE.sporeSide } },
  { id: STALK, name: 'Stalk', solid: true,  soil: false, climb: true,  glow: false, tiles: { top: TILE.stalkTop,  side: TILE.stalkSide,  bottom: TILE.stalkTop } },
  { id: BLOOM, name: 'Bloom', solid: true,  soil: false, climb: false, glow: true,  tiles: { top: TILE.bloomTop,  side: TILE.bloomSide,  bottom: TILE.bloomSide } },
];

// The hotbar: what you can place, in key order 1-4.
export const HOTBAR = [
  { block: SPORE, key: '1', label: 'Spore' },
  { block: LOAM,  key: '2', label: 'Loam' },
  { block: SLATE, key: '3', label: 'Slate' },
  { block: BLOOM, key: '4', label: 'Bloom' },
];

export const START_STOCK = { [SPORE]: 6, [LOAM]: 18, [SLATE]: 10, [BLOOM]: 0 };

export const WORLD = {
  width: 96,
  depth: 96,
  height: 56,
  chunk: 16,
  islandRadius: 29,
  spawnX: 48.5,
  spawnZ: 48.5,
  voidY: -7,
};

export const TUNING = {
  goalEmbers: 15,
  reach: 5.6,
  walkSpeed: 4.7,
  sprintSpeed: 6.4,
  gravity: 27,
  jumpSpeed: 8.4,
  climbSpeed: 4.6,
  playerHalf: 0.3,
  playerHeight: 1.78,
  eyeHeight: 1.62,
  // The twist's clock: spores take root quietly, then rise.
  sporeWait: 0.75,
  segmentTime: 0.95,
  bloomDelay: 0.6,
  minSegments: 2,
  maxSegments: 4,
  // The island rots from its rim inward, and the rim keeps coming.
  rotStartRadius: 33,
  rotRate: 0.145,       // metres per second the rot reach shrinks
  rotTick: 2.1,         // seconds between crumbling bursts
  rotBlocksPerTick: 5,
};
