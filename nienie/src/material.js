"use strict";
// World units span the 400-wide pouch. All material coordinates survive release.
const $ = (s) => document.querySelector(s);
let canvas = $("canvas"),
  ctx,
  renderer;
const HZ = 120,
  STEP = 1000 / HZ;
let simTime = 0,
  seed = 1,
  initialSeed = 1;
function random01() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, u) => a + (b - a) * u;
const range = (a, b) => mix(a, b, random01());
const tau = 2 * Math.PI,
  cx = 198,
  cy = 194,
  radius = 86;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const center = { x: cx, y: cy };
const hands = new Map();
let cells, solidVertices, limbs, chips, releasedFilm, pair, grips, legVertices;
let splitCount, folds, brokenAt, rebound, dirty;
const filling = () => (brokenAt === null ? legVertices : solidVertices);
const loose = () =>
  brokenAt === null
    ? [...legVertices, ...chips, ...limbs]
    : [...cells, ...solidVertices, ...chips, ...limbs];
const hardParts = () =>
  brokenAt === null ? [...chips, ...limbs] : [...cells, ...chips, ...limbs];
const physical = (x, y, kind) => ({
  x,
  y,
  kind,
  dent: 0,
  ridge: 0,
  ox: x,
  oy: y,
  angle: 0,
  spin: range(-1, 1),
});

// Jittered Voronoi tiles store the cut surface in texture space. Neighbours
// that separate under load expose this edge, never stretching the shell.
function makeShell() {
  const seeds = [];
  for (let j = -5; j <= 5; j++)
    for (let i = -5; i <= 5; i++) {
      const x = cx + 19 * (i + range(-0.43, 0.43)),
        y = cy + 19 * (j + range(-0.43, 0.43));
      if (Math.hypot(x - cx, y - cy) < radius + 5)
        seeds.push(physical(x, y, "shell"));
    }
  for (const a of seeds) {
    let poly = [
      [cx - 94, cy - 94],
      [cx + 94, cy - 94],
      [cx + 94, cy + 94],
      [cx - 94, cy + 94],
    ];
    for (const b of seeds) {
      if (a === b) continue;
      const nx = b.x - a.x,
        ny = b.y - a.y,
        mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2;
      const side = ([x, y]) => (x - mx) * nx + (y - my) * ny;
      const next = [];
      for (let i = 0; i < poly.length; i++) {
        let v = poly[i],
          w = poly[(i + 1) % poly.length],
          s = side(v),
          e = side(w);
        if (s <= 0) next.push(v);
        if (s > 0 !== e > 0)
          next.push([
            mix(v[0], w[0], s / (s - e)),
            mix(v[1], w[1], s / (s - e)),
          ]);
      }
      poly = next;
    }
    // Clip the 3D shell mesh to the curved rim in texture coordinates.
    for (let j = 0; j < 48; j++) {
      const nx = Math.cos((j * tau) / 48) / 86,
        ny = Math.sin((j * tau) / 48) / 89;
      const next = [];
      for (let k = 0; k < poly.length; k++) {
        const v = poly[k],
          w = poly[(k + 1) % poly.length];
        const s = (v[0] - cx) * nx + (v[1] - cy) * ny - 1,
          e = (w[0] - cx) * nx + (w[1] - cy) * ny - 1;
        if (s <= 0) next.push(v);
        if (s > 0 !== e > 0)
          next.push([
            mix(v[0], w[0], s / (s - e)),
            mix(v[1], w[1], s / (s - e)),
          ]);
      }
      poly = next;
    }
    a.vertices = poly;
    a.tilt = 0;
    a.sink = 0;
    a.eye = [
      { x: 175, y: 109 },
      { x: 222, y: 109 },
    ].some((p) => distance(p, a) < 12);
    a.scale = 1;
    a.flip = !a.eye && random01() < 0.22;
    a.dead = false;
    a.depth = random01();
  }
  return seeds.filter((a) => a.vertices.length >= 3);
}
function init(value) {
  initialSeed = seed = value ?? Math.floor(Math.random() * 4294967296);
  simTime = performance.now();
  resetInputs();
  motion = 0;
  hands.clear();
  pair = null;
  grips = [];
  legVertices = [];
  chips = [];
  blocks = [];
  seams = { edges: [] };
  releasedFilm = [];
  solidVertices = [];
  cells = makeShell();
  limbs = legSprites.map(({ x, y, texture, hand, mesh, index, samples }) => ({
    ...physical(x, y, "limb"),
    texture,
    mesh,
    index,
    samples,
    pivotX: 0,
    pivotY: 0,
    hand,
  }));
  bodySolid = makeSolid(cx, cy, 80, 79);
  // Keep the eyes attached to soft material when the brittle top layer detaches.
  for (const target of [
    { x: 175, y: 115 },
    { x: 222, y: 115 },
  ]) {
    const anchor = solidVertices.reduce((a, b) =>
      distance(a, target) < distance(b, target) ? a : b,
    );
    anchor.eye = true;
  }
  brokenAt = null;
  resetRoe();
  splitCount = folds = 0;
  rebound = 0;
  dirty = true;
  if (!renderer) prepareFragments();
  updateTip();
  wake();
}
function burstTile(a, x, y, force) {
  if (a.dead) return;
  a.dead = true;
  const t = Math.atan2(a.y - y, a.x - x) + range(-0.75, 0.75);
  const travel = range(4.4, 9.6) * force;
  const hop = range(1.35, 3.25);
  a.scale = a.eye ? 0.87 : range(0.57, 0.98);
  a.texture = a.fragment;
  a.baked = true;
  a.restTilt = a.spin * 0.52;
  const kick = travel * (1.23 - 0.4 * a.scale);
  breakImpulse(
    a,
    Math.cos(t) * kick,
    Math.sin(t) * kick,
    force > 0.5 ? hop * force : 0,
  );
  a.sink = a.eye ? 0.4 : range(0.27, 0.9);
  a.embedded = a.sink > 0.41;
  if (chips.length < 128) {
    const c = physical(a.x, a.y, "crumb");
    c.r = range(0.9, 4.2);
    c.tint = range(0, 1);
    c.owner = a.owner;
    c.weight = (a.weight || 0) * 0.57;
    const bearing = t + range(-0.55, 0.55);
    const scatter = kick * range(1.05, 1.44);
    const bounce = range(1.9, 4);
    breakImpulse(
      c,
      Math.cos(bearing) * scatter,
      Math.sin(bearing) * scatter,
      force > 0.5 ? bounce * force : 0,
    );
    chips.push(c);
  }
}
function smash(p, force = 1) {
  const first = brokenAt === null;
  if (first) {
    brokenAt = simTime;
  }
  let n = 0;
  for (const a of cells) {
    let d = distance(p, a);
    let theta = Math.atan2(a.y - p.y, a.x - p.x);
    if (
      !a.dead &&
      d < (first ? 58 : 35) + 16 * Math.sin(5 * theta) + range(-11, 10)
    ) {
      burstTile(a, p.x, p.y, first ? force : Math.min(force, 0.34));
      n++;
    }
  }
  ventRoe(p, first);
  pressDough(p);
  if (first) {
    // A crushed yolk patch and its orange rim travel with the pressed skin.
    for (const q of bodySolid.vertices) {
      const edge = clamp(1 - distance(q, p) / 51);
      q.glaze = clamp(q.glaze + 0.68 * edge);
    }
  }
  if (n && first) {
    // Fractures run from the pressure point along several irregular seams.
    makeCracks(p);
  }
  motion = 640;
  fx(n ? "crack" : "squish", 1);
  dirty = true;
  wake();
  updateTip();
}

function clampPoint(p) {
  const xPad = p.kind === "limb" ? 41 : 23;
  const yPad = p.kind === "limb" ? 46 : 30;
  p.x = clamp(p.x, xPad, 400 - xPad);
  p.y = clamp(p.y, yPad, 400 - yPad);
}

// Reassign ownership only at contact or when the fingers have come together.
// A pair takes opposite sides. One pad grabs the local material under it.
function grab(points) {
  releasedFilm = [];
  rebound = 0;
  rememberDough();
  for (const p of hardParts())
    if (isShard(p)) {
      p.strainX = p.strainY = 0;
      if (p.impact && points.some((q) => distance(p, q) < 30)) seatShard(p);
    }
  pressDough(...points);
  grips = points.map((p) => ({ x: p.x, y: p.y, shearX: 0, shearY: 0 }));
  pair = null;
  if (points.length === 1) {
    gripLocal(grips[0]);
    return;
  }
  catchPair();
  const [a, b] = points,
    d = distance(a, b);
  pair = {
    start: d,
    peak: d,
    work: 0,
    yielded: false,
    gather: false,
    fractured: false,
    opened: false,
    trapped:
      brokenAt !== null &&
      points.every((q) => bodySolid.vertices.some((p) => distance(q, p) < 32)),
  };
  if (pair.trapped && d > 100 && bodySolid.cut) {
    pair.opened = true;
  }
  for (const p of hardParts()) {
    const d0 = distance(p, points[0]),
      d1 = distance(p, points[1]);
    const d = Math.min(d0, d1);
    p.owner = d0 < d1 ? 0 : 1;
    const limb = p.kind === "limb";
    if (limb) {
      p.weight = p.sections
        ? 0
        : clamp(1 - d / 213) * 0.21 + clamp(1 - d / 82) * 0.61;
    } else {
      p.weight = clamp((177 - d) / 92);
      p.weight *=
        p.kind === "crumb"
          ? range(0.15, 0.96)
          : p.dead && !p.eye
            ? range(0.67, 1)
            : 1;
    }
    p.stretch = 0.67;
  }
}

// The shell cracks along the pinch direction. The filling tears only after a wider pull.
function startTear(a, b) {
  const d = Math.max(distance(a, b), 1),
    ux = (b.x - a.x) / d,
    uy = (b.y - a.y) / d;
  const mx = (a.x + b.x) / 2,
    my = (a.y + b.y) / 2;
  for (const p of hardParts()) {
    const along = (p.x - mx) * ux + (p.y - my) * uy;
    const lateral = -(p.x - mx) * uy + (p.y - my) * ux;
    const side =
      along +
      13 * Math.sin(lateral * 0.077 + folds * 2) +
      6 * Math.sin(lateral * 0.16);
    p.stretch = clamp(
      0.33 +
        0.0056 * Math.abs(along) +
        0.098 * Math.sin(lateral * 0.102 + folds),
      0.24,
      0.83,
    );
    if (p.kind === "shell" || p.kind === "crumb")
      p.stretch = 0.26 + p.stretch * 0.51;
    if (p.weight > 0) p.owner = side < 0 ? 0 : 1;
    if (
      p.kind === "shell" &&
      !p.dead &&
      p.weight > 0.1 &&
      Math.abs(side) < 18 + p.depth * 23
    )
      burstTile(p, mx, my, 0.35);
  }
  pair.opened = true;
  pair.trapped =
    brokenAt !== null &&
    grips.every((g) => bodySolid.vertices.some((p) => distance(g, p) < 43));
  catchPair();
  markRoePull();
  splitCount++;
  fx("squish", 0.63);
  motion = 520;
  updateTip();
}

// Store compression on the material itself. A press displaces the centre
// into a collar. Shearing the patch rolls the collar ahead of the finger.
function imprint(b, x, y, ux, uy, amount) {
  const d = Math.hypot(x, y);
  if (d >= 49) return;
  const radius = clamp(1 - (d * d) / 812);
  const center = radius * radius * (3 - 2 * radius);
  const depth = clamp(1 - Math.abs(d - 29) / 19);
  const edge = depth * depth * (3 - 2 * depth);
  const front = clamp((x * ux + y * uy) / Math.max(d, 1));
  b.dent = mix(b.dent, center, amount);
  b.ridge = mix(b.ridge, edge * (0.52 + 0.48 * front), amount);
}
function pressDough(first, second) {
  for (const b of filling()) {
    const p =
      second && distance(b, second) < distance(b, first) ? second : first;
    imprint(b, b.x - p.x, b.y - p.y, 0, 0, 1);
  }
  motion = Math.max(motion, 70);
  dirty = true;
}
function fold() {
  foldRoe();
  folds++;
  if (pair.trapped) {
    bodySolid.cut = false;
    pair.work = 0;
    pair.yielded = false;
    pair.gather = false;
    pair.fractured = false;
    rememberDough();
    catchPair();
  }
  pair.opened = false;
  pair.peak = pair.start = distance(...grips);
  motion = 320;
  fx("squish", 1);
  updateTip();
}

// Film tension builds over the first few units of each stroke. Reversal
// unloads the old crease first. Only motion under pressure can move dough:
// no positional target, delayed chase, or stored velocity after the pad leaves.
function shearFilm(g, dx, dy, speed) {
  const d = Math.hypot(dx, dy);
  if (d < 0.00001) return 0;
  const ux = dx / d,
    uy = dy / d;
  const k = 1 - Math.exp(-d / 6.5);
  g.shearX = mix(g.shearX, ux, k);
  g.shearY = mix(g.shearY, uy, k);
  g.sliding = true;
  const load = clamp(g.shearX * ux + g.shearY * uy);
  // speed is displacement per 120 Hz tick, before spatial subdivision.
  const grip = 1 / (1 + (speed * speed) / 12);
  return (0.24 + 0.76 * load) * (0.37 + 0.43 * grip);
}
function gripLocal(g) {
  g.onLeg =
    brokenAt === null ||
    (legVertices.some((p) => distance(g, p) < 15) &&
      !solidContains(bodySolid, g));
  catchPatch(g);
  for (const p of loose()) {
    p.owner = 0;
    p.grabOriginX = p.x;
    p.grabOriginY = p.y;
    p.weight = 0;
  }
}
function pullLocal(material, g, dx, dy, speed) {
  const s = Math.hypot(dx, dy);
  if (s < 0.00001) return;
  const transfer =
    (0.2 + 0.78 * shearFilm(g, dx, dy, speed)) *
    (g.onLeg ? (brokenAt === null ? 0.81 : 1) : 1);
  const lag = Math.hypot(g.x - g.padX, g.y - g.padY);
  g.hold = Math.min(g.hold ?? 1, clamp((48 - lag) / 25));
  const mx = g.padX + 0.5 * dx * transfer,
    my = g.padY + 0.5 * dy * transfer;
  rubSolids(g, dx * transfer, dy * transfer, false);
  for (const p of material) {
    if (p.kind === "limb") continue;
    if (p.kind === "shell" && !p.dead) {
      // A moving pad can reach an intact edge after leaving the first hole.
      if (brokenAt === null || Math.hypot(p.x - g.x, p.y - g.y) > 29) continue;
      burstTile(p, mx, my, 0.1);
    }
    const x = p.x - mx,
      y = p.y - my;
    queueShard(
      p,
      x,
      y,
      dx * transfer,
      dy * transfer,
      (p.grip || 0) * g.hold,
      false,
    );
  }
  g.x += dx;
  g.y += dy;
  g.padX += dx * transfer;
  g.padY += dy * transfer;
  // Once the film slips free, stroke the next patch without chasing the finger.
  const slip = Math.hypot(g.x - g.padX, g.y - g.padY);
  if (slip > 46) {
    g.hold = 0;
    g.padX = g.x + ((g.padX - g.x) * 46) / slip;
    g.padY = g.y + ((g.padY - g.y) * 46) / slip;
  }
}
function drag(points) {
  if (!grips.length || grips.length !== points.length) return;
  const delta = points.map((p, i) => ({
    x: p.x - grips[i].x,
    y: p.y - grips[i].y,
  }));
  const span = Math.max(...delta.map((v) => Math.hypot(v.x, v.y)));
  if (span < 0.01) return;
  kneadRoe(points, delta);
  const steps = Math.ceil(span / 7);
  let material = hardParts();
  // A coalesced input can cross an entire thin leg in a single event.
  function crossLegs() {
    for (const g of grips) {
      // Let a stroke starting on a leg enter the lid through its near edge.
      if (brokenAt === null && !pair && g.onLeg && distance(g, center) < 70) {
        smash(g, 0.44);
        material = hardParts();
      } else if (rollOverLeg(g)) material = hardParts();
    }
  }
  if (!pair) {
    for (let i = 0; i < steps; i++) {
      pullLocal(
        material,
        grips[0],
        delta[0].x / steps,
        delta[0].y / steps,
        span,
      );
      crossLegs();
    }
    dirty = true;
    motion = Math.max(motion, 280);
    return;
  }
  // Opposing fingers trap more material than two pads sliding together.
  const speeds = delta.map((v) => Math.hypot(v.x, v.y));
  const opposition = clamp(
    Math.hypot(delta[0].x - delta[1].x, delta[0].y - delta[1].y) /
      (speeds[0] + speeds[1]),
  );
  for (let k = 0; k < steps; k++) {
    const prevSpan = distance(...grips);
    for (let i = 0; i < grips.length; i++) {
      const slide = shearFilm(
        grips[i],
        delta[i].x / steps,
        delta[i].y / steps,
        speeds[i],
      );
      grips[i].traction = mix(slide * 0.73, 0.48 + 0.42 * slide, opposition);
      rubSolids(
        grips[i],
        (delta[i].x / steps) * grips[i].traction,
        (delta[i].y / steps) * grips[i].traction,
        true,
      );
      grips[i].x += delta[i].x / steps;
      grips[i].y += delta[i].y / steps;
    }
    crossLegs();
    if (pair) {
      const d = distance(...grips);
      pair.peak = Math.max(d, pair.peak);
      pair.start = Math.min(pair.start, d);
      if (!pair.opened && d > prevSpan && d > Math.max(62, pair.start + 8))
        startTear(...grips);
      pullSolid(
        d,
        (d - prevSpan) * 0.5 * (grips[0].traction + grips[1].traction),
      );
      if (
        pair.opened &&
        (pair.peak > 92 || bodySolid.cut) &&
        d < 65 &&
        d < prevSpan
      )
        fold();
    }
    for (const p of material) {
      if (isShard(p)) {
        const d0 = distance(p, grips[0]),
          d1 = distance(p, grips[1]);
        const id = d0 < d1 ? 0 : 1;
        const g = grips[id],
          v = delta[id];
        if (v.x || v.y)
          queueShard(
            p,
            p.x - g.x,
            p.y - g.y,
            (v.x / steps) * g.traction,
            (v.y / steps) * g.traction,
            0,
            true,
          );
        continue;
      }
      const g = grips[p.owner],
        v = delta[p.owner];
      if (!p.weight || !g || p.sections) continue;
      const dx = (v.x / steps) * g.traction,
        dy = (v.y / steps) * g.traction,
        s = Math.hypot(dx, dy);
      if (!s) continue;
      const limb = p.kind === "limb";
      const speed = pair?.opened ? (p.stretch ?? 0.64) : 0.91;
      let w = p.weight * (limb ? 1 : speed);
      const dist = distance(g, p);
      if (pair?.opened && pair.peak - distance(...grips) > 9) {
        if (limb) w *= 0.76;
        else w *= 0.73;
      }
      const reach = clamp((165 - dist) / 93);
      if (!reach) continue;
      w *= reach;
      {
        const twist =
          ((p.x - g.x) * dy - (p.y - g.y) * dx) / Math.max(42, dist);
        p.angle +=
          w *
          (twist * (limb ? 0.003 : 0.009) +
            s * p.spin * (limb ? 0.004 : 0.008));
      }
      p.x += dx * w;
      p.y += dy * w;
      if (!limb && p.weight > 0.1) {
        const toward =
          clamp((dist - 21) / 100) * 0.00055 * s * p.weight * reach;
        p.x += (g.x - p.x) * toward;
        p.y += (g.y - p.y) * toward;
      }
      if (
        p.kind === "shell" &&
        !p.dead &&
        Math.hypot(p.x - p.ox, p.y - p.oy) > 25 + 32 * p.depth
      ) {
        burstTile(p, g.x, g.y, 0.13);
      }
      clampPoint(p);
    }
  }
  motion = Math.max(motion, 250);
  dirty = true;
}
let motion = 0;
function advance() {
  const dt = STEP;
  let active = motion > 0;
  motion = Math.max(0, motion - dt);
  for (const g of grips.length ? grips : releasedFilm) {
    if (!g.sliding) {
      const decay = Math.exp(-dt / 51);
      g.shearX *= decay;
      g.shearY *= decay;
    }
    g.sliding = false;
  }
  const pieces = hardParts();
  for (const p of pieces)
    if (p.impact) {
      advanceImpact(p, dt);
      active = true;
    }
  if (rebound > 0) {
    const k = 1 - Math.exp(-dt / 182);
    for (const p of filling()) {
      if (p.grabDent === undefined) continue;
      // Ease out just the elastic part of the most recent thumbprint.
      p.dent = mix(p.dent, p.grabDent, 0.17 * k);
      p.ridge = mix(p.ridge, p.grabRidge, 0.14 * k);
    }
    rebound = Math.max(0, rebound - dt);
    active = true;
  }
  if (active) {
    carriedMass.fill(0);
    carriedX.fill(0);
    carriedY.fill(0);
    solve();
    for (const p of pieces) if (isShard(p)) settleShard(p);
    dirty = true;
  }
  return active;
}
function release() {
  if (roe.strings.length) roe.life = Math.max(roe.life, 420);
  if (grips.length) {
    for (const p of filling()) p.grip = 0;
    releasedFilm = grips.map(({ x, y, shearX, shearY }) => ({
      x,
      y,
      shearX,
      shearY,
    }));
    rebound = 420;
  }
  pair = null;
  grips = [];
  updateTip();
  wake();
}
