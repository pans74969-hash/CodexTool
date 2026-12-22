import * as T from "three";
import { collection, gem } from "./props.js";
import { tone, deposits, prospects, score } from "./round.js";
const { sin, min, max, hypot } = Math;
const clamp = (t) => max(0, min(1, t));
const ease = (t) => 1 - (1 - clamp(t)) ** 3;
const ray = new T.Raycaster();

function updateGeometry(mesh, arrays) {
  const vertices = arrays.position.length / 3,
    indices = arrays.index.length;
  let geo = mesh.geometry;
  if (
    !geo.index ||
    geo.index.array.length < indices ||
    geo.attributes.position.array.length < vertices * 3
  ) {
    geo.dispose();
    geo = mesh.geometry = new T.BufferGeometry();
    const cap = max(32768, Math.ceil(max(vertices, indices / 6) * 1.32));
    for (const [name, n] of [
      ["position", 3],
      ["normal", 3],
      ["detail", 2],
    ])
      geo.setAttribute(
        name,
        new T.BufferAttribute(new Float32Array(cap * n), n).setUsage(T.DynamicDrawUsage),
      );
    geo.setIndex(new T.BufferAttribute(new Uint32Array(cap * 6), 1).setUsage(T.DynamicDrawUsage));
    geo.boundingSphere = new T.Sphere(new T.Vector3(), 2.3);
  }
  for (const [name, data] of Object.entries(arrays)) {
    const a = name === "index" ? geo.index : geo.attributes[name];
    a.array.set(data);
    a.count = data.length / a.itemSize;
    a.clearUpdateRanges();
    a.addUpdateRange(0, data.length);
    a.needsUpdate = true;
  }
  geo.setDrawRange(0, indices);
}

export class Pit {
  constructor(scene, material, shadow, round) {
    this.round = round;
    this.material = material;
    this.shadow = shadow;
    this.group = new T.Group();
    scene.add(this.group);
    this.rock = new T.Mesh(new T.BufferGeometry(), material);
    this.group.add(this.rock);
    this.choices = [];
    this.gems = [];
    this.finishAt = round.tray.length === 3 ? -20 : null;
    const u = material.uniforms;
    u.tint.value.fromArray(tone(round.stone));
    u.lifted.value.w = 0;
    for (let i = 0; i < 4; i++) {
      u.sites.value[i].set(0, 0, i === 0 ? 1 : 0);
      u.veins.value[i].set(0, 0, 0);
      u.sockets.value[i].set(0, 0, 0, 0);
    }
  }
  createChoices(arrays) {
    this.choices = prospects(this.round.stone).map((stone, i) => {
      const mat = this.material.clone(),
        u = mat.uniforms;
      // UniformsUtils copies the array, but not each vector within it.
      for (const key of ["sites", "veins", "sockets"])
        u[key].value = this.material.uniforms[key].value.map((v) => v.clone());
      u.bed.value = this.material.uniforms.bed.value;
      u.tint.value.fromArray(tone(stone));
      u.tip.value.z = 8;
      u.lifted.value.w = 0;
      u.preview.value = 1;
      const first = deposits(stone)[0];
      u.sites.value.forEach((v, j) => v.set(0, 0, j ? 0 : 1));
      u.sockets.value.forEach((v) => v.set(0, 0, 0, 0));
      u.veins.value[0].setFromColor(new T.Color(collection[first.index].color).convertLinearToSRGB());
      const mesh = new T.Mesh(new T.BufferGeometry(), mat);
      updateGeometry(mesh, arrays[i]);
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    });
  }
  display(data, time, restore = false) {
    if (data.arrays) {
      updateGeometry(this.rock, data.arrays);
      this.shadow.update(data.arrays.position);
      this.shadow.el.style.opacity = 1;
    }
    const u = this.material.uniforms;
    let free = false,
      peek = false;
    for (const [i, site] of data.sites.entries()) {
      if (!this.gems[i]) {
        const mesh = gem(collection[site.index]);
        this.group.add(mesh);
        this.gems[i] = {
          mesh,
          id: i,
          open: 0,
          loose: false,
          since: -10,
          price: Math.round(collection[site.index].price * site.weight),
        };
      }
      const g = this.gems[i];
      if (!restore && site.loose && !g.loose) free = true;
      if (!restore && site.open > 0 && !g.open) peek = true;
      if ((!g.open && site.open) || (!g.loose && site.loose)) g.since = restore ? -10 : time;
      Object.assign(g, site);
      // Only the fracture over a still-buried seam carries a few colored grains.
      u.sites.value[i].set(g.x, g.y, g.open > 0 ? 0 : 1);
      u.veins.value[i]
        .setFromColor(new T.Color(collection[g.index].color).convertLinearToSRGB())
        .multiplyScalar(0.93);
      u.sockets.value[i].set(g.x, g.y, g.top, g.size);
    }
    return { free, peek };
  }
  rockAt(x, y) {
    ray.ray.origin.set(x, y, 6);
    ray.ray.direction.set(0, 0, -1);
    return ray.intersectObject(this.rock, false)[0]?.point;
  }
  near(x, y) {
    let closest = null,
      dist = Infinity;
    for (const g of this.gems) {
      if (this.round.tray.includes(g.id)) continue;
      const d = hypot(g.x - x, g.y - y);
      if (d < dist && d < (g.loose ? g.size * 1.25 + 0.055 : g.open ? g.size + 0.045 : 0.17)) {
        dist = d;
        closest = g;
      }
    }
    return closest;
  }
  trayValue(ids = this.round.tray) {
    return score(ids.map((i) => this.gems[i]));
  }
  collect(g, time) {
    this.round.tray.push(g.id);
    g.flying = time;
    this.material.uniforms.sockets.value[g.id].w = 0;
    if (this.round.tray.length === 3) this.finishAt = time + 0.8;
  }
  frame(now, unit, middle, height, spacing, reduced) {
    const u = this.material.uniforms;
    u.lifted.value.w = 0;
    const final = this.finishAt === null ? -1 : now - this.finishAt;
    const move = ease(final / 0.47);
    if (final >= 0) {
      this.rock.position.set(-3.7 * move, -0.32 * move, 0);
      this.rock.visible = move < 1;
      this.shadow.el.style.opacity = String(1 - move);
      const t = ease((final - 0.26) / 0.36);
      this.choices.forEach((m, i) => {
        m.visible = t > 0;
        m.position.set((i ? 1 : -1) * 0.69, (middle - height * 0.81) / unit - 0.24 * (1 - t), 0.34);
        m.scale.setScalar(t * (i ? 0.36 : 0.322));
        m.rotation.y = reduced ? 0 : 0.105 * sin(now * 1.85 + i);
      });
    }
    for (const g of this.gems) {
      const { mesh: m } = g,
        sh = m.material.uniforms;
      const slot = this.round.tray.indexOf(g.id);
      const age = now - g.since;
      let size = g.size;
      m.visible = true;
      if (slot < 0) {
        m.visible = move < 1;
        const lift = g.loose ? ease(age / 0.31) : 0;
        const bob =
          reduced || !g.loose ? 0 : 0.017 * sin(now * 3.7 + g.id) + 0.068 * sin(lift * Math.PI);
        const z = g.top - 0.47 * g.size;
        m.position.set(g.x - 3.7 * move, g.y - 0.32 * move + bob, z + (1.27 - z) * lift);
        m.rotation.set(-0.16 * lift, 0.14 * lift, g.angle + (reduced ? 0 : lift * 0.18 * sin(age * 2)));
        size *= 1 + 0.105 * lift;
        sh.buried.value = 1 - lift;
        sh.polish.value = reduced || !g.open ? -2 : -1.5 + 4.7 * (age % 3.4);
        if (g.loose) u.sockets.value[g.id].w = size;
      } else {
        const t = g.flying === undefined ? 1 : clamp((now - g.flying) / 0.78);
        const lift = ease(t / 0.39),
          fly = clamp((t - 0.53) / 0.47),
          k = fly * fly * (3 - 2 * fly);
        const x = ((slot - 1) * spacing) / unit,
          y = (middle - height * 0.827) / unit;
        const celebrate = ease((final - slot * 0.072) / 0.54);
        const px = g.x * (1 - lift) + x * k;
        const py = g.y * (1 - lift) + 0.06 * lift + (y - 0.06) * k;
        m.position.set(
          px + ((slot - 1) * 0.84 - px) * celebrate,
          py + (0.2 - py) * celebrate + (reduced ? 0 : 0.055 * celebrate * sin(now * 2 + slot * 0.62)),
          2.34 + lift * 0.58,
        );
        const hero = 0.52 + g.size * 0.43;
        const traySize = (spacing * 0.313) / unit;
        size =
          (g.size + (hero - g.size) * lift) * (1 - k) + traySize * k + (0.39 - traySize) * celebrate;
        m.rotation.set(
          -0.15,
          0.17 + (reduced ? 0 : 0.44 * sin(t * Math.PI) + celebrate * 0.3 * sin(now * 1.8 + slot)),
          g.angle + (reduced ? 0 : t * 1.9 + celebrate * 2.7),
        );
        sh.buried.value = 0;
        sh.polish.value = reduced ? -2 : final >= 0 ? (final % 2.8) * 3.8 - 1.6 : t * 4.7 - 1.6;
        if (t < 1) u.lifted.value.set(px + 0.12, py - 0.13, size, lift * (1 - k));
      }
      m.scale.setScalar(size);
    }
  }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (o.material !== this.material) o.material.dispose();
    });
  }
}
