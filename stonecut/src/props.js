import * as T from "three";
import { randomSource } from "./stone.js";
import { canvas, texture } from "./art.js";
import gemShader from "./gem.glsl";
import steelShader from "./steel.glsl";
const tau = 2 * Math.PI,
  rand = randomSource(874);
export function lights(scene, renderer) {
  const env = canvas(512, 256);
  env.fillStyle = "#5b3420";
  env.fillRect(0, 0, 512, 256);
  for (const [x, y, w, h, color] of [
    [0, 16, 512, 62, "#e6cb9d"],
    [6, 0, 115, 147, "#fff1d9"],
    [69, 0, 32, 203, "#fff9ef"],
    [133, 56, 51, 159, "#352e28"],
    [191, 0, 24, 189, "#fff5d3"],
    [226, 0, 14, 210, "#e69b4e"],
    [288, 0, 6, 163, "white"],
    [321, 0, 45, 161, "#ebf9ff"],
    [374, 0, 17, 256, "#8198aa"],
    [417, 91, 39, 87, "white"],
    [466, 0, 25, 215, "#10192a"],
  ]) {
    env.fillStyle = color;
    env.fillRect(x, y, w, h);
  }
  const studio = texture(env),
    pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(studio).texture;
  pm.dispose();
  studio.dispose();
  scene.add(new T.HemisphereLight(0xfff5e7, 0xb06638, 1.02));
  for (const [color, p, x, y, z] of [
    [0xffe6bd, 2.47, -3, 4, 2],
    [0xffe0ad, 2.51, 3, 1, -2],
    [0xffa263, 1.05, -3, -1, -1],
  ]) {
    const l = new T.DirectionalLight(color, p);
    l.position.set(x, y, z);
    scene.add(l);
  }
}
function wood() {
  const c = canvas(512, 512);
  c.fillStyle = "#875630";
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1400; i++) {
    let x = rand() * 550 - 16;
    c.strokeStyle = rand() > 0.54 ? "rgba(49,22,8,.27)" : "rgba(229,177,112,.18)";
    c.lineWidth = 0.25 + rand() * 2.9;
    c.beginPath();
    const s = rand() * 13,
      a = rand() * 2;
    for (let y = -20; y <= 540; y += 6)
      c.lineTo(x + 6 * Math.sin(y * 0.013 + x * 0.009 + a) + s * Math.sin(y * 0.021 + x * 0.015), y);
    c.stroke();
  }
  const g = c.createLinearGradient(0, 0, 0, 512);
  ["#382618", "#bb8143", "#9b5a24", "#cc905d", "#553922"].forEach((s, i) => g.addColorStop(i / 4, s));
  c.fillStyle = g;
  c.globalAlpha = 0.51;
  c.fillRect(0, 0, 512, 512);
  const wear = randomSource(767);
  for (let i = 0; i < 320; i++) {
    const x = wear() * 512,
      y = wear() * 512;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + wear() ** 3 * 42, y + wear() * 16 - 8);
    c.lineWidth = 0.7 + wear() * 2;
    c.strokeStyle = wear() < 0.38 ? "#f6d49d90" : "#311908b0";
    c.stroke();
  }
  return texture(c);
}
function brush() {
  const c = canvas(256);
  c.fillStyle = "#dddddd";
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    c.fillStyle = rand() > 0.5 ? "rgba(255,255,255,.34)" : "rgba(81,92,113,.16)";
    c.fillRect(0, rand() * 256, 256, rand() * 1.4);
  }
  return texture(c);
}
function batteredSteel() {
  const c = canvas(256),
    random = randomSource(4163);
  c.fillStyle = "#959699";
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = random() * 256,
      y = random() * 256;
    const bright = random() > 0.53;
    c.fillStyle = bright ? "#d2d1c53d" : "#30303447";
    c.beginPath();
    c.ellipse(x, y, 0.55 + random() ** 5 * 10, 0.45 + random() ** 4 * 5, random() * Math.PI, 0, tau);
    c.fill();
    if (i % 6 === 0) {
      c.strokeStyle = bright ? "#f4eddfaa" : "#302e2d77";
      c.lineWidth = 0.6 + random();
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + random() * 41 - 18, y + random() * 33 - 12);
      c.stroke();
    }
  }
  const surface = texture(c);
  return new T.MeshStandardMaterial({
    map: surface,
    metalness: 0.71,
    roughness: 0.6,
    bumpMap: surface,
    bumpScale: 0.016,
  });
}
export function chisel() {
  const tool = new T.Group();
  const mat = (color, metalness, roughness, map = null) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, map, envMapIntensity: 1.6 });
  const grain = brush();
  const iron = mat(0x525762, 0.78, 0.51, grain),
    black = mat(0x272330, 0.6, 0.37),
    oak = mat(0xfff6e9, 0.02, 0.74, wood()),
    steel = mat(0x989da6, 0.8, 0.41, grain);
  const add = (g, m) => {
    const a = new T.Mesh(g, m);
    tool.add(a);
    return a;
  };
  function turn(points, material, count = 48) {
    const g = new T.LatheGeometry(
      points.map(([y, r]) => new T.Vector2(r, y)),
      count,
    );
    return add(g, material);
  }
  function band(y, r, h, m) {
    const t = Math.min(h * 0.25, 0.007);
    return turn(
      [
        [y, r - 0.014],
        [y + t, r],
        [y + h - t, r],
        [y + h, r - 0.012],
      ],
      m,
    );
  }
  // Hardened steel octagonal shank with a flared ground edge. Local zero is the cutting lip.
  function blade(a, b, section) {
    const m = new T.ShaderMaterial({
      uniforms: { section: { value: section }, grain: { value: grain } },
      vertexShader: `varying vec2 coords;varying vec3 norm;
    void main(){coords=uv;norm=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: steelShader,
    });
    const ring = ([y, x, z, f]) => [
      [x * f, y, z],
      [-x * f, y, z],
      [-x, y, z * f],
      [-x, y, -z * f],
      [-x * f, y, -z],
      [x * f, y, -z],
      [x, y, -z * f],
      [x, y, z * f],
    ];
    const p = ring(a),
      q = ring(b),
      v = [],
      uv = [];
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      v.push(...p[i], ...q[i], ...p[j], ...p[j], ...q[i], ...q[j]);
      uv.push(0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    m.side = T.DoubleSide;
    add(g, m);
  }
  const tip = [0, 0.123, 0.003, 0.92],
    bevel = [0.069, 0.123, 0.035, 0.86],
    neck = [0.26, 0.08, 0.062, 0.54],
    top = [0.812, 0.082, 0.068, 0.47];
  blade(tip, bevel, 0);
  blade(bevel, neck, 1);
  blade(neck, top, 2);
  turn(
    [
      [0.73, 0.078],
      [0.765, 0.103],
      [0.806, 0.105],
      [0.84, 0.086],
    ],
    steel,
  );
  turn(
    [
      [0.785, 0.08],
      [0.8, 0.125],
      [0.824, 0.134],
      [0.943, 0.134],
      [0.958, 0.115],
    ],
    iron,
  );
  band(0.801, 0.132, 0.014, steel);
  band(0.933, 0.14, 0.025, black);
  turn(
    [
      [0.95, 0.128],
      [0.968, 0.146],
      [1.02, 0.161],
      [1.067, 0.158],
      [1.16, 0.144],
      [1.32, 0.142],
      [1.54, 0.175],
      [1.642, 0.179],
      [1.704, 0.162],
      [1.736, 0.134],
    ],
    oak,
    16,
  );
  band(1.69, 0.173, 0.025, black);
  turn(
    [
      [1.703, 0.164],
      [1.718, 0.16],
      [1.774, 0.156],
      [1.788, 0.129],
    ],
    iron,
  );
  turn(
    [
      [1.767, 0.13],
      [1.785, 0.156],
      [1.811, 0.182],
      [1.852, 0.183],
      [1.87, 0.162],
      [1.876, 0],
    ],
    iron,
  );
  // Battered flat striking face and a rolled steel lip.
  band(1.844, 0.182, 0.013, steel);
  const face = add(new T.CylinderGeometry(0.153, 0.16, 0.014, 32), batteredSteel());
  face.position.y = 1.872;
  return tool;
}
export const collection = [
  { name: "紫水晶", price: 80, color: "#b46aff" },
  { name: "黄玉", price: 150, color: "#ffa325" },
  { name: "祖母绿", price: 280, color: "#0da568" },
  { name: "蓝宝石", price: 460, color: "#318aff" },
  { name: "红宝石", price: 750, color: "#fc214f" },
  { name: "星钻", price: 1280, color: "#88f4ff" },
];
export function gem(type, cut = "round") {
  const v = [],
    colors = [],
    base = new T.Color(type.color).convertLinearToSRGB();
  const diamond = type === collection[5],
    sides = diamond ? 16 : 8;
  const ring = (z, r, o) =>
    Array.from({ length: sides }, (_, i) => [
      r * Math.cos(((i + o) * tau) / sides),
      r * Math.sin(((i + o) * tau) / sides),
      z,
    ]);
  const tip = [0.12, -0.06, -0.96],
    low = ring(-0.09, 0.99, 0.5),
    high = ring(0, 1, 0.5),
    mid = ring(0.34, 0.71, 0),
    table = ring(0.47, 0.45, 0.5);
  function tri(a, b, c, l) {
    v.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) {
      let brightness = l + (rand() - 0.4) * 0.36;
      const col = base
        .clone()
        .multiplyScalar(brightness)
        .lerp(new T.Color(1, 1, 1), Math.max(0, (l - 1) * 0.78));
      colors.push(col.r, col.g, col.b);
    }
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides,
      k = (i + sides - 1) % sides;
    tri(tip, low[j], low[i], 0.32 + rand() * 0.96);
    tri(low[i], low[j], high[i], 0.64);
    tri(high[i], low[j], high[j], 1.55);
    tri(high[k], high[i], mid[i], 0.24 + rand() * 0.89);
    tri(high[i], mid[j], mid[i], i === 2 ? 1.94 : 0.66 + rand() * 0.74);
    tri(mid[i], mid[j], table[i], 0.32 + rand() * 0.95);
    tri(mid[i], table[i], table[k], i === 3 ? 1.67 : 0.73 + rand() * 0.61);
    tri(table[i], table[j], [0, 0, 0.47], 0.58 + rand() * 0.45);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("cutSpace", new T.Float32BufferAttribute(v, 3));
  for (let i = 0; i < v.length; i += 3) {
    const x = v[i],
      y = v[i + 1];
    if (cut === "step") {
      const stretch = Math.hypot(x, y) / (Math.max(Math.abs(x), Math.abs(y)) || 1);
      v[i] *= 1 + 0.77 * (stretch - 1);
      v[i + 1] *= 1 + 0.77 * (stretch - 1);
    } else if (cut === "pear") {
      v[i] *= 0.91 - 0.46 * y;
      v[i + 1] += y > 0 ? 0.23 * y * y : 0;
    } else if (cut === "marquise") {
      v[i] *= 1 - 0.46 * Math.abs(y);
      v[i + 1] *= 1.13;
    }
  }
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("tint", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const m = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      buried: { value: 1 },
      polish: { value: -2 },
      body: { value: base },
      diamond: { value: diamond ? 1 : 0 },
    },
    vertexShader: `attribute vec3 tint, cutSpace;
    varying vec3 col,N,P,viewLocal,normalLocal,worldPos;
    void main(){
      col=tint;N=normalMatrix*normal;P=cutSpace;worldPos=(modelMatrix*vec4(position,1.)).xyz;
      viewLocal=vec3(0.,0.,-1.)*normalMatrix;
      normalLocal=normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: gemShader,
  });
  return new T.Mesh(g, m);
}
