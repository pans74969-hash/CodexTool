// Finite filling. Each drop rides a dough point, with slip relative to that point.
// The fluid has its own clock and random sequence so shell fractures stay reproducible.
const roe = { drops: [], vents: [], strings: [], budget: 0, life: 0 };
function resetRoe() {
  Object.assign(roe, {
    drops: [],
    vents: [],
    strings: [],
    budget: 128,
    life: 0,
    serial: 0,
  });
}
function closestRoeNode(p) {
  let best,
    min = Infinity;
  for (const a of bodySolid.vertices) {
    const d = (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
    if (d < min) {
      best = a;
      min = d;
    }
  }
  return best;
}
function ventRoe(p, first) {
  if (!roe.budget) return;
  const seams = cells
    .filter((a) => a.dead && distance(a, p) < 42)
    .sort((a, b) => distance(a, p) - distance(b, p));
  if (!seams.length) return;
  const count = first ? 3 : 1;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.1 + roe.serial * 0.57,
      x = p.x + Math.cos(angle) * 16,
      y = p.y + Math.sin(angle) * 15;
    const edge = seams.reduce((a, b) =>
      distance(a, { x, y }) < distance(b, { x, y }) ? a : b,
    );
    const node = closestRoeNode(edge);
    if (distance(node, edge) > 33) continue;
    roe.vents.push({
      node,
      angle,
      wait: i * 55,
      remaining: first ? 10 : 8,
      extra: 7,
    });
  }
  roe.vents = roe.vents.slice(-6);
  roe.life = 1100;
}
function emitDrop(v) {
  const node = v.node,
    k = ++roe.serial,
    theta = v.angle + Math.sin(k * 4.3) * 0.79;
  const speed = 0.78 + Math.sin(k * 1.6) * 0.31;
  roe.drops.push({
    node,
    x: node.x,
    y: node.y,
    px: node.x,
    py: node.y,
    vx: Math.cos(theta) * speed,
    vy: Math.sin(theta) * speed,
    age: 0,
    r: k % 6 === 0 ? 5.8 : 11.8 + 2.7 * Math.sin(k * 2.4),
    blend: 0,
    phase: k * 1.9,
  });
  roe.budget--;
}
function markRoePull() {
  if (!pair?.trapped) return;
  if (!roe.drops.length && roe.budget && roe.vents.length) {
    emitDrop(roe.vents[0]);
    roe.vents[0].remaining--;
  }
  let [a, b] = grips,
    span = distance(a, b) || 1;
  let x = (a.x + b.x) / 2,
    y = (a.y + b.y) / 2,
    nx = (a.y - b.y) / span,
    ny = (b.x - a.x) / span;
  if (!roe.drops.some((d) => distance(d, { x, y }) < 68 && d.blend < 0.94))
    return;
  roe.strings = [];
  for (let i of [-1, 0, 1]) {
    let offset = i * 14;
    const ends = [a, b].map((p) =>
      closestRoeNode({ x: p.x + nx * offset, y: p.y + ny * offset }),
    );
    if (ends[0] === ends[1]) continue;
    roe.strings.push({
      a: ends[0],
      b: ends[1],
      initial: distance(...ends),
      i,
      sag: 0,
      cut: 0,
      attach: false,
    });
  }
  roe.life = 850;
}
function kneadRoe(points, delta) {
  if (!roe.drops.length) return;
  // A single moving fingertip can pull a filament from a nearby stationary pool.
  if (points.length === 1 && !roe.strings.length) {
    const pad = grips[0];
    let near, far;
    for (const d of roe.drops) {
      if (d.blend > 0.8) continue;
      const gap = distance(pad, d);
      if (gap < 19 && (!near || gap < distance(pad, near))) near = d;
      if (gap > 30 && gap < 56) far = d;
    }
    if (near && far)
      roe.strings.push({
        a: near,
        b: far,
        i: 0,
        initial: distance(near, far),
        attach: true,
        sag: 0,
        cut: 0,
      });
  }
  const back = points.length === 2 && distance(...points) < distance(...grips);
  for (const d of roe.drops) {
    const j =
      points.length === 2 && distance(grips[1], d) < distance(grips[0], d)
        ? 1
        : 0;
    const w = clamp(1 - distance(grips[j], d) / 61);
    if (!w) continue;
    const v = delta[j],
      step = Math.hypot(v.x, v.y);
    d.vx += clamp(v.x, -6, 6) * w * 0.065;
    d.vy += clamp(v.y, -6, 6) * w * 0.065;
    d.blend = clamp(
      d.blend +
        w * step * (back ? 0.007 : points.length === 1 ? 0.0028 : 0.00018),
    );
  }
  roe.life = 660;
}
function foldRoe() {
  for (const d of roe.drops) {
    if (Math.min(...grips.map((p) => distance(p, d))) < 75)
      d.blend += 0.36 * (1 - d.blend);
  }
  roe.strings = [];
}
function stepRoe() {
  roe.life = Math.max(0, roe.life - STEP);
  for (const v of roe.vents) {
    v.wait -= STEP;
    if (v.wait > 0 || !roe.budget) continue;
    const hold = [...hands.values()].some((h) => distance(h.p, v.node) < 45);
    if (v.remaining > 0) v.remaining--;
    else if (hold && v.extra > 0) v.extra--;
    else {
      v.extra = 0;
      continue;
    }
    emitDrop(v);
    v.wait = hold ? 24 : 39;
  }
  roe.vents = roe.vents.filter((v) => roe.budget && (v.remaining || v.extra));
  const drops = roe.drops;
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i],
      n = d.node;
    // Transfer mobile pigment to the supporting patch as it gets kneaded.
    let absorbed = d.blend - (d.absorbed || 0);
    if (absorbed > 0) {
      n.gold += absorbed * 2.4;
      d.absorbed = d.blend;
    }
    d.age += STEP;
    d.x += n.x - d.px;
    d.y += n.y - d.py;
    d.px = n.x;
    d.py = n.y;
    const slip = 0.065 + d.blend * 0.2;
    d.vx = 0.89 * d.vx + (n.x - d.x) * slip * 0.052;
    d.vy = 0.89 * d.vy + (n.y - d.y) * slip * 0.052 + 0.012 * (1 - d.blend);
    d.x += d.vx;
    d.y += d.vy;
    for (let j = 0; j < i; j++) {
      const e = drops[j],
        x = d.x - e.x,
        y = d.y - e.y,
        l = x * x + y * y;
      if (l >= 100 || l < 0.00001) continue;
      const w = 0.092 * (1 - Math.sqrt(l) * 0.1);
      d.x += x * w;
      d.y += y * w;
      e.x -= x * w;
      e.y -= y * w;
    }
    clampPoint(d);
    if (distance(d, n) > 23) {
      d.node = closestRoeNode(d);
      d.px = d.node.x;
      d.py = d.node.y;
    }
  }
  for (const s of roe.strings) {
    let len = distance(s.a, s.b);
    // Transfer anchors from the initial press to wet contact points once the halves separate.
    if (!s.attach && len - s.initial > 28 && drops.length > 3) {
      let [l, r] = [s.a, s.b].map((p) => {
        let best = null,
          score = Infinity;
        for (const d of drops) {
          const value = distance(p, d) + d.blend * 28;
          if (value < score) {
            best = d;
            score = value;
          }
        }
        return best;
      });
      if (distance(l, r) > 30) {
        s.initial = Math.max(8, distance(l, r) - (len - s.initial));
        s.a = l;
        s.b = r;
        s.attach = true;
        len = distance(l, r);
      }
    }
    s.sag += 0.09 * (Math.min(24, len * (0.088 + 0.043 * s.i)) - s.sag);
    if (len > s.initial + 130 + 20 * s.i || s.cut || (!hands.size && len > 35))
      s.cut += STEP / 210;
  }
  roe.strings = roe.strings.filter((s) => s.cut < 1);
  dirty = true;
}
function depositRoe(put) {
  if (!roe.drops.length) return;
  for (const n of filling())
    if (n.gold > 0.005)
      put(n.x, n.y - 2, 13, 0.24 * Math.min(1, n.gold), 1, 0.6);
  for (const d of roe.drops) {
    const f = clamp(d.age / 160),
      r = d.r * (0.24 + 0.76 * f) * (1 + 0.32 * d.blend);
    put(
      d.x,
      d.y - 2,
      r,
      0.46 * f * (1 - 0.96 * d.blend),
      d.blend,
      0.5 + 0.5 * Math.cos(d.phase),
    );
  }
  for (const s of roe.strings) {
    const len = distance(s.a, s.b),
      stretch = len - s.initial;
    if (stretch < 3) continue;
    const nx = (s.a.y - s.b.y) / len,
      ny = (s.b.x - s.a.x) / len;
    const count = Math.ceil(len / 1.65);
    for (let j = 0; j <= count; j++) {
      let t = j / count;
      if (Math.abs(t - 0.5) < s.cut * 0.5) continue;
      const mid = 4 * t * (1 - t),
        bow = mid * (s.i * 9 + Math.sin(6 * t + s.i) * 3.8);
      const r =
        ((s.i ? 5.2 : 9.3) / Math.sqrt(1 + stretch / 58)) *
        (2.3 - 1.64 * mid + 0.19 * Math.sin(12 * t + s.i));
      put(
        mix(s.a.x, s.b.x, t) + nx * bow,
        mix(s.a.y, s.b.y, t) + ny * bow + s.sag * mid - 3,
        r,
        (0.97 / r) * clamp(stretch / 17),
        0.035,
        0.52 + 0.24 * Math.sin(16 * t + s.i),
      );
    }
  }
}
function paintRoe(g) {
  depositRoe((x, y, r, m, b) => {
    g.globalAlpha = clamp(m * 3);
    const grad = g.createRadialGradient(x - r * 0.23, y - r * 0.3, 0, x, y, r);
    grad.addColorStop(0, "#fff1a0");
    grad.addColorStop(0.38, b > 0.4 ? "#ffbc62" : "#ffac04");
    grad.addColorStop(1, "#e8700000");
    ellipse(g, x, y, r, r, grad);
  });
  g.globalAlpha = 1;
}
