// Tiny synthesized sounds: wind, steps, steel. No audio files.
let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { ctx = null; }
  }
  if (ctx && ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type = "sine", gain = 0.05, slide = 0) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur);
}

export const sfx = {
  step: () => tone(140, 0.05, "triangle", 0.015),
  pickup: () => { tone(660, 0.09, "sine", 0.04); setTimeout(() => tone(990, 0.12, "sine", 0.04), 70); },
  hit: () => tone(220, 0.12, "square", 0.035, -120),
  hurt: () => tone(160, 0.18, "sawtooth", 0.04, -70),
  clue: () => { tone(523, 0.16, "sine", 0.04); setTimeout(() => tone(784, 0.22, "sine", 0.04), 120); },
  storm: () => tone(90, 0.9, "sawtooth", 0.03, 60),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, "sine", 0.05), i * 140)),
  death: () => tone(320, 1.1, "triangle", 0.05, -240),
  toggleMute() { muted = !muted; return muted; },
};
