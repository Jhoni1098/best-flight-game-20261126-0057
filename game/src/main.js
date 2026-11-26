// Boot and the one loop: input is read every frame, the flight advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over and landed.
//
// ?seed=N fixes the flight's start. ?shot=start|play|approach|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createFlight, resetFlight, stepFlight, EVENT_CRASH, EVENT_LANDED, EVENT_RING } from './flight.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_LANDED, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
void seed; // the valley is fixed; the seed keeps the URL shape stable.

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const flight = createFlight();
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, flight);
  let painted = 0;
  function paint() {
    renderer.draw(flight, scene.screen, scene.best, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetFlight(flight);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.start();
    audio.click();
    announce('Flying. Six rings, then land on Pinefield Strip.');
  }

  function endGame(landed) {
    screen = landed ? SCREEN_LANDED : SCREEN_OVER;
    if (flight.score > best) {
      best = flight.score;
      saveBest(best);
    }
    announce(landed
      ? `Landed. Score ${flight.score}. Best ${best}.`
      : `Crashed. Score ${flight.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.start();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_LANDED) startGame();
      else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Flying.'); }
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Flying.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the Kestrel flies herself down the valley.
      const ring = flight.nextRing < 6
        ? { x: flight.x + Math.sin(flight.heading) * 200, y: 120, z: flight.z + 200 }
        : null;
      void ring;
      stepFlight(flight, { pitch: 0, roll: 0, throttle: 0 }, STEP);
      if (flight.crashed || flight.z > 2200) resetFlight(flight);
      return;
    }
    const events = stepFlight(flight, input.stick(), STEP);
    if (events & EVENT_RING) audio.ring();
    if (events & EVENT_LANDED) { audio.land(); endGame(true); }
    else if (events & EVENT_CRASH) { audio.crash(); endGame(false); }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.update(flight.throttle, flight.speed, screen === SCREEN_PLAY);
    renderer.draw(flight, screen, best, now);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ridgeline Courier. Press Space or click to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
