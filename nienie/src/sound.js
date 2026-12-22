// Short, hand-shaped noise transients. No sample downloads and no pitched
// oscillators. The random stream is independent of shell and dough physics.
let audio,
  output,
  enabled = true,
  soundSeed = 17291;
const voices = new Map(),
  lastHit = new Map();
function soundRandom() {
  soundSeed = (Math.imul(soundSeed, 1664525) + 1013904223) >>> 0;
  return soundSeed / 4294967296;
}
function unlock() {
  if (!enabled) return;
  try {
    if (!audio) {
      audio = new AudioContext({ latencyHint: "interactive" });
      output = audio.createGain();
      output.gain.value = 0.76;
      output.connect(audio.destination);
    }
    if (audio.state === "suspended") audio.resume().catch(() => {});
  } catch {
    audio = null;
  }
}

function makeSound(type) {
  const rand = soundRandom;
  const rate = audio.sampleRate;
  const duration = { crack: 0.26, chip: 0.124, snap: 0.162, squish: 0.105, rub: 0.128 }[type];
  const sample = audio.createBuffer(1, Math.ceil(rate * duration), rate);
  const data = sample.getChannelData(0);
  // A moving band of filtered noise gives each contact a soft body and
  // a little paper-like rasp. Fade both ends to avoid digital clicks.
  function grain(start, duration, lo, hi, level, attack = 0.0004) {
    const a = 1 - Math.exp((-tau * lo) / rate),
      b = 1 - Math.exp((-tau * hi) / rate);
    const first = Math.round(start * rate),
      length = Math.min(data.length - first, Math.round(duration * rate));
    let low = 0,
      high = 0;
    for (let i = 0; i < length; i++) {
      const w = rand() * 2 - 1;
      high += b * (w - high);
      low += a * (w - low);
      const x = i / length,
        env = Math.min(1, i / (rate * attack)) * (1 - x) * (1 - x);
      data[first + i] += (high - low) * env * level;
    }
  }
  // The thin shell and trapped air ring briefly after an impact. The
  // resonances decay independently instead of sweeping the same note.
  function knock(at, freq, decay, level) {
    const start = Math.floor(at * rate);
    const w = (tau * freq) / rate,
      loss = Math.exp(-1 / (decay * rate));
    const k = 2 * loss * Math.cos(w),
      k2 = loss * loss;
    let older = 0,
      prev = level * Math.sin(w);
    const end = Math.min(data.length, start + Math.floor(6 * rate * decay));
    for (let i = start; i < end; i++) {
      data[i] += prev;
      const next = k * prev - k2 * older;
      older = prev;
      prev = next;
    }
  }
  function tick(at, volume, edge) {
    const f = (0.77 + rand() * 0.55) * edge;
    knock(at, 277 * f, 0.0033, volume * 0.7);
    knock(at, 685 * f, 0.0023, volume * 0.59);
    knock(at, 1410 * f, 0.0016, volume * 0.49);
    grain(at, 0.008 + rand() * 0.013, 760, 2900 + rand() * 3800, volume * 1.26, 0.0001);
  }
  if (type === "crack" || type === "chip") {
    const big = type === "crack";
    grain(0, big ? 0.116 : 0.055, 80, 540, 0.92, 0.0016);
    knock(0, 132 + rand() * 64, 0.009, 0.37);
    const count = big ? 12 : 5;
    for (let i = 0; i < count; i++) {
      const u = i / count,
        at = (big ? 0.213 : 0.104) * (u + rand() * 0.04) ** 1.25;
      const volume = (i === 0 ? 1.06 : 0.3 + 0.64 * rand()) * (1 - 0.58 * u);
      tick(at, volume, 0.95);
      if (rand() < 0.6) tick(at + 0.004 + rand() * 0.009, volume * 0.45, 1.39);
      grain(at, 0.036, 153, 1700, 0.94 * volume);
    }
  } else {
    const peel = type === "snap",
      rub = type === "rub";
    const onset = rub ? rand() * 0.014 : 0;
    grain(onset, duration * 0.66, 86, 625, 0.59, 0.005);
    const taps = rub ? 3 + Math.floor(3 * rand()) : peel ? 6 : 2;
    for (let i = 0; i < taps; i++) {
      const at = onset + rand() * 0.071;
      const level = 0.12 + 0.5 * rand() ** 2;
      tick(at, level, rub ? 0.66 : 0.43);
      grain(at, 0.014 + rand() * 0.022, 214, 1480, level * 1.56);
    }
    if (peel) {
      tick(0.049, 0.94, 1.15);
      knock(0.057, 198, 0.008, 0.43);
    } else if (!rub) knock(0.002, 167 + rand() * 77, 0.007, 0.35);
  }
  // The bag softens the top end of each snap.
  const cutoff = 1 - Math.exp((-tau * (type === "rub" ? 3650 : 5650)) / rate);
  for (let i = 1; i < data.length; i++) data[i] = data[i - 1] + cutoff * (data[i] - data[i - 1]);
  let peak = 0.01;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  for (let i = 0; i < data.length; i++) data[i] /= peak;
  return sample;
}

function fx(type, intensity) {
  const hard = type === "crack" || type === "chip";
  if (hard || type === "snap") {
    try {
      if (window.dy?.vibrateShort) window.dy.vibrateShort({});
      else navigator.vibrate?.(type === "crack" ? [15, 17, 9] : 7);
    } catch {}
  }
  if (!enabled || !audio || !output) return;
  const now = audio.currentTime;
  const gap = type === "chip" ? 0.052 : type === "rub" ? 0.043 : 0.07;
  if (now - (lastHit.get(type) ?? -1) < gap) return;
  lastHit.set(type, now);
  // Cache a small pool only for sounds that have actually been played.
  const variant = Math.floor(soundRandom() * (type === "rub" ? 12 : 5)),
    key = type + variant;
  if (!voices.has(key)) voices.set(key, makeSound(type));
  const source = audio.createBufferSource(),
    gain = audio.createGain();
  source.buffer = voices.get(key);
  source.playbackRate.value = 0.88 + 0.22 * soundRandom() + (type === "rub" ? 0.13 * intensity : 0);
  gain.gain.value =
    intensity * { crack: 0.72, chip: 0.65, rub: 0.34, snap: 0.64, squish: 0.47 }[type];
  source.connect(gain).connect(output);
  source.start(now);
}
let rubbedDistance = 0,
  lastRub = -1;
function rubSound(step) {
  if (!enabled || !audio || step < 0.04) return;
  const t = audio.currentTime;
  if (t - lastRub > 0.145) rubbedDistance = 0;
  rubbedDistance += Math.min(8, step);
  lastRub = t;
  if (rubbedDistance < 6) return;
  rubbedDistance = 0;
  fx("rub", (0.31 + 0.67 * clamp(step / 2.6)) * (0.67 + 0.46 * soundRandom()));
}
function muteEffects() {
  if (!output || !audio) return;
  output.gain.setTargetAtTime(enabled ? 0.76 : 0, audio.currentTime, 0.007);
}
