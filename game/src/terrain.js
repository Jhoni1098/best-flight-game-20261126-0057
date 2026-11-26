// The valley: a heightfield, a winding river, a road, a farm town and the
// Pinefield dirt strip. Colours are baked once into a grid the renderer samples.
import { WORLD, RUNWAY } from './config.js';
import { hash2, valueNoise } from './random.js';

const GRID = 1024; // colour grid cells across the whole world
const CELL_X = (WORLD.maxX - WORLD.minX) / GRID;
const CELL_Z = (WORLD.maxZ - WORLD.minZ) / GRID;

/** Centre line of the river as it winds down the valley. */
export function riverX(z) {
  return 150 * Math.sin(z * 0.0021 + 0.7) + 60 * Math.sin(z * 0.0053);
}

/** Ground height in metres at (x, z): flat valley floor, hills, then mountains. */
export function heightAt(x, z) {
  const valley = Math.min(1, Math.abs(x) / WORLD.valleyHalf);
  const hills = valueNoise(x, z, 420) * 55 + valueNoise(x + 900, z - 400, 170) * 26;
  const mountains = Math.max(0, valley - 0.55) * 260 * (0.5 + valueNoise(x, z, 900));
  return 4 + hills * valley + mountains;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function shade(rgb, f) {
  return [(rgb[0] * f) | 0, (rgb[1] * f) | 0, (rgb[2] * f) | 0];
}

// Patchwork field palette: hay gold, pasture green, plough brown, meadow.
const FIELDS = [
  [126, 168, 74], [104, 150, 66], [176, 164, 84], [88, 138, 70],
  [150, 148, 96], [118, 160, 82], [140, 120, 70], [96, 144, 88],
];

function fieldColour(x, z, h) {
  const cellX = Math.floor(x / 95), cellZ = Math.floor(z / 95);
  const pick = FIELDS[Math.floor(hash2(cellX, cellZ) * FIELDS.length)];
  // Forest clumps on the valley sides.
  if (valueNoise(x + 31, z - 17, 260) > 0.62 && Math.abs(x) > 120) return shade([38, 92, 48], 0.85 + h * 0.004);
  const light = 0.92 + 0.16 * valueNoise(x, z, 60) - h * 0.0016;
  return shade(pick, clamp(light, 0.55, 1.08));
}

function isRunway(x, z) {
  return Math.abs(x - RUNWAY.x) < RUNWAY.halfWidth && z > RUNWAY.z0 && z < RUNWAY.z1;
}

function isTown(x, z) {
  return z > 2380 && z < 2620 && x > 60 && x < 320;
}

function isRoad(x, z) {
  // Valley road, east side, roughly parallel to the river.
  return Math.abs(x - (riverX(z) + 210)) < 5 && z > -200 && z < 3500;
}

/** One colour for the ground at (x, z), as [r, g, b]. */
export function groundColour(x, z) {
  const h = heightAt(x, z);
  if (isRunway(x, z)) {
    const along = z - RUNWAY.z0;
    const centre = Math.abs(x - RUNWAY.x) < 1.6 && ((along % 44) < 22);
    if (centre) return [235, 232, 210];
    if (along < 30 || along > (RUNWAY.z1 - RUNWAY.z0 - 30)) return [205, 200, 180];
    return shade([122, 116, 104], 0.94 + 0.12 * hash2(Math.floor(x / 7), Math.floor(z / 7)));
  }
  if (isTown(x, z)) {
    const bx = Math.floor(x / 26), bz = Math.floor(z / 26);
    const r = hash2(bx, bz);
    if (r < 0.42) return shade([168, 148, 122], 0.9 + 0.2 * r);
    if (r < 0.5) return [96, 92, 88]; // roofs
    return fieldColour(x, z, h);
  }
  if (Math.abs(x - riverX(z)) < 26) return [52, 118, 168];
  if (Math.abs(x - riverX(z)) < 30) return [176, 158, 110]; // sandy bank
  if (isRoad(x, z)) return [108, 100, 88];
  if (h > 95) return shade([122, 108, 92], 0.9 + 0.1 * valueNoise(x, z, 130)); // rock
  if (h > 55) return shade([96, 110, 66], 0.9 + 0.15 * valueNoise(x, z, 90)); // scrub
  return fieldColour(x, z, h);
}

// Baked colour grid, sampled by the renderer (nearest cell, no per-pixel noise).
const grid = new Uint32Array(GRID * GRID);
for (let gz = 0; gz < GRID; gz += 1) {
  const z = WORLD.minZ + (gz + 0.5) * CELL_Z;
  for (let gx = 0; gx < GRID; gx += 1) {
    const x = WORLD.minX + (gx + 0.5) * CELL_X;
    const [r, g, b] = groundColour(x, z);
    grid[gz * GRID + gx] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
}

/** Packed ABGR colour of the baked ground at world (x, z). */
export function groundPacked(x, z) {
  const gx = clamp(((x - WORLD.minX) / CELL_X) | 0, 0, GRID - 1);
  const gz = clamp(((z - WORLD.minZ) / CELL_Z) | 0, 0, GRID - 1);
  return grid[gz * GRID + gx];
}

/** Ridge height (metres) at a bearing from (ox, oz), for the horizon silhouette. */
export function ridgeHeight(bearing, distance, ox, oz) {
  const x = ox + Math.sin(bearing) * distance;
  const z = oz + Math.cos(bearing) * distance;
  return heightAt(x, z);
}
