// Joint bends are evaluated once on an indexed grid in local leg space.
function prepareLegShapes() {
  legSprites.forEach((leg, index) => {
    const kind = index % 5,
      dir = index < 5 ? 1 : -1;
    const verts = [];
    for (let j = -7; j <= 7; j++)
      for (let i = -7; i <= 7; i++) {
        const x = (i * 95) / 7,
          y = (j * 95) / 7;
        const lx = x * dir;
        let X = lx,
          Y = y;
        if (!kind) {
          const claw = clamp((22 - y) / 36);
          X += claw * (21 + (lx + 12) * 0.32) + clamp((y - 6) / 30) * 3;
          Y += claw * (-4 + 0.13 * (y + 26)) + clamp((y - 6) / 30) * 3;
        } else {
          const outer = clamp((-lx + 2) / 22);
          const bent = clamp((y + 8) / 33);
          X += outer * (6 - 15 * bent);
          Y -= outer * (kind === 4 ? 8 : 4);
          if (kind === 1 || kind === 2) {
            const tip = clamp((y - 3) / (kind === 1 ? 24 : 32));
            X += tip * tip * ((kind === 1 ? -24 : -30) - lx) * 0.94;
            Y += tip * tip * (-lx - 31) * 0.32;
          }
          if (kind === 4) {
            X += clamp(y / 33) * 16;
            Y -= clamp(y / 33) * 12;
          }
        }
        const reach = clamp((106 - Math.hypot(200 - leg.x - x, 194 - leg.y - y)) / 16);
        X += reach * 5.7;
        Y += reach * (194 - leg.y - y) * 0.058;
        verts.push(renderer ? [dir * X, Y, x * 2, y * 2] : [x, y, x * 2, y * 2]);
      }
    const list = [];
    for (let j = 0; j < 14; j++)
      for (let i = 0; i < 14; i++) {
        const k = j * 15 + i;
        list.push(
          verts[k],
          verts[k + 1],
          verts[k + 15],
          verts[k + 1],
          verts[k + 16],
          verts[k + 15],
        );
      }
    const visible = new Uint8Array(14 * 14);
    const mask = new Float32Array(maskSide * maskSide);
    leg.index = index;
    // Project the opaque texels through the same triangles used for drawing.
    // Pointer queries then need no GPU readback, even after a part rotates.
    const pixels = leg.texture.getContext("2d").getImageData(0, 0, 380, 380).data;
    leg.samples = [];
    for (let y = 1; y < 380; y += 2)
      for (let x = 1; x < 380; x += 2) {
        if (pixels[(y * 380 + x) * 4 + 3] < 130) continue;
        const gx = (x * 14) / 380,
          gy = (y * 14) / 380,
          i = Math.floor(gx),
          j = Math.floor(gy);
        const a = gx - i,
          b = gy - j,
          k = j * 15 + i,
          lower = a + b > 1;
        const A = verts[lower ? k + 16 : k],
          B = verts[k + 1],
          C = verts[k + 15];
        const u = lower ? 1 - b : a,
          v = lower ? 1 - a : b;
        const X = A[0] + u * (B[0] - A[0]) + v * (C[0] - A[0]),
          Y = A[1] + u * (B[1] - A[1]) + v * (C[1] - A[1]);
        const m = (Math.floor(Y) + maskSide / 2) * maskSide + Math.floor(X) + maskSide / 2;
        mask[m] = mask[m + 1] = mask[m + maskSide] = mask[m + maskSide + 1] = 32;
        visible[j * 14 + i] = 1;
        if ((x & 3) === 1 && (y & 3) === 1) leg.samples.push([X, Y]);
      }
    leg.filling = legFillingTemplate(mask);
    // Do not clip hundreds of empty triangles on the first tap.
    leg.mesh = list.filter((_, i) => visible[Math.floor(i / 6)]);
  });
}

// Rasterize the bent, opaque part of this leg, in its own coordinates. The
// distance to the nearest transparent texel sets the thickness of the meat.
// Inset the points by the spread of the surface filter, especially at tips.
const maskSide = 224;
function legFillingTemplate(mask) {
  const N = maskSide;
  for (const step of [1, -1]) {
    for (let i = step > 0 ? N : N * (N - 1) - 1; i >= N && i < N * (N - 1); i += step) {
      if (!mask[i]) continue;
      const k = i - step * N;
      mask[i] = Math.min(
        mask[i],
        mask[i - step] + 1,
        mask[k] + 1,
        mask[k - 1] + 1.414,
        mask[k + 1] + 1.414,
      );
    }
  }
  // Offset rows form a triangular lattice. No bonds span the empty wedge
  // between pincers or jump across the inside of a bent leg.
  const nodes = [],
    edges = [];
  const pitch = 4,
    row = pitch * Math.sqrt(0.75);
  let above = [];
  for (let j = -30; j <= 30; j++) {
    const line = [],
      offset = j & 1;
    for (let i = 0; i < 46; i++) {
      const u = (i - 23 + offset * 0.5) * pitch,
        v = j * row;
      const depth = mask[(Math.round(v) + N / 2) * N + Math.round(u) + N / 2];
      if (depth < 3.8) continue;
      const id = nodes.length;
      line[i] = id;
      nodes.push({ u, v, depth });
      for (const other of [line[i - 1], above[i + offset - 1], above[i + offset]]) {
        if (other !== undefined) edges.push([id, other]);
      }
    }
    above = line;
  }
  return { nodes, edges };
}

// Keep each sample in its original mesh coordinates. Both the intact limb
// and any detached pieces can be picked at their current displayed pose.
function pickLeg(p, pressing = false) {
  let best = null,
    limit = pressing ? 3 * 3 : 8 * 8;
  for (const a of limbs) {
    if (pressing && a.kind !== "limb") continue;
    const dx = p.x - a.x,
      dy = p.y - a.y + (a.z || 0) * 0.73;
    if (dx * dx + dy * dy > 115 * 115) continue;
    const c = Math.cos(a.angle),
      s = Math.sin(a.angle),
      scale = a.crush ?? 1;
    const x = (dx * c + dy * s) / scale + a.pivotX,
      y = (dy * c - dx * s) / scale + a.pivotY;
    for (const q of a.samples) {
      const dist = ((x - q[0]) ** 2 + (y - q[1]) ** 2) * scale * scale;
      if (dist < limit) {
        limit = dist;
        best = { part: a, point: q };
      }
    }
  }
  return best;
}
// Clip a triangle or the Canvas fallback path to one fracture cell.
// Its UV coordinates must follow every new vertex on the cut edge.
function clipLeg(poly, site, sites) {
  for (const other of sites) {
    if (other === site || !poly.length) continue;
    const nx = other[0] - site[0],
      ny = other[1] - site[1];
    const cut = (nx * (other[0] + site[0]) + ny * (other[1] + site[1])) * 0.5;
    const out = [];
    let a = poly[poly.length - 1],
      da = a[0] * nx + a[1] * ny - cut;
    for (const b of poly) {
      const db = b[0] * nx + b[1] * ny - cut;
      if (da > 0 !== db > 0) {
        const t = da / (da - db);
        out.push(a.map((v, i) => mix(v, b[i], t)));
      }
      if (db <= 0) out.push(b);
      a = b;
      da = db;
    }
    poly = out;
  }
  return poly;
}
function legSections(a, impact) {
  // Begin at the finger, then cover the rest of the bent limb, including
  // the narrow tips. Transparent gaps never become floating pieces.
  const sites = [impact],
    groups = [];
  const nearest = new Float64Array(a.samples.length).fill(Infinity);
  const closest = new Uint8Array(a.samples.length);
  const limit = a.hand ? 33 : 24;
  for (let i = 0; i < limit; i++) {
    let far = 9.5 * 9.5,
      point = null;
    // Only the newly added site can improve the nearest distance.
    const u = sites[i];
    for (let j = 0; j < a.samples.length; j++) {
      const q = a.samples[j];
      const d = (q[0] - u[0]) ** 2 + (q[1] - u[1]) ** 2;
      if (d < nearest[j]) {
        nearest[j] = d;
        closest[j] = i;
      }
      if (nearest[j] > far) {
        point = q;
        far = nearest[j];
      }
    }
    if (!point || i + 1 === limit) break;
    sites.push(point);
  }
  const template = legSprites[a.index].filling;
  // Assign each material point to exactly one cell, even on a seam.
  const cells = sites.map(() => ({ samples: [], nodeIds: [] }));
  for (let i = 0; i < a.samples.length; i++) cells[closest[i]].samples.push(a.samples[i]);
  template.nodes.forEach(({ u, v }, id) => {
    let owner = 0,
      best = Infinity;
    for (let i = 0; i < sites.length; i++) {
      const [x, y] = sites[i],
        d = (x - u) ** 2 + (y - v) ** 2;
      if (d < best) {
        best = d;
        owner = i;
      }
    }
    cells[owner].nodeIds.push(id);
  });
  for (const site of sites) {
    const { samples, nodeIds } = cells[groups.length];
    const pivotX = samples.reduce((t, p) => t + p[0], 0) / samples.length;
    const pivotY = samples.reduce((t, p) => t + p[1], 0) / samples.length;
    const path = new Path2D();
    const boundary = clipLeg(
      [
        [-112, -112],
        [112, -112],
        [112, 112],
        [-112, 112],
      ],
      site,
      sites,
    );
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const [x, y] of boundary) {
      path.lineTo(x, y);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    path.closePath();
    // Reject whole triangles outside the cell before allocating clipped polygons.
    const mesh = [];
    for (let k = 0; k < a.mesh.length; k += 3) {
      const p = a.mesh[k],
        q = a.mesh[k + 1],
        r = a.mesh[k + 2];
      if (
        Math.max(p[0], q[0], r[0]) < left ||
        Math.min(p[0], q[0], r[0]) > right ||
        Math.max(p[1], q[1], r[1]) < top ||
        Math.min(p[1], q[1], r[1]) > bottom
      )
        continue;
      const poly = clipLeg([p, q, r], site, sites);
      for (let i = 2; i < poly.length; i++) mesh.push(poly[0], poly[i - 1], poly[i]);
    }
    groups.push({
      nodeIds,
      index: a.index,
      texture: a.texture,
      pivotX,
      pivotY,
      samples,
      mesh,
      path,
    });
  }
  return groups;
}
// Only detach cells under the pad. The rest of the textured shell stays
// pickable as one rigid mesh. Touching the same gap cannot uncover new meat.
function breakPatch(a, point) {
  if (!a.sections) a.sections = legSections(a, point);
  const opened = [],
    intact = [];
  let nearest = null,
    near = Infinity;
  for (const part of a.sections) {
    const d = Math.hypot(part.pivotX - point[0], part.pivotY - point[1]);
    if (d < near) {
      near = d;
      nearest = part;
    }
    (d <= 16 ? opened : intact).push(part);
  }
  if (!opened.length) opened.push(intact.splice(intact.indexOf(nearest), 1)[0]);
  const c = Math.cos(a.angle),
    s = Math.sin(a.angle);
  for (const part of opened) {
    const u = part.pivotX,
      v = part.pivotY;
    Object.assign(part, physical(a.x + c * u - s * v, a.y + s * u + c * v, "legShard"));
    part.angle = a.angle;
  }
  a.sections = intact;
  if (intact.length) {
    a.samples = [];
    a.mesh = [];
    a.path = new Path2D();
    for (const part of intact) {
      a.samples.push(...part.samples);
      a.mesh.push(...part.mesh);
      a.path.addPath(part.path);
    }
  } else limbs.splice(limbs.indexOf(a), 1);
  limbs.push(...opened);
  return opened;
}

function crackLeg(hit, p, driven = false) {
  const a = hit.part;
  if (a.kind === "limb") {
    const pieces = breakPatch(a, hit.point);
    for (const part of pieces) {
      const t = Math.atan2(part.y - p.y, part.x - p.x) + part.spin * 0.58;
      const contact = clamp(1 - distance(part, p) / 44);
      // As the curved shell collapses, its faces tip into the exposed meat.
      // Opening a gap does not require throwing any of the fragments away.
      part.crush = 0.72 + part.spin * 0.085 - 0.31 * contact;
      part.sink = 0.19 + 0.31 * contact;
      const strength = driven ? 0.85 : 1.7 + contact * 3.5;
      if (driven) {
        part.owner = pair && distance(grips[1], part) < distance(grips[0], part) ? 1 : 0;
        part.weight = clamp(1 - distance(p, part) / 97);
        part.stretch = 0.69;
        part.grip = clamp(1 - distance(p, part) / 28);
        part.grabOriginX = part.x;
        part.grabOriginY = part.y;
      }
      breakImpulse(
        part,
        Math.cos(t) * strength,
        Math.sin(t) * strength,
        driven ? 0 : 1.15 + 0.78 * Math.abs(part.spin),
      );
    }
    openLegFilling(a, pieces);
    const debris = Math.min(driven ? 1 : 3, pieces.length, 128 - chips.length);
    for (let i = 0; i < debris; i++) {
      const t = i * 2.4,
        r = range(3, 7);
      const chip = physical(p.x + r * Math.cos(t), p.y + r * Math.sin(t), "crumb");
      Object.assign(chip, {
        r: range(0.9, 2.65),
        tint: random01(),
      });
      const kick = driven ? 1.25 : 7.5;
      const bounce = range(1.8, 3.3);
      breakImpulse(chip, kick * Math.cos(t), kick * Math.sin(t), driven ? 0 : bounce);
      chips.push(chip);
    }
    fx("chip", driven ? 0.42 : 0.76);
  } else {
    // Re-pressing a shard seats it in the paste instead of launching it.
    seatShard(a);
    a.sink = Math.min(0.84, (a.sink ?? 0.32) + 0.16);
    a.crush = Math.max(0.32, a.crush * 0.73);
    fx("squish", 0.6);
  }
  pressDough(p);
  motion = Math.max(motion, 470);
  dirty = true;
  wake();
  updateTip();
}
// Work a leg into the filling only where the pressed pad crosses it.
// Skip sample searches until there is enough new travel.
function rollOverLeg(g) {
  if (distance(g, center) < 72) return;
  if (g.inspected && distance(g, g.inspected) < 6) return;
  g.inspected = { x: g.x, y: g.y };
  const hit = pickLeg(g, true);
  if (!hit) return;
  const a = hit.part,
    [u, v] = hit.point,
    c = Math.cos(a.angle),
    s = Math.sin(a.angle);
  crackLeg(hit, { x: a.x + c * u - s * v, y: a.y + s * u + c * v }, true);
  return true;
}
