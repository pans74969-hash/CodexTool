// Signed distances are negative in solid rock. The camera looks down -Z.
// The collider, shading, treasure coverage and debris all use this volume.
import * as THREE from "three";

export function randomSource(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const sizeX = 97,
  sizeY = 81,
  sizeZ = 73,
  xy = sizeX * sizeY,
  count = xy * sizeZ;
const step = 0.036,
  ox = (sizeX - 1) / 2,
  oy = (sizeY - 1) / 2,
  oz = (sizeZ - 1) / 2;
const clamp = (x, l, h) => Math.max(l, Math.min(h, x));
const smooth = (x) => x * x * (3 - 2 * x);
const lerp = (a, b, t) => a + (b - a) * t;
const latticeNoise = (rng) => {
  const lattice = Float32Array.from({ length: 32768 }, () => rng() * 2 - 1);
  return (x, y, z) => {
    const u = Math.floor(x),
      v = Math.floor(y),
      w = Math.floor(z);
    const dx = smooth(x - u),
      dy = smooth(y - v),
      dz = smooth(z - w);
    const a = u & 31,
      b = (u + 1) & 31,
      c = (v & 31) << 5,
      d = ((v + 1) & 31) << 5,
      e = (w & 31) << 10,
      f = ((w + 1) & 31) << 10;
    return lerp(
      lerp(
        lerp(lattice[a + c + e], lattice[b + c + e], dx),
        lerp(lattice[a + d + e], lattice[b + d + e], dx),
        dy,
      ),
      lerp(
        lerp(lattice[a + c + f], lattice[b + c + f], dx),
        lerp(lattice[a + d + f], lattice[b + d + f], dx),
        dy,
      ),
      dz,
    );
  };
};
// Surface nets: build one shared vertex in every sign-changing cell.
const corners = [0, 1, sizeX, sizeX + 1, xy, xy + 1, xy + sizeX, xy + sizeX + 1];
const crossings = Array.from({ length: 256 }, (_, mask) => {
  let edges = [];
  for (let i = 0; i < 8; i++)
    for (const axis of [1, 2, 4]) {
      if ((axis & i) === 0 && ((mask >> i) ^ (mask >> (i + axis))) & 1) edges.push(i, i + axis);
    }
  return edges;
});
export class Boulder {
  constructor(seed, mesh = true) {
    this.rng = randomSource(seed);
    this.field = new Float32Array(count);
    this.original = new Float32Array(count);
    this.ids = new Int32Array(count);
    this.visited = new Uint8Array(count);
    this.queue = new Int32Array(count);
    this.geometry = new THREE.BufferGeometry();
    this.hits = 0;
    this.form();
    if (mesh) this.rebuild();
  }
  form() {
    const rng = this.rng,
      noise = latticeNoise(rng);
    const plane = [];
    // A low, uneven bed and three offset rings of broken mineral faces.
    for (const [slope, n, dist] of [
      [0, 10, 0.98],
      [0.62, 10, 0.97],
      [-0.68, 9, 0.99],
      [1.23, 6, 0.95],
    ]) {
      const phase = rng() * 6;
      for (let i = 0; i < n; i++) {
        const a = phase + ((i + rng() * 0.55) * Math.PI * 2) / n;
        const elev = slope + (rng() - 0.5) * 0.33;
        plane.push([
          Math.cos(a) * Math.cos(elev),
          Math.sin(a) * Math.cos(elev),
          Math.sin(elev),
          dist + (rng() - 0.5) * 0.18,
        ]);
      }
    }
    plane.push([0, 0, 1, 0.985], [0, 0, -1, 0.9]);
    let k = 0;
    for (let c = 0; c < sizeZ; c++)
      for (let b = 0; b < sizeY; b++)
        for (let a = 0; a < sizeX; a++, k++) {
          let x = (a - ox) * step,
            y = (b - oy) * step,
            z = (c - oz) * step;
          const X = (x + 0.11 * y) / 1.32,
            Y = (y + 0.015) / 1.175,
            Z = z / 1.005;
          let d = -10;
          for (let j = 0; j < plane.length; j++) {
            const p = plane[j];
            d = Math.max(d, X * p[0] + Y * p[1] + Z * p[2] - p[3]);
          }
          if (Math.abs(d) < 0.27) {
            const n1 = noise(2.8 * x, 2.8 * y, 2.8 * z),
              n2 = noise(6.7 * x + 6, 6.7 * y, 6.7 * z);
            const n3 = noise(x * 15, y * 15, z * 15);
            d +=
              0.088 * n1 +
              0.055 * Math.abs(n2) +
              0.019 * n3 +
              0.013 * Math.abs(noise(27 * x, 27 * y, 27 * z));
          }
          d = Math.max(
            d,
            -1.04 - y - 0.24 * z,
            Math.abs(x) - 1.594,
            Math.abs(y) - 1.29,
            Math.abs(z) - 1.19,
          );
          this.field[k] = d;
        }
    this.original.set(this.field);
  }
  sample(x, y, z) {
    let u = clamp(x / step + ox, 0, sizeX - 1.0001),
      v = clamp(y / step + oy, 0, sizeY - 1.0001),
      w = clamp(z / step + oz, 0, sizeZ - 1.0001);
    const i = (u | 0) + (v | 0) * sizeX + (w | 0) * xy,
      F = this.field;
    u %= 1;
    v %= 1;
    w %= 1;
    const j = i + sizeX,
      k = i + xy,
      m = k + sizeX;
    return lerp(
      lerp(lerp(F[i], F[i + 1], u), lerp(F[j], F[j + 1], u), v),
      lerp(lerp(F[k], F[k + 1], u), lerp(F[m], F[m + 1], u), v),
      w,
    );
  }
  front(x, y) {
    let prev = 1;
    for (let z = (oz - 1) * step; z > -oz * step; z -= step) {
      const d = this.sample(x, y, z);
      if (d <= 0) return z + (step * -d) / (prev - d || 1);
      prev = d;
    }
    return -Infinity;
  }
  // Intersect a chipped, faceted cutter with the visible surface. Only the
  // cells touched by this blow are edited, including on grazing and rim hits.
  carve({ x, y, z }, radius = 0.34, depth = 0.245, rebuild = true) {
    this.fragment = null;
    const rng = this.rng,
      F = this.field;
    const phase = rng() * 6.283,
      tiltX = (rng() - 0.5) * 0.36,
      tiltY = (rng() - 0.5) * 0.36;
    const facets = Array.from({ length: 8 }, (_, i) => {
      const a = phase + ((i + rng() * 0.4) * Math.PI) / 4;
      return [Math.cos(a), Math.sin(a), 0.75 + rng() * 0.41, 0.38 + rng() * 0.43];
    });
    let removed = 0;
    // The flake is the actual intersection with the cutter. Build only the
    // small bounding box that contains this impact, leaving the rest intact.
    const offcut = rebuild ? new Float32Array(count).fill(1) : null;
    const margin = radius * 1.62;
    const xmax = Math.min(sizeX - 2, Math.ceil((x + margin) / step + ox)),
      ymax = Math.min(sizeY - 2, Math.ceil((y + margin) / step + oy));
    const xmin = Math.max(1, Math.floor((x - margin) / step + ox)),
      ymin = Math.max(1, Math.floor((y - margin) / step + oy));
    const zmin = Math.max(1, Math.floor((z - depth - 0.12) / step + oz));
    for (let c = zmin; c < sizeZ - 1; c++) {
      const h = (c - oz) * step - z;
      for (let b = ymin; b <= ymax; b++) {
        const dy = (b - oy) * step - y;
        for (let a = xmin; a <= xmax; a++) {
          let k = a + b * sizeX + c * xy;
          const dx = (a - ox) * step - x;
          if (F[k] > 0.11 || dx * dx + dy * dy > margin * margin) continue;
          let cut = h + depth + dx * tiltX + dy * tiltY;
          for (const f of facets) {
            const side = dx * f[0] + dy * f[1];
            cut = Math.min(cut, radius * f[2] - side + f[3] * clamp(h, -depth, 0.055));
          }
          cut +=
            0.012 * Math.sin(55 * dx + 31 * dy + phase) +
            0.009 * Math.cos(69 * dy - 27 * dx + phase) +
            0.008 * Math.sin(80 * h + 21 * dy);
          // The vertical wall above a deep blow crumbles into grit. Only the
          // piece next to the steel is solid enough to tumble out as a flake.
          if (offcut)
            offcut[k] = Math.max(F[k], -cut, h - 0.138 + dx * 0.19 + 0.018 * Math.cos(dy * 42 + phase));
          if (F[k] <= 0 && cut > 0) removed++;
          F[k] = Math.max(F[k], cut);
        }
      }
    }
    if (removed) {
      this.hits++;
      removed += this.detach(rebuild);
      if (offcut && !this.fragment && removed > 30) {
        const part = Object.create(this);
        part.field = offcut;
        part.geometry = new THREE.BufferGeometry();
        part.rebuild([xmin - 1, xmax + 1, ymin - 1, ymax + 1, zmin - 1]);
        this.fragment = part.geometry;
      }
      if (rebuild) this.rebuild();
    }
    return removed * step ** 3;
  }
  // A narrow cut can isolate a whole ledge. Preserve the largest connected
  // solid, emit the separated stone as a transient mesh and drop loose grit.
  detach(animate) {
    const F = this.field,
      seen = this.visited,
      queue = this.queue;
    seen.fill(0);
    let head = 0,
      end = 0,
      startMain = 0,
      endMain = 0;
    function visit(k) {
      if (F[k] < 0 && !seen[k]) {
        seen[k] = 1;
        queue[end++] = k;
      }
    }
    for (let k = 0; k < count; k++) {
      if (F[k] >= 0 || seen[k]) continue;
      const start = head;
      visit(k);
      while (head < end) {
        const p = queue[head++];
        visit(p - 1);
        visit(p + 1);
        visit(p - sizeX);
        visit(p + sizeX);
        visit(p - xy);
        visit(p + xy);
      }
      if (end - start > endMain - startMain) {
        startMain = start;
        endMain = end;
      }
    }
    const detached = end - (endMain - startMain);
    if (!detached) return 0;
    if (animate && detached >= 20) {
      const part = Object.create(this);
      part.field = F.slice();
      for (let i = startMain; i < endMain; i++) part.field[queue[i]] = step;
      part.geometry = new THREE.BufferGeometry();
      part.rebuild();
      this.fragment = part.geometry;
    }
    for (let i = 0; i < end; i++) {
      if (i === startMain) i = endMain;
      if (i < end) F[queue[i]] = step;
    }
    return detached;
  }
  // Carve the tapered seat left by the released crystal.
  seat({ x, y, top, size }) {
    const r = size * 1.04;
    for (
      let j = Math.max(1, Math.floor((y - r - 0.08) / step + oy));
      j <= Math.min(sizeY - 2, Math.ceil((y + r + 0.08) / step + oy));
      j++
    ) {
      for (
        let i = Math.max(1, Math.floor((x - r - 0.08) / step + ox));
        i <= Math.min(sizeX - 2, Math.ceil((x + r + 0.08) / step + ox));
        i++
      ) {
        const dx = Math.abs((i - ox) * step - x),
          dy = Math.abs((j - oy) * step - y);
        const d = Math.max(dx, dy, (dx + dy) * 0.72);
        for (let k = 1; k < sizeZ - 1; k++) {
          const h = (k - oz) * step - top;
          const b = i + j * sizeX + k * xy;
          const cut = Math.min(h + size * 1.46 - d * 0.93, r - d + Math.min(0, h + size * 0.45) * 0.42);
          this.field[b] = Math.max(this.field[b], cut);
        }
      }
    }
  }
  rebuild([left = 0, right = sizeX - 1, bottom = 0, up = sizeY - 1, back = 0] = []) {
    const F = this.field,
      ids = this.ids,
      g = this.geometry;
    const verts = [],
      detail = [],
      indices = [];
    const quad = (s, t, k, flip) => {
      const a = ids[k],
        b = ids[k - s],
        c = ids[k - s - t],
        d = ids[k - t];
      if (flip) indices.push(a, d, c, a, c, b);
      else indices.push(a, b, c, a, c, d);
    };
    for (let z = back; z < sizeZ - 1; z++)
      for (let y = bottom; y < up; y++) {
        let k = z * xy + y * sizeX + left;
        for (let x = left; x < right; x++, k++) {
          const mask =
            +(F[k] < 0) |
            ((F[k + 1] < 0) << 1) |
            ((F[k + sizeX] < 0) << 2) |
            ((F[k + sizeX + 1] < 0) << 3) |
            ((F[k + xy] < 0) << 4) |
            ((F[k + xy + 1] < 0) << 5) |
            ((F[k + xy + sizeX] < 0) << 6) |
            ((F[k + xy + sizeX + 1] < 0) << 7);
          if (!mask || mask === 255) continue;
          const edges = crossings[mask];
          let u = 0,
            v = 0,
            w = 0,
            cut = 0;
          for (let j = 0; j < edges.length; j += 2) {
            const a = edges[j],
              b = edges[j + 1],
              ka = k + corners[a],
              kb = k + corners[b];
            const t = F[ka] / (F[ka] - F[kb]);
            u += (a & 1) + (b - a === 1 ? t : 0);
            v += ((a >> 1) & 1) + (b - a === 2 ? t : 0);
            w += (a >> 2) + (b - a === 4 ? t : 0);
            cut -= lerp(this.original[ka], this.original[kb], t);
          }
          const s = 2 / edges.length;
          const px = (x - ox + u * s) * step,
            py = (y - oy + v * s) * step,
            pz = (z - oz + w * s) * step;
          ids[k] = verts.length / 3;
          verts.push(px, py, pz);
          cut = Math.max(0, cut * s);
          let ao = 0;
          if (cut > 0.001) {
            for (const r of [0.12, 0.26]) {
              const zh = pz + r * 0.57;
              ao +=
                clamp(0.45 - this.sample(px + r, py, zh) / r, 0, 1) +
                clamp(0.45 - this.sample(px - r, py, zh) / r, 0, 1) +
                clamp(0.45 - this.sample(px, py + r, zh) / r, 0, 1) +
                clamp(0.45 - this.sample(px, py - r, zh) / r, 0, 1);
            }
          }
          detail.push(cut, ao / 8);
          const flip = (mask & 1) === 0;
          if ((mask ^ (mask >> 1)) & 1) quad(sizeX, xy, k, flip);
          if ((mask ^ (mask >> 2)) & 1) quad(xy, 1, k, flip);
          if ((mask ^ (mask >> 4)) & 1) quad(1, sizeX, k, flip);
        }
      }
    // Retain GPU buffers between strikes. Grow only if deep cuts demand it.
    if (
      !g.attributes.position ||
      g.attributes.position.array.length < verts.length ||
      g.index.array.length < indices.length
    ) {
      if (g.index) g.dispose();
      const cap = Math.max(32768, Math.ceil(verts.length * 0.46));
      const attr = (n) =>
        new THREE.BufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("position", attr(3));
      g.setAttribute("normal", attr(3));
      g.setAttribute("detail", attr(2));
      g.setIndex(
        new THREE.BufferAttribute(new Uint32Array(cap * 6 + 128), 1).setUsage(THREE.DynamicDrawUsage),
      );
    }
    const assign = (attrib, data) => {
      attrib.array.set(data);
      attrib.clearUpdateRanges();
      attrib.addUpdateRange(0, data.length);
      attrib.needsUpdate = true;
    };
    assign(g.attributes.position, verts);
    assign(g.attributes.detail, detail);
    assign(g.index, indices);
    g.setDrawRange(0, indices.length);
    g.index.count = indices.length;
    for (const attr of Object.values(g.attributes)) attr.count = verts.length / 3;
    g.computeVertexNormals();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.1);
  }
}
