// Synthesised sound, no audio files: an engine hum that follows the throttle,
// wind that rises with speed, and a chime, a thud and a touchdown bump.
// Nothing starts until the player presses a key or clicks (browser autoplay rule).
export function createAudio() {
  let ctx = null, engine = null, engineGain = null, engineFilter = null;
  let wind = null, windGain = null, windFilter = null;
  let muted = false;
  let started = false;

  function start() {
    if (started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 62;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(engineFilter).connect(engineGain).connect(ctx.destination);
      engine.start();

      const length = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      wind = ctx.createBufferSource();
      wind.buffer = buffer;
      wind.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 500;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      wind.connect(windFilter).connect(windGain).connect(ctx.destination);
      wind.start();
      started = true;
    } catch {
      // No audio device: the game plays silent.
      ctx = null;
    }
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime + when);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    start,
    /** Call every frame: throttle 0..1, speed m/s, flying boolean. */
    update(throttle, speed, flying) {
      if (!ctx) return;
      const on = !muted && flying;
      engineGain.gain.setTargetAtTime(on ? 0.05 + throttle * 0.06 : 0, ctx.currentTime, 0.1);
      engine.frequency.setTargetAtTime(52 + throttle * 68 + speed * 0.25, ctx.currentTime, 0.1);
      engineFilter.frequency.setTargetAtTime(240 + throttle * 700, ctx.currentTime, 0.1);
      windGain.gain.setTargetAtTime(on ? Math.min(0.12, speed * 0.0016) : 0, ctx.currentTime, 0.15);
      windFilter.frequency.setTargetAtTime(380 + speed * 9, ctx.currentTime, 0.15);
    },
    ring() { tone(880, 0.5, 'sine', 0.16); tone(1318, 0.6, 'sine', 0.12, 0.09); },
    land() { tone(196, 0.35, 'triangle', 0.2); tone(294, 0.5, 'triangle', 0.16, 0.1); },
    crash() { tone(70, 0.7, 'sawtooth', 0.22); tone(48, 0.9, 'square', 0.14, 0.08); },
    click() { tone(660, 0.08, 'sine', 0.1); },
    toggleMute() { muted = !muted; return muted; },
  };
}
