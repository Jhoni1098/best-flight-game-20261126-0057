// Tunables for Ridgeline Courier: one valley, six rings, one dirt strip.
// Units are metres, seconds and radians; speeds are m/s.
export const STEP = 1 / 60;
export const VIEW = { width: 1280, height: 800, fov: 1.22 }; // ~70 deg vertical
export const WORLD = {
  minX: -2000, maxX: 2000,
  minZ: -400, maxZ: 3600,
  valleyHalf: 340, // the flat valley floor around x = 0
  ridgeDistance: 1600, // where the horizon ridge is sampled
};
export const RUNWAY = {
  x: 0, z0: 2750, z1: 3250, halfWidth: 18,
  heading: 0, // aligned north, +z
  name: 'Pinefield Strip',
};
export const RINGS = [
  { x: -40, y: 110, z: 420 },
  { x: 90, y: 130, z: 820 },
  { x: -110, y: 120, z: 1220 },
  { x: 60, y: 150, z: 1620 },
  { x: -70, y: 130, z: 2020 },
  { x: -30, y: 90, z: 2320 },
];
export const RING_RADIUS = 18;
export const PLANE = {
  startX: 0, startY: 120, startZ: -120, startHeading: 0,
  minSpeed: 26, cruiseSpeed: 62, maxSpeed: 95,
  climbRate: 0.9, // pitch authority, rad/s
  rollRate: 1.7, maxRoll: 1.05, maxPitch: 0.55,
  turnRate: 0.55, // heading change per second at full bank
  fuel: 100, fuelDrain: 0.55, // per second at full throttle
  stallSpeed: 30,
};
export const SCORE = { ring: 100, landing: 500, timeBonus: 5 };
export const BEST_KEY = 'ridgeline-courier-best';
