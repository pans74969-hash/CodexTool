// The body and cracked legs are elastic networks with plastic yield.
// Contacts move material points. There is no global translation, cut plane
// or attraction towards a remembered crab silhouette.
let blocks, bodySolid, seams;
const exposed = (m) => m.leg || brokenAt !== null;
const easeContact = (t) => t * t * (3 - 2 * t);
function newBlock(x, y, leg) {
  const m = {
    x,
    y,
    leg,
    vertices: [],
    edges: [],
    changed: false,
    cut: false,
    splits: 0,
  };
  blocks.push(m);
  return m;
}
function addMaterial(m, x, y, u, v, r, mass) {
  const leg = m.leg;
  const p = physical(x, y, "core");
  Object.assign(p, {
    leg,
    block: m,
    gold: 0,
    contacts: 0,
    blend: 0,
    id: solidVertices.length,
    u,
    v,
    grip: 0,
    owner: 0,
    load: 0,
    degree: 0,
    links: new Set(),
    crease: 0,
    mass,
    // Larger patches of yolk sit on top of a softer, pale core.
    glaze: leg
      ? 0
      : easeContact(
          clamp(
            0.57 +
              0.42 * Math.sin(0.091 * u - 0.028 * v + Math.sin(0.09 * v)) +
              0.35 * Math.cos(0.08 * v + 0.037 * u),
          ),
        ),
    hue: clamp(
      0.52 +
        0.25 * Math.sin(0.058 * u + 0.033 * v + 0.7 * Math.sin(0.05 * v)) +
        0.13 * Math.sin(0.09 * v - 0.038 * u),
    ),
  });
  const bevel = clamp((1 - r) * 2.75),
    rim = bevel * (2 - bevel);
  const roll =
    0.026 * Math.sin(0.084 * v + 0.026 * u + 1.4 * Math.sin(0.055 * u)) +
    0.018 * Math.sin(0.091 * u - 0.038 * v);
  p.restHeight =
    (leg ? 0.53 : 0.67) * (0.22 + 0.44 * rim + 0.34 * (1 - r * r)) +
    0.74 * rim * roll;
  p.height = p.restHeight;
  p.baseX = p.prevX = p.x;
  p.baseY = p.prevY = p.y;
  p.mixDepth = leg ? 1 : 0;
  p.roe = easeContact(clamp((r - 0.38) / 0.54));
  solidVertices.push(p);
  if (leg) legVertices.push(p);
  m.vertices.push(p);
  return p;
}

// Freeze the current limb pose into the same material network used for rubbing
// the body. Only the topology is cached; every fracture has its own points.
function openLegFilling(a, pieces) {
  const { nodes, edges } = legSprites[a.index].filling;
  const m = (a.filling ??= newBlock(a.x, a.y, true));
  m.index = a.index;
  const byId = (m.exposed ??= new Array(nodes.length));
  const c = Math.cos(a.angle),
    s = Math.sin(a.angle);
  const fresh = new Set();
  for (const section of pieces)
    for (const id of section.nodeIds) {
      if (byId[id]) continue;
      const { u, v, depth } = nodes[id];
      const thickness = clamp((depth - 3) / 10);
      const p = addMaterial(
        m,
        a.x + c * u - s * v,
        a.y + s * u + c * v,
        u,
        v,
        1 - thickness,
        1.56 + 0.6 * thickness,
      );
      fresh.add(id);
      byId[id] = p;
      // Material uncovered halfway through a stroke was not present at grab().
      if (grips.length) {
        p.grabOriginX = p.x;
        p.grabOriginY = p.y;
        if (pair) p.owner = +(distance(p, grips[1]) < distance(p, grips[0]));
      }
    }
  for (const [i, j] of edges) {
    if (!fresh.has(i) && !fresh.has(j)) continue;
    const p = byId[i],
      q = byId[j];
    if (!p || !q) continue;
    const d = distance(p, q);
    // A previously exposed section may have already been pushed away.
    if (d < 6.4) link(m, p, q, Math.max(3.4, d));
  }
}

function makeSolid(cx0, cy0, rx, ry) {
  const m = newBlock(cx0, cy0, false);
  const faces = [];
  const rings = 10;
  const add = (t, r) => {
    const bulge =
      1 +
      (0.057 * Math.sin(3 * t + 0.2) +
        0.024 * Math.cos(2 * t - 0.65) +
        0.028 * Math.cos(5 * t)) *
        r;
    const u = rx * r * bulge * Math.cos(t),
      v = ry * r * bulge * Math.sin(t);

    return addMaterial(m, m.x + u, m.y + v, u, v, r, 1);
  };
  let inner = [add(0, 0)];
  for (let k = 1; k <= rings; k++) {
    const n = 12 * k,
      outer = Array.from({ length: n }, (_, i) =>
        add((tau * i) / n, k / rings),
      );
    let i = 0,
      j = 0;
    const l = inner.length;
    while (j < n || (l > 1 && i < l)) {
      const a = inner[i % l],
        b = outer[j % n];
      if (l === 1 || (j < n && (j + 1) * l <= (i + 1) * n)) {
        faces.push([a, b, outer[(j + 1) % n]]);
        j++;
      } else {
        faces.push([a, b, inner[(i + 1) % l]]);
        i++;
      }
    }
    inner = outer;
  }

  const seen = new Set();
  for (const f of faces)
    for (let i = 0; i < 3; i++) {
      const a = f[i],
        b = f[(i + 1) % 3];
      const key = Math.min(a.id, b.id) * 8192 + Math.max(a.id, b.id);
      if (seen.has(key)) continue;
      seen.add(key);
      link(m, a, b, distance(a, b));
    }
  return m;
}

function link(m, a, b, d) {
  m.edges.push({ a, b, rest: d, original: d });
  a.degree++;
  b.degree++;
  a.links.add(b);
  b.links.add(a);
}

function solidContains(m, q) {
  for (const p of m.vertices)
    if (
      (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < 15 * 15 ||
      (p.mixDepth < 0.65 &&
        (p.baseX - q.x) ** 2 + (p.baseY - q.y) ** 2 < 10 * 10)
    )
      return true;
  return false;
}

function rememberDough() {
  for (const p of filling()) {
    p.grabDent = p.dent;
    p.grabRidge = p.ridge;
    p.grip = 0;
    p.load = 0;
    p.grabOriginX = p.x;
    p.grabOriginY = p.y;
  }
}
function catchPatch(g) {
  g.padX = g.startX = g.x;
  g.padY = g.startY = g.y;
  for (const p of loose()) {
    if (p.kind === "limb") continue;
    p.grip = easeContact(clamp((34 - distance(p, g)) / 22));
  }
}
function catchPair() {
  for (const g of grips) {
    g.padX = g.startX = g.x;
    g.padY = g.startY = g.y;
  }
  for (const p of filling()) {
    p.grabOriginX = p.x;
    p.grabOriginY = p.y;
    const a = distance(p, grips[0]),
      b = distance(p, grips[1]);
    p.owner = +(b < a);
    p.grip = easeContact(clamp((94 - Math.min(a, b)) / 72));
  }
}

// Pin the touched patch through the film, push a shoulder ahead and
// turn material around the pad. A long stroke can pick up new material.
function rubSolids(g, dx, dy, paired) {
  const step = Math.hypot(dx, dy);
  if (step < 1e-5) return;
  const ux = dx / step,
    uy = dy / step,
    amount = 1 - Math.exp(-step / 6);
  const mx = g.padX,
    my = g.padY;
  const index = +(g === grips[1]);

  const hold = paired ? 1 : g.hold;
  for (const m of blocks)
    if (exposed(m)) {
      const reach = paired ? 71 : m.leg ? 39 : 49;
      for (const p of m.vertices) {
        const x = p.x - mx,
          y = p.y - my;
        const along = x * ux + y * uy,
          cross = y * ux - x * uy;
        const d2 = (along * along) / (along > 0 ? 1.19 : 0.87) + cross * cross;
        const mine = !paired || index === p.owner;
        const pin = mine ? hold * p.grip : 0;
        if (!m.leg && p.mixDepth < 0.8 && d2 > 24 * 24) {
          // Once the red skin has moved aside the exposed lower layer
          // can be worked directly, including a fresh grip in the hollow.
          const bx = p.baseX - mx,
            by = p.baseY - my;
          const baseContact = clamp(1 - (bx * bx + by * by) / (36 * 36));
          if (baseContact > 0) {
            const k = (pair ? 0.61 : 0.28) * baseContact * baseContact;
            p.baseDent = mix(
              p.baseDent || 0,
              baseContact * baseContact,
              amount,
            );
            p.baseFold = mix(
              p.baseFold || 0,
              clamp((bx * ux + by * uy) / 18) * baseContact,
              amount,
            );
            p.baseX = clamp(p.baseX + dx * k, 25, 375);
            p.baseY = clamp(p.baseY + dy * k, 30, 360);
            p.mixDepth = clamp(p.mixDepth + step * k * 0.003);
          }
        }
        if (d2 >= reach * reach && pin < 0.001) continue;
        if (!mine && p.grip > 0.12) continue;
        const t = clamp(1 - d2 / (reach * reach));
        const local = t * t * (paired ? 0.87 : 0.65);
        let vx = local * (dx - 0.014 * cross * dy),
          vy = local * (dy + 0.014 * cross * dx);
        if (pin > 0) {
          const ex = p.grabOriginX + mx - g.startX - p.x,
            ey = p.grabOriginY + my - g.startY - p.y;
          const adjust = Math.min(
            0.18,
            (0.16 * step) / (Math.hypot(ex, ey) + 0.001),
          );
          vx = mix(vx, dx + adjust * ex, pin);
          vy = mix(vy, dy + adjust * ey, pin);
        }
        // Compressed material rolls outward alongside the moving thumb.
        const rim = !paired
          ? step * 0.13 * t * clamp((along + 12) / 22) * (1 - pin)
          : 0;
        p.x += vx - (uy * rim * cross) / 17;
        p.y += vy + (ux * rim * cross) / 17;
        p.load = Math.max(p.load, local, pin);
        imprint(p, x, y, ux, uy, amount * (along < 0 ? 0.35 : 1));
        p.crease = mix(p.crease, clamp(along / 19) * t, amount * t);
        m.changed = true;
      }
    }
  if (paired) {
    g.padX += dx;
    g.padY += dy;
  }
}

// A spatial grid limits compression and re-bonding work to points in
// contact. Kneading new neighbours together forms short load-bearing links.
const bins = new Int32Array(52 * 52);
function packDough(vertices, join) {
  bins.fill(-1);
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i];
    const cell = (a.x >> 3) + 52 * (a.y >> 3);
    for (let j = cell - 52; j <= cell + 52; j += 52)
      for (let k = j - 1; k <= j + 1; k++) {
        for (let n = bins[k]; n >= 0; n = vertices[n].next) {
          const b = vertices[n],
            x = b.x - a.x,
            y = b.y - a.y,
            d2 = x * x + y * y;
          if (d2 >= 37 || d2 < 1e-7) continue;
          const same = a.block === b.block;
          const pressed = a.load > 0.12 || b.load > 0.12;
          if (join && d2 < 32 && pressed) {
            if (same) {
              if (a.degree < 5 && b.degree < 5 && !a.links.has(b))
                link(a.block, a, b, Math.max(4, Math.sqrt(d2)));
            } else if (a.contacts < 2 && b.contacts < 2 && !a.links.has(b)) {
              // Real, load-bearing connections survive a release and a new grip.
              link(seams, a, b, Math.max(3.8, Math.sqrt(d2)));
              a.contacts++;
              b.contacts++;
            }
          }
          if (!same && !pressed && !a.contacts && !b.contacts) continue;
          const min = a.leg && b.leg ? 3.4 : same ? 4.02 : 3.6;
          if (d2 >= min * min) continue;
          const d = Math.sqrt(d2);
          const w = (0.33 * (min - d)) / d;
          a.x -= w * x;
          a.y -= w * y;
          b.x += w * x;
          b.y += w * y;
        }
      }
    a.next = bins[cell];
    bins[cell] = i;
  }
}
function pullSolid(d, delta) {
  if (!pair.trapped) return;
  if (delta > 0) pair.work += delta;
  else if (delta < 0) pair.work = Math.max(0, pair.work + 0.68 * delta);
  if (pair.opened && d > 218 && pair.work > 101 && delta > 0) {
    pair.yielded = true;
    pair.gather = false;
  }
  if (delta < 0 && d < 148) pair.gather = true;
}

function settleSolid(vertices, groups) {
  const opening = pair && pair.trapped && pair.yielded && !pair.gather;
  const before = bodySolid.edges.length;
  // Static friction against the lower film arrests stress outside the
  // moving contact. Material behind the finger keeps its new position.
  if (!pair && grips.length) {
    const g = grips[0];
    for (const p of vertices) {
      p.fromX = p.x;
      p.fromY = p.y;
      const dx = p.x - g.padX,
        dy = p.y - g.padY;
      p.mobility = Math.max(
        p.load,
        easeContact(clamp((60 - Math.sqrt(dx * dx + dy * dy)) / 27)),
      );
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    for (const m of groups) {
      let keep = 0;
      for (let i = 0; i < m.edges.length; i++) {
        const e = m.edges[i],
          a = e.a,
          b = e.b;
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 0.0001;
        // A cut starts at a local stress concentration. Adjacent bonds
        // remain intact until they actually bear enough load.
        const opposed = opening && a.owner !== b.owner;
        const stretched = d / e.original;
        const limit = opposed ? 1.18 : m === seams ? 2.18 : !pair ? 2.38 : 2.63;
        if (
          stretched > limit &&
          (opposed ||
            ((!pair || m !== bodySolid) &&
              d > (m === bodySolid ? 15 : 10) &&
              Math.max(a.load, b.load) > 0.18) ||
            (m !== bodySolid && d > 16))
        ) {
          if (m === seams) {
            a.contacts--;
            b.contacts--;
          }
          a.degree--;
          b.degree--;
          a.links.delete(b);
          b.links.delete(a);
          continue;
        }
        m.edges[keep++] = e;
        if (m === seams && pass === 0) {
          const smudge = 0.055 * Math.max(a.load, b.load);
          a.blend += smudge * (1 - a.blend);
          b.blend += smudge * (1 - b.blend);
          const dye = (a.hue - b.hue) * smudge;
          a.hue -= dye;
          b.hue += dye;
        }
        if (pass === 0 && (a.gold || b.gold)) {
          const transfer = (a.gold - b.gold) * 0.053 * clamp(Math.max(a.load, b.load));
          a.gold -= transfer;
          b.gold += transfer;
        }
        const target = clamp(
          d,
          e.rest * 0.74,
          e.rest * (opposed ? 1.12 : 1.36),
        );
        if (d === target) continue;
        const gripStrength = pair ? 0.79 : 0.975;
        const wa = 1 - gripStrength * a.load,
          wb = 1 - gripStrength * b.load;
        const k = ((d - target) * (pair ? 0.64 : 0.46)) / (d * (wa + wb));
        a.x += wa * k * dx;
        a.y += wa * k * dy;
        b.x -= wb * k * dx;
        b.y -= wb * k * dy;
        if (pass === 0)
          e.rest = clamp(
            mix(e.rest, d, 0.04),
            0.78 * e.original,
            1.27 * e.original,
          );
      }
      m.edges.length = keep;
    }
    if (pass !== 1) packDough(vertices, pass === 2 && !opening);
    for (const p of vertices) {
      p.x = clamp(p.x, 25, 375);
      p.y = clamp(p.y, 30, 360);
    }
  }
  if (opening && before > bodySolid.edges.length && !pair.fractured) {
    bodySolid.cut = true;
    bodySolid.splits++;
    pair.fractured = true;
    fx("snap", 0.62);
    updateTip();
  }
  for (const p of vertices) {
    if (!pair && grips.length) {
      p.x = mix(p.fromX, p.x, p.mobility);
      p.y = mix(p.fromY, p.y, p.mobility);
    }
    // The packed lower layer shears more slowly. It joins the top
    // layer where repeated work or a two-finger pull breaks it loose.
    const dx = p.x - p.prevX,
      dy = p.y - p.prevY;
    recordMotion(p.prevX, p.prevY, dx, dy);
    const travel = Math.sqrt(dx * dx + dy * dy);
    p.mixDepth = clamp(
      p.mixDepth +
        travel * (pair ? 0.008 : 0.0012) +
        (opening ? 0.23 * clamp(travel + 0.11) : 0),
    );
    const drag = 0.06 + 0.94 * p.mixDepth * p.mixDepth;
    const catchUp = clamp(travel * 0.16 * p.mixDepth ** 4);
    p.baseX = clamp(mix(p.baseX + dx * drag, p.x, catchUp), 25, 375);
    p.baseY = clamp(mix(p.baseY + dy * drag, p.y, catchUp), 30, 360);
    p.prevX = p.x;
    p.prevY = p.y;
    p.load = 0;
  }
  for (const m of groups) m.changed = false;
}

function solve() {
  const vertices = filling();
  if (blocks.some((m) => m.changed && exposed(m))) {
    const groups = blocks.filter(exposed);
    if (groups.length > 1) groups.push(seams);
    settleSolid(vertices, groups);
  }
  for (const p of vertices) {
    p.height = clamp(
      0.32 +
        0.495 * p.restHeight -
        0.32 * p.dent +
        0.27 * p.ridge +
        0.255 * p.crease,
      0.16,
      0.91,
    );
  }
}

// Both renderers sample the same mass, split between the pressed skin
// and the denser layer below. The two weights sum to one.
function depositDough(emit) {
  for (const p of filling()) {
    if (p.leg) {
      // Keep bends, claws and tapered tips distinct even when two legs are close.
      const r = 10 + 4 * p.blend;
      const color = mix(
        0.095 + 0.19 * p.hue + 0.145 * p.roe,
        0.15 + 0.4 * p.hue,
        p.blend,
      );
      emit(
        p.x,
        p.y - 0.65 - 1.8 * p.blend,
        p.mass * (100 / (r * r)),
        p.height,
        color,
        p.dent,
        r,
      );
      continue;
    }
    const base = 0.51 * (1 - p.mixDepth);
    const blend = 1 - 0.83 * p.mixDepth;
    const tint = mix(
      clamp(0.18 + 0.24 * p.hue + blend * (0.91 * p.glaze + 0.49 * p.roe)),
      0.115 + 0.35 * p.hue,
      p.blend,
    );
    if (base > 0)
      emit(
        p.baseX,
        p.baseY - 1,
        base * p.mass,
        0.56 -
          0.11 * p.dent -
          0.24 * (p.baseDent || 0) +
          0.22 * (p.baseFold || 0),
        0.119 + 0.162 * p.hue + 0.91 * p.roe,
        p.baseDent || 0,
      );
    // The upper skin bunches into a tighter lip than the packed layer.
    const r = 16.2 + 2.8 * p.mixDepth;
    emit(
      p.x,
      p.y - 2.8,
      ((1 - base) * p.mass * 361) / (r * r),
      p.height,
      tint,
      p.dent,
      r,
    );
  }
}
