import * as T from "three";
import { randomSource } from "./stone.js";
import { spriteMap } from "./art.js";
const { cos, sin, PI } = Math,
  r = Math.random;
export class AudioFX {
  constructor(muted) {
    this.muted = muted;
  }
  unlock() {
    if (!window.AudioContext || this.muted) return;
    try {
      this.ctx ??= new AudioContext({ latencyHint: "interactive" });
    } catch {
      return;
    }
    const c = this.ctx;
    if (c.state === "suspended") c.resume().catch(() => {});
    if (!this.noise) {
      this.noise = c.createBuffer(1, c.sampleRate * 0.2, c.sampleRate);
      const a = this.noise.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1;
    }
  }
  pulse(f, h, volume, delay = 0, wave = "sine", end = f) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx,
      t = c.currentTime + delay,
      gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + h);
    gain.connect(c.destination);
    let source;
    if (wave === "noise") {
      source = c.createBufferSource();
      source.buffer = this.noise;
      const filter = c.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = f;
      source.connect(filter).connect(gain);
    } else {
      source = c.createOscillator();
      source.type = wave;
      source.frequency.setValueAtTime(f, t);
      source.frequency.exponentialRampToValueAtTime(end, t + h);
      source.connect(gain);
    }
    source.start(t);
    source.stop(t + h);
  }
  strike(opening) {
    const p = opening ? 0.94 : 0.88 + r() * 0.23;
    this.pulse(191 * p, opening ? 0.22 : 0.13, opening ? 0.38 : 0.29, 0, "triangle", 49);
    this.pulse(2100 * p, 0.097, 0.48, 0, "noise");
    this.pulse(1381 * p, 0.112, 0.084);
    this.pulse(3080 * p, opening ? 0.29 : 0.184, 0.038);
    if (opening) {
      this.pulse(430, 0.135, 0.26, 0.017, "noise");
      this.pulse(368, 0.14, 0.105, 0.021, "triangle", 105);
      this.pulse(3140, 0.07, 0.19, 0.058, "noise");
      this.pulse(1860, 0.31, 0.047, 0.062);
    }
    for (let i = 0; i < 6; i++) this.pulse(650 + r() * 2300, 0.082, 0.13, 0.027 + 0.16 * r(), "noise");
  }
  reveal() {
    this.pulse(1390, 0.28, 0.062, 0, "sine", 1400);
    this.pulse(2093, 0.33, 0.044, 0.053);
  }
  free() {
    this.pulse(380, 0.19, 0.25, 0, "triangle", 150);
    [784, 1175, 1568].forEach((f, i) => this.pulse(f, 0.37, 0.075, i * 0.053));
  }
  collect(rare) {
    this.pulse(480, 0.12, 0.13, 0, "triangle", 240);
    this.pulse(4300, 0.085, 0.17, 0, "noise");
    const notes = rare ? [523, 659, 784, 1047, 1568] : [659, 988, 1318];
    notes.forEach((f, i) => {
      this.pulse(f, 0.53, 0.092, i * 0.078);
      this.pulse(f * 2.008, 0.24, 0.024, i * 0.078);
    });
  }
  settle() {
    this.pulse(300, 0.09, 0.1, 0, "triangle", 130);
    this.pulse(1660, 0.17, 0.043, 0.009);
  }
}
function shale() {
  const geo = new T.DodecahedronGeometry(1, 0),
    pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    pos.setXYZ(i, x * (1 + 0.48 * y) + 0.24 * z, y * 0.79 + 0.31 * z * x, z * 0.7 - 0.31 * x * y);
  }
  geo.computeVertexNormals();
  return geo;
}
export class Effects {
  constructor(scene, bed) {
    this.scene = scene;
    this.shard = shale();
    this.dust = spriteMap();
    this.chipMats = [0x61615e, 0x535350, 0x373735, 0x686865, 0x333434, 0x696660].map(
      (color) => new T.MeshStandardMaterial({ color, flatShading: true, roughness: 0.94 }),
    );
    this.debris = [];
    this.fragments = [];
    const rng = randomSource(670);
    // Arrange the loose stones and their contact shadows in two static batches.
    const gravel = new T.ShaderMaterial({
      uniforms: { bed },
      vertexShader: `varying vec3 P,N,C;
       void main(){
         P=(instanceMatrix*vec4(position,1.)).xyz;
         N=normalize(mat3(instanceMatrix)*normal);
         C=sqrt(instanceColor);
         gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
       }`,
      fragmentShader: `varying vec3 P,N,C;uniform sampler2D bed;
       void main(){
         vec4 mask=texture2D(bed,(P.xy+P.zz*.21)*1.25);
         vec3 ambient=vec3(.61,.51,.44);
         vec3 key=vec3(.98,.93,.87)*max(0.,dot(N,normalize(vec3(-.53,.93,.34))));
         vec3 rim=vec3(1.,.73,.35)*max(0.,N.x*sign(P.x)-.12);
         vec3 col=C*(ambient+key+rim)*(.4+mask.r*.68+mask.g*.42);
         gl_FragColor=vec4(col+.09*(mask.b-.5),1.);
       }`,
    });
    const chipCount = 48;
    const rocks = new T.InstancedMesh(this.shard, gravel, chipCount);
    const shade = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        map: this.dust,
        color: 0x210e03,
        transparent: true,
        depthWrite: false,
      }),
      chipCount,
    );
    const transform = new T.Object3D();
    for (let i = 0; i < chipCount; i++) {
      const x = (i % 2 ? 1 : -1) * (0.68 + rng() ** 1.65 * 1.38),
        y = -0.91 - rng() * 0.44,
        z = (-1.04 - y) / 0.24,
        rad = 0.008 + 0.085 * rng() ** 3;
      transform.position.set(x, y, Math.min(z, -0.04));
      transform.rotation.set(0, 0, 0);
      transform.scale.set(rad * 4, rad * 1.1, 1);
      transform.updateMatrix();
      shade.setMatrixAt(i, transform.matrix);
      transform.rotation.set(rng() * 0.65, rng() * 6.28, rng() * 0.7 - 0.2);
      transform.scale.set(rad, rad * rng() * 0.88 + 0.007, rad);
      transform.position.y += transform.scale.y * 0.5;
      transform.position.z += rad + 0.07;
      transform.updateMatrix();
      rocks.setMatrixAt(i, transform.matrix);
      rocks.setColorAt(i, this.chipMats[i % 13 ? i % 5 : 5].color);
    }
    scene.add(shade, rocks);
    // A resting chip shares the debris shader, compiling it before the first strike.
    const chip = new T.Mesh(this.shard, this.chipMats[1]);
    chip.position.set(-0.92, -1.18, 0.05);
    chip.scale.set(0.044, 0.028, 0.037);
    scene.add(chip);
    // Warm the soft dust shader before the first impact.
    const speck = this.puff(0.04);
    speck.position.set(0.88, -1.15, 0.26);
    speck.material.opacity = 0.14;
  }
  puff(size) {
    const m = new T.Sprite(
      new T.SpriteMaterial({
        map: this.dust,
        color: 0xada596,
        depthWrite: false,
        transparent: true,
      }),
    );
    m.scale.setScalar(size);
    this.scene.add(m);
    return m;
  }
  drop(arrays, material) {
    const g = new T.BufferGeometry();
    for (const [name, array] of Object.entries(arrays)) {
      if (name === "index") g.setIndex(new T.BufferAttribute(array, 1));
      else g.setAttribute(name, new T.BufferAttribute(array, name === "detail" ? 2 : 3));
    }
    g.computeBoundingSphere();
    const pivot = new T.Group(),
      m = new T.Mesh(g, material);
    pivot.position.copy(g.boundingSphere.center);
    m.position.copy(pivot.position).negate();
    pivot.add(m);
    this.scene.add(pivot);
    const dir = pivot.position.x < 0 ? -1 : 1;
    this.fragments.push({ pivot, g, vel: new T.Vector3(dir * (2.15 + 1.1 * r()), 1.28, 3.45), t: 0 });
  }
  burst(point, opening = false) {
    const pieces = opening ? 12 : 7;
    for (let i = 0; i < pieces + 3; i++) {
      const dust = i >= pieces;
      const a = r() * PI * 2,
        speed = (opening ? 0.92 : 0.62) + 1.38 * r();
      const size = dust ? 0.16 + r() * 0.21 : 0.015 + r() ** 2 * (opening ? 0.066 : 0.051);
      const m = dust ? this.puff(size) : new T.Mesh(this.shard, this.chipMats[i % 6]);
      if (!dust) {
        m.scale.set(size, 0.46 * size, 0.88 * size);
        this.scene.add(m);
      }
      const spread = (opening ? 0.17 : 0.1) + r() * 0.118;
      m.position.set(
        point.x + cos(a) * spread,
        point.y + sin(a) * spread,
        Math.max(1.13, point.z + 0.03),
      );
      const vel = new T.Vector3(cos(a) * speed, sin(a) * speed + 0.72, 0.16 + r() * 0.18);
      if (dust) vel.multiplyScalar(0.26);
      this.debris.push({ m, dust, size, t: 0, life: (dust ? 0.3 : 0.71) * (0.85 + 0.34 * r()), vel });
    }
  }
  update(dt) {
    for (let i = this.fragments.length - 1; i >= 0; i--) {
      const part = this.fragments[i],
        { pivot, g, vel } = part;
      part.t += dt;
      vel.y -= dt * 10.1;
      vel.z *= Math.exp(-1.8 * dt);
      pivot.position.addScaledVector(vel, dt);
      pivot.rotation.x += dt * 7.8;
      pivot.scale.setScalar(Math.min(1, Math.max(0.01, (0.54 - part.t) * 3.25)));
      pivot.rotation.z -= vel.x * dt * 2.1;
      if (pivot.position.y < -1.28 || part.t > 0.54) {
        this.scene.remove(pivot);
        g.dispose();
        this.fragments.splice(i, 1);
      }
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const a = this.debris[i],
        { m, vel } = a;
      a.t += dt;
      const f = a.t / a.life;
      if (f > 1) {
        this.scene.remove(m);
        if (m.isSprite) m.material.dispose();
        this.debris.splice(i, 1);
        continue;
      }
      m.position.addScaledVector(vel, dt);
      if (!a.dust) vel.y -= dt * 8.7;
      if (a.dust) {
        m.material.opacity = (1 - f) * 0.52;
        m.scale.setScalar(a.size * (0.75 + 1.2 * f));
      } else {
        m.rotation.x += dt * 12;
        m.rotation.z += dt * (vel.x * 8 + 3);
        if (m.position.y < -1.24 && vel.y < 0) {
          m.position.y = -1.24;
          vel.y *= -0.29;
          vel.x *= 0.53;
        }
        const r = a.size * Math.min(1, 5 * (1 - f));
        m.scale.set(r, r * 0.58, r * 0.83);
      }
    }
  }
}
