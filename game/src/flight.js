// Arcade flight model for the Kestrel bush plane: throttle sets speed, pitch
// sets climb, bank turns the nose. Events report rings, landings and crashes.
import { STEP, PLANE, RINGS, RING_RADIUS, RUNWAY, SCORE, WORLD } from './config.js';
import { heightAt } from './terrain.js';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_LANDED = 2;
export const EVENT_CRASH = 4;
export const EVENT_FUEL_EMPTY = 8;
export const EVENT_STALL = 16;

export function createFlight() {
  return {
    x: PLANE.startX, y: PLANE.startY, z: PLANE.startZ,
    heading: PLANE.startHeading, pitch: 0, roll: 0,
    speed: PLANE.cruiseSpeed, throttle: 0.62,
    fuel: PLANE.fuel, score: 0, rings: 0, time: 0,
    landed: false, crashed: false, stalled: false,
    ringFlash: 0, message: '', messageTime: 0,
    nextRing: 0, passedRings: new Array(RINGS.length).fill(false),
    verticalSpeed: 0, groundSpeed: PLANE.cruiseSpeed,
  };
}

export function resetFlight(state) {
  Object.assign(state, createFlight());
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** Current ring target, or null once all six are flown. */
export function targetRing(state) {
  return state.nextRing < RINGS.length ? RINGS[state.nextRing] : null;
}

/** Distance from the plane to the current ring centre. */
export function ringDistance(state) {
  const ring = targetRing(state);
  if (!ring) return Infinity;
  const dx = ring.x - state.x, dy = ring.y - state.y, dz = ring.z - state.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function setMessage(state, text) {
  state.message = text;
  state.messageTime = 3.5;
}

/**
 * Advance the flight one fixed step. `input` is { pitch, roll, throttle }
 * with pitch/roll in [-1, 1] and throttle a delta in [-1, 1] per second.
 * Returns an event bitmask.
 */
export function stepFlight(state, input, dt = STEP) {
  if (state.landed || state.crashed) return EVENT_NONE;
  let events = EVENT_NONE;
  state.time += dt;
  if (state.messageTime > 0) state.messageTime -= dt;
  if (state.ringFlash > 0) state.ringFlash -= dt;

  // Throttle and speed: the engine pulls toward its target speed; diving adds
  // speed, climbing bleeds it.
  state.throttle = clamp(state.throttle + input.throttle * dt, 0, 1);
  const engineOut = state.fuel <= 0;
  const targetSpeed = engineOut ? 0 : PLANE.minSpeed + state.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
  state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 0.7);
  state.speed -= Math.sin(state.pitch) * 14 * dt; // climb costs speed
  state.speed = clamp(state.speed, 0, PLANE.maxSpeed + 12);

  // Fuel burns with throttle; empty tank means gliding on the wind.
  if (!engineOut) {
    state.fuel = Math.max(0, state.fuel - PLANE.fuelDrain * (0.25 + state.throttle) * dt);
    if (state.fuel <= 0) { events |= EVENT_FUEL_EMPTY; setMessage(state, 'FUEL EMPTY — gliding! Find the strip!'); }
  }

  // Pitch and roll answer the stick; bank turns the nose.
  state.pitch = clamp(state.pitch + input.pitch * PLANE.climbRate * dt, -PLANE.maxPitch, PLANE.maxPitch);
  state.roll = clamp(state.roll + input.roll * PLANE.rollRate * dt, -PLANE.maxRoll, PLANE.maxRoll);
  // Banking right (positive roll) turns the nose right: heading grows.
  state.heading += Math.sin(state.roll) * PLANE.turnRate * (state.speed / PLANE.cruiseSpeed) * dt;

  // Stall: too slow and the nose drops on its own.
  state.stalled = state.speed < PLANE.stallSpeed;
  if (state.stalled) {
    state.pitch = Math.max(state.pitch - 0.5 * dt, -0.35);
    if (Math.random() < dt * 0.5) events |= EVENT_STALL;
  }

  const cosPitch = Math.cos(state.pitch);
  const vx = Math.sin(state.heading) * state.speed * cosPitch;
  const vz = Math.cos(state.heading) * state.speed * cosPitch;
  const vy = state.speed * Math.sin(state.pitch);
  state.x += vx * dt;
  state.z += vz * dt;
  state.y += vy * dt;
  state.verticalSpeed = vy;
  state.groundSpeed = Math.hypot(vx, vz);
  // A light valley crosswind pushes the plane sideways.
  state.x += 1.6 * dt;

  // Ring pass: close to the centre while crossing its plane.
  const ring = targetRing(state);
  if (ring) {
    const dx = state.x - ring.x, dy = state.y - ring.y, dz = state.z - ring.z;
    if (Math.sqrt(dx * dx + dy * dy + dz * dz) < RING_RADIUS) {
      state.passedRings[state.nextRing] = true;
      state.nextRing += 1;
      state.rings += 1;
      state.score += SCORE.ring;
      state.ringFlash = 1.2;
      events |= EVENT_RING;
      setMessage(state, state.nextRing >= RINGS.length
        ? 'ALL RINGS FLOWN — land on Pinefield Strip!'
        : `RING ${state.rings} OF ${RINGS.length} — nice flying!`);
    }
  }

  // Ground contact.
  const ground = heightAt(state.x, state.z);
  const agl = state.y - ground;
  if (agl <= 0) {
    const onRunway = Math.abs(state.x - RUNWAY.x) < RUNWAY.halfWidth - 2
      && state.z > RUNWAY.z0 && state.z < RUNWAY.z1;
    const gentle = Math.abs(state.verticalSpeed) < 7 && state.speed < 65
      && Math.abs(state.roll) < 0.4 && Math.abs(state.pitch) < 0.25;
    if (onRunway && gentle) {
      state.landed = true;
      state.y = ground;
      state.score += SCORE.landing + Math.max(0, Math.round((300 - state.time) * SCORE.timeBonus / 10));
      events |= EVENT_LANDED;
      setMessage(state, 'TOUCHDOWN — welcome to Pinefield!');
    } else {
      state.crashed = true;
      state.y = ground;
      events |= EVENT_CRASH;
      setMessage(state, onRunway ? 'Too hard on the strip — the Kestrel is bent.'
        : 'Terrain! The Kestrel is down.');
    }
  }

  // Out of the valley: turn back, the mountains are not a landing spot.
  if (state.x < WORLD.minX + 40 || state.x > WORLD.maxX - 40
    || state.z < WORLD.minZ + 40 || state.z > WORLD.maxZ - 40) {
    setMessage(state, 'Turn back — the valley ends here.');
    state.heading += Math.PI * dt * 0.4;
  }
  return events;
}

/** Height above the ground under the plane, in metres. */
export function altitudeAgl(state) {
  return Math.max(0, state.y - heightAt(state.x, state.z));
}
