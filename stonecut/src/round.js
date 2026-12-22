import { randomSource } from "./stone.js";

export const firstStone = { seed: 701, level: 1, deep: false };
export function prospects(stone) {
  const rng = randomSource(stone.seed ^ 0x31ab92);
  return [false, true].map((deep) => ({
    level: stone.level + 1,
    deep,
    seed: Math.floor(rng() * 2147483646) + 1,
  }));
}
export function blankRound(stone) {
  return { stone, history: [], tray: [] };
}
export const tone = (stone) =>
  stone.level === 1 ? [1, 1, 1] : stone.deep ? [0.81, 0.89, 1.05] : [1.1, 1.02, 0.92];

// Four stones compete for three seats. The primary inclusion is selected at
// first contact, before the first cut. All four stay put thereafter.
export function deposits(stone, origin = { x: 0, y: 0 }) {
  const { level, seed, deep } = stone,
    rng = randomSource(seed ^ 0x911f3);
  const primary = level === 1 ? 5 : level % 5 === 0 ? 5 : Math.floor(rng() * 5);
  const secondary = (primary + 1 + Math.floor(rng() * 5)) % 6;
  const third = (secondary + 1) % 6 === primary ? (secondary + 2) % 6 : (secondary + 1) % 6;
  const colors =
    level === 1
      ? [5, 4, 5, 2]
      : [primary, secondary, primary, deep || level % 3 === 0 ? primary : third];
  if (level > 1)
    for (let i = 3; i > 1; i--) {
      const j = 1 + Math.floor(rng() * i);
      [colors[i], colors[j]] = [colors[j], colors[i]];
    }
  const points = [{ x: origin.x, y: origin.y }];
  // Keep enough material between inclusions for distinct pockets, including
  // when a player opens away from the suggested central fracture.
  const phase = level === 1 ? 0.48 : rng() * Math.PI * 2;
  for (let i = 0; i < 3; i++) {
    const base = phase + (i * 2 * Math.PI) / 3;
    let best = -Infinity,
      p;
    for (let j = 0; j < 36; j++) {
      const a = base + (j * Math.PI) / 18;
      const x = 0.78 * Math.cos(a),
        y = 0.68 * Math.sin(a);
      const gap = Math.min(...points.map((q) => Math.hypot(x - q.x, y - q.y)));
      const score = Math.min(0.678, gap) + 0.045 * Math.cos(a - base);
      if (score > best) {
        best = score;
        p = { x, y };
      }
    }
    points.push(p);
  }
  return points.map(({ x, y }, i) => {
    const size =
      level === 1 ? [0.28, 0.285, 0.214, 0.315][i] : 0.212 + 0.075 * rng() + (deep ? 0.036 : 0);
    return {
      x,
      y,
      index: colors[i],
      size,
      angle: rng() * 0.87 - 0.43,
      depth: i === 0 ? 0.275 : (deep ? 0.55 : 0.36) + rng() * 0.13,
      weight:
        Math.round((size / 0.259) ** 3 * 100 * (deep ? 1.25 : 1) * (1 + 0.06 * (level - 1))) / 100,
    };
  });
}
export function strikeProfile(strokes, opening, run) {
  if (opening) return { radius: 0.32, depth: 0.345 };
  const growth = 1 - 1.01 ** -strokes;
  const force = Math.min(1, run / 3);
  return {
    radius: 0.242 + 0.052 * force + 0.048 * growth,
    depth: 0.214 + 0.082 * force + 0.091 * growth,
  };
}
export function score(items) {
  let total = 0,
    multiplier = 1;
  const counts = new Map();
  for (const { index, price } of items) {
    const n = (counts.get(index) || 0) + 1;
    counts.set(index, n);
    multiplier = Math.max(multiplier, n);
    total += price;
  }
  return { total: total * multiplier, multiplier };
}
