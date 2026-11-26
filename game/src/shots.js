// Screenshot scenes: each plays the real rules forward from a fresh flight
// for a fixed number of steps, steered by a simple autopilot (bank toward the
// next ring, pitch toward its height, throttle for speed, flare onto the
// strip), so the frame is what a short game really looks like and the same
// seed always gives the same frame.
import { STEP, PLANE, RUNWAY } from './config.js';
import { EVENT_CRASH, EVENT_LANDED, stepFlight, targetRing } from './flight.js';
import { heightAt } from './terrain.js';
import { SCREEN_LANDED, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const APPROACH_SECONDS = 46;
const END_LIMIT_SECONDS = 600;

/** Stick that flies toward `target` (a ring, or the runway threshold). */
export function autopilot(state, target, landing) {
  const dx = target.x - state.x;
  const dy = target.y - state.y;
  const dz = target.z - state.z;
  const dist = Math.hypot(dx, dy, dz);
  const wantHeading = Math.atan2(dx, dz);
  let dh = wantHeading - state.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  if (landing && Math.abs(dh) > Math.PI / 2) {
    // Past the aim point: never turn back at low altitude — hold the
    // northerly heading and settle onto the strip instead.
    dh = 0;
  }
  // Bank into the heading error, capped; pitch toward the target height.
  // On final the gains are stiffer: the strip is narrow and the crosswind
  // pushes east, so the centreline has to be held, not wandered onto.
  const rollGain = landing ? 2.0 : 1.4;
  const rollDamp = landing ? 1.0 : 1.2;
  const roll = Math.max(-1, Math.min(1, dh * rollGain - state.roll * rollDamp));
  let wantPitch = Math.max(-0.3, Math.min(0.3, Math.atan2(dy, Math.max(60, Math.hypot(dx, dz))) * 1.2));
  if (landing) {
    // Shallow glide: never steeper than ~7 degrees until the flare.
    wantPitch = Math.max(-0.12, Math.min(0.08, wantPitch));
    // Flare on height above the ground, not distance to the aim point:
    // a flare keyed to the point would hold the plane floating down the
    // whole strip and past its end.
    const agl = state.y - heightAt(state.x, state.z);
    if (agl < 8) wantPitch = -0.05; // settle, don't float
  }
  const pitch = Math.max(-1, Math.min(1, (wantPitch - state.pitch) * 2.5));
  let throttle = 0;
  if (landing) {
    // Glide slope: hold ~50 m/s, ease to ~42 over the threshold.
    const wantSpeed = dist < 160 ? 42 : 50;
    throttle = state.speed < wantSpeed ? 0.5 : -0.6;
  } else {
    throttle = state.speed < PLANE.cruiseSpeed + 6 ? 0.6 : -0.4;
  }
  return { pitch, roll, throttle };
}

/** Fly toward whatever `pickTarget` returns, for `seconds` or until it ends. */
function fly(state, seconds, pickTarget) {
  let events = 0;
  for (let i = 0; i < seconds / STEP; i += 1) {
    const target = pickTarget(state);
    const input = target
      ? autopilot(state, target, target.landing === true)
      : { pitch: 0, roll: 0, throttle: 0 };
    events = stepFlight(state, input, STEP);
    if (events & (EVENT_CRASH | EVENT_LANDED)) break;
  }
  return events;
}

/**
 * Set `flight` to the named scene (start, play, approach or end) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, flight) {
  if (name !== 'play' && name !== 'approach' && name !== 'end') {
    fly(flight, START_SECONDS, () => targetRing(flight));
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    fly(flight, PLAY_SECONDS, () => targetRing(flight));
    return { screen: SCREEN_PLAY, best: flight.score };
  }
  if (name === 'approach') {
    // After the last ring, stay northbound and descend onto the strip:
    // the threshold is only ~130 m past ring 6, so aim mid-strip.
    fly(flight, APPROACH_SECONDS, () => targetRing(flight)
      ?? { x: RUNWAY.x, y: 30, z: RUNWAY.z0 + 250, landing: true });
    return { screen: SCREEN_PLAY, best: flight.score };
  }
  // end: fly the whole route, then land on the strip.
  let events = 0;
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    const ring = targetRing(flight);
    // Aim mid-strip: the glide from ring 6 ends there, not at the threshold.
    const target = ring ?? { x: RUNWAY.x, y: 4, z: RUNWAY.z0 + 250, landing: true };
    events = stepFlight(flight, autopilot(flight, target, !ring), STEP);
    if (events & (EVENT_CRASH | EVENT_LANDED)) break;
  }
  return { screen: flight.landed ? SCREEN_LANDED : SCREEN_OVER, best: flight.score };
}
