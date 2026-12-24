const artRange = (a, b) => mix(a, b, Math.random());
// Cached rigid cutouts and 2D lighting for the soft filling.
function layer(w, h = w, read = false) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: read });
}
function ellipse(g, x, y, rx, ry, color, angle = 0) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, angle, 0, tau);
  g.fill();
}
function stops(m, ...colors) {
  colors.forEach((s, i) => m.addColorStop(i / (colors.length - 1), s));
  return m;
}
function radial(g, x, y, r, ...colors) {
  return stops(g.createRadialGradient(x, y, 0, x, y, r), ...colors);
}
function stroke(g, path, color, width) {
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke(path);
}
const crab = layer(800, 800, true),
  body = layer(800),
  cracks = layer(800);
const legSprites = [];
function prepareCrab(image) {
  crab.scale(2, 2);
  crab.drawImage(image, 40, 40, 320, 320);
  // Warm the orange carapace and keep a little of the pearlescent specular.
  let im = crab.getImageData(0, 0, 800, 800),
    v = im.data;
  for (let i = 0; i < v.length; i += 4) {
    if (v[i + 3] < 30) {
      v[i + 3] = 0;
      continue;
    }
    const t = clamp((252 - v[i + 1]) / 154);
    v[i] = v[i] * 0.945;
    v[i + 1] = v[i + 1] * (1 - 0.22 * t);
    v[i + 2] = v[i + 2] * (1 - 0.34 * t) + 11;
  }
  crab.putImageData(im, 0, 0);
  body.scale(2, 2);
  cracks.scale(2, 2);
  body.beginPath();
  body.ellipse(cx, cy, 86, 89, 0, 0, tau);
  body.clip();
  body.drawImage(crab.canvas, 0, 0, 400, 400);
  for (const x of [175, 222]) {
    body.drawImage(crab.canvas, (x - 5) * 2, 229, 21, 15, x - 5, 104, 10.5, 8);
  }
  // Trace each leg up to the joint. Split limbs outside the shell only.
  const paths = [
    [
      [0, 0],
      [200, 0],
      [200, 123],
      [114, 129],
      [75, 126],
      [0, 124],
    ],
    [
      [0, 124],
      [75, 126],
      [114, 129],
      [155, 140],
      [145, 177],
      [95, 168],
      [72, 175],
      [68, 175],
      [59, 173],
      [52, 168],
      [0, 168],
    ],
    [
      [0, 176],
      [72, 175],
      [95, 168],
      [145, 177],
      [139, 200],
      [96, 206],
      [66, 221],
      [56, 222],
      [47, 219],
      [0, 219],
    ],
    [
      [0, 232],
      [54, 227],
      [68, 224],
      [96, 206],
      [139, 200],
      [150, 237],
      [117, 251],
      [76, 289],
      [75, 304],
      [0, 340],
    ],
    [
      [75, 304],
      [76, 289],
      [117, 251],
      [150, 237],
      [202, 249],
      [202, 400],
      [65, 400],
    ],
  ];
  const origins = [
    [108, 92],
    [86, 148],
    [83, 190],
    [82, 244],
    [107, 294],
  ];
  for (let side of [1, -1])
    for (let i = 0; i < 5; i++) {
      const [u, y] = origins[i],
        x = side === 1 ? u : 400 - u;
      let g = layer(380);
      g.scale(2, 2);
      g.translate(95 - x, 95 - y);
      g.beginPath();
      for (let [sx, sy] of paths[i]) g.lineTo(side === 1 ? sx : 400 - sx, sy);
      g.closePath();
      g.clip();
      g.drawImage(crab.canvas, 0, 0, 400, 400);
      g.globalCompositeOperation = "destination-out";
      ellipse(g, cx, cy, 89, 91.6, "#000");
      // Trim the slivers between the two curved rear tips.
      if (i === 3) {
        g.fillRect(side === 1 ? 71 : 180, 281, side === 1 ? 115 : 146, 31);
        g.fillRect(side === 1 ? 68 : 180, 264, side === 1 ? 115 : 149, 17);
      }
      if (i === 4) g.fillRect(side === 1 ? 0 : 320, 268, side === 1 ? 78 : 82, 22);
      legSprites.push({ x, y, hand: !i, texture: g.canvas });
    }
}
let crackVersion = 0;
function makeCracks(p) {
  crackVersion++;
  const g = cracks;
  g.clearRect(0, 0, 400, 400);
  for (let i = 0; i < 10; i++) {
    let t = ((i + Math.random() * 0.42) * tau) / 10,
      x = p.x,
      y = p.y;
    const path = new Path2D();
    path.moveTo(x, y);
    for (let j = 0; j < 12; j++) {
      const a = t + artRange(-0.6, 0.6);
      x += Math.cos(a) * artRange(4, 11);
      y += Math.sin(a) * artRange(4, 11);
      path.lineTo(x, y);
    }
    stroke(g, path, "#ffd99ab0", 2);
    stroke(g, path, "#67250cbb", 1);
  }
  g.globalCompositeOperation = "destination-in";
  g.drawImage(body.canvas, 0, 0, 400, 400);
  g.globalCompositeOperation = "source-over";
}
function bakeShard(a) {
  const g = layer(124);
  g.scale(2, 2);
  g.translate(31 - a.ox, 31 - a.oy);
  const path = new Path2D();
  for (let [x, y] of a.vertices) path.lineTo(x, y);
  path.closePath();
  g.save();
  g.beginPath();
  g.ellipse(cx, cy, 86, 89, 0, 0, tau);
  g.clip();
  // Offset underside makes a fresh broken edge visible when a tile tips up.
  g.translate(0, 1.8);
  g.fillStyle = "#8e331dee";
  g.fill(path);
  g.translate(0, -1.8);
  g.clip(path);
  if (a.dead && a.flip) {
    g.fillStyle = stops(
      g.createLinearGradient(a.ox - 9, a.oy - 9, a.ox + 9, a.oy + 9),
      "#fff2c6",
      "#f8b570",
      "#d35426",
    );
    g.fill(path);
  } else {
    g.drawImage(body.canvas, 0, 0, 400, 400);
    if (a.dead) {
      g.fillStyle = a.depth > 0.52 ? "#b51e0d3a" : "#ffdab31a";
      g.fill(path);
    } else g.drawImage(cracks.canvas, 0, 0, 400, 400);
  }
  stroke(g, path, a.dead ? "#ffdea9aa" : "#ffc97c64", a.dead ? 0.86 : 0.32);
  if (a.dead) {
    const [x, y] = a.vertices[0],
      [u, v] = a.vertices[1];
    g.beginPath();
    g.moveTo(x, y + 1);
    g.lineTo(u, v + 1);
    g.strokeStyle = "#fff1b8bb";
    g.lineWidth = 1.25;
    g.stroke();
  }
  if (a.dead) {
    g.globalAlpha = 0.75;
    for (let j = 0; j < 5; j++)
      ellipse(
        g,
        a.ox + artRange(-9, 9),
        a.oy + artRange(-9, 9),
        artRange(0.25, 0.94),
        artRange(0.2, 0.65),
        j % 2 ? "#fffac8" : "#933820",
      );
  }
  g.restore();
  a.texture = g.canvas;
  a.baked = a.dead;
}
const fieldScale = 0.75,
  grid = Math.round(400 * fieldScale),
  field = layer(grid);
const surface = field.createImageData(grid, grid),
  heightBuffer = new Float32Array(grid * grid),
  tintBuffer = new Float32Array(grid * grid),
  massBuffer = new Float32Array(grid * grid);
function shadeCore() {
  heightBuffer.fill(0);
  massBuffer.fill(0);
  tintBuffer.fill(0);
  depositDough((px, py, mass, height, hue, dent, radius = 19) => {
    const r = radius * fieldScale;
    const cx = px * fieldScale,
      cy = py * fieldScale;
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const k = y * grid + x;
        const q = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
        if (q <= 0) continue;
        const w = 0.054 * mass * q * q * q;
        heightBuffer[k] += height * w;
        tintBuffer[k] += hue * w;
        massBuffer[k] += w;
      }
  });
  for (let k = 0; k < massBuffer.length; k++) {
    const d = massBuffer[k];
    if (d < 0.08) {
      heightBuffer[k] = 0;
      continue;
    }
    heightBuffer[k] *= (0.36 + 0.64 * easeContact(clamp((d - 0.082) / 0.338))) / d;
    tintBuffer[k] /= d;
  }
  const data = surface.data;
  data.fill(0);
  for (let k = grid; k < heightBuffer.length - grid; k++) {
    const h = heightBuffer[k];
    if (!h) continue;
    const dx = heightBuffer[k + 1] - heightBuffer[k - 1],
      dy = heightBuffer[k + grid] - heightBuffer[k - grid];
    const light = (0.4 * dx + 0.68 * dy + 0.12) / Math.sqrt(0.04 + dx * dx + dy * dy);
    const shade = 0.68 + 0.49 * light;
    const m = tintBuffer[k],
      o = k * 4;
    data[o] = 255 * shade;
    data[o + 1] = (213 - 114 * m) * shade;
    data[o + 2] = (124 - 107 * m) * shade;
    data[o + 3] = 255;
  }
  field.putImageData(surface, 0, 0);
  dirty = false;
}
const scene = layer(800),
  back = layer(800);
function eyes(g) {
  for (const b of solidVertices)
    if (b.eye) {
      const x = b.x,
        y = b.y - 5;
      ellipse(g, x, y + 2, 5.2, 4.5, "#732c1480");
      ellipse(g, x, y, 4.35, 4.3, radial(g, x - 1, y - 1, 5, "#694731", "#241811", "#110a06"));
      ellipse(g, x - 1.6, y - 1.8, 1.47, 1.15, "#fff8e6ed", -0.45);
      ellipse(g, x + 2.3, y + 1.5, 0.7, 0.5, "#ffdaa5ae");
    }
}
function tile(g, a) {
  if (!a.texture || a.baked !== a.dead) bakeShard(a);
  const z = a.z || 0;
  g.save();
  g.translate(a.x, a.y - 0.73 * z);
  g.rotate(a.angle);
  g.scale(a.scale, a.scale * Math.cos(a.tilt));
  if (a.dead) g.globalAlpha = a.embedded ? 0.64 : 0.9;
  g.drawImage(a.texture, -31, -31, 62, 62);
  g.restore();
}
// Prepare the cut surfaces once for this shell, before the first impact.
let prepared = false;
function prepareFragments() {
  scene.setTransform(2, 0, 0, 2, 0, 0);
  for (const a of cells) {
    const piece = { ...a, dead: true, angle: a.spin * 0.5 };
    bakeShard(piece);
    a.fragment = piece.texture;
    if (!prepared) tile(scene, piece);
  }
  if (!prepared) {
    // Prime the actual drawing paths on offscreen layers. No synthetic input,
    // sound, broken tiles, or changes to the user's material state.
    shadeCore(0);
    eyes(scene);
    dirty = true;
    prepared = true;
  }
}
function drawLeg(g, a) {
  g.save();
  if (a.kind === "legShard") g.globalAlpha = 0.98 - 0.5 * a.sink;
  g.translate(a.x, a.y - (a.z || 0) * 0.73);
  g.rotate(a.angle);
  if (a.crush) g.scale(a.crush, a.crush);
  g.translate(-a.pivotX, -a.pivotY);
  if (a.path) g.clip(a.path);
  g.drawImage(a.texture, -95, -95, 190, 190);
  g.restore();
}
function renderCrab(now) {
  const g = scene;
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, 400, 400);
  for (const a of limbs) if (a.kind === "limb") drawLeg(g, a);
  if (brokenAt === null) {
    g.drawImage(body.canvas, 0, 0, 400, 400);
    eyes(g);
    for (const h of hands.values()) {
      if (!h.lid || h.moved) continue;
      let { x, y } = h.start;
      let t = clamp((now - h.time) / 560);
      const r = 22 + t * 28;
      g.save();
      g.beginPath();
      g.arc(x, y, r, 0, tau);
      g.clip();
      // The pressed patch sinks before the brittle surface gives way.
      g.drawImage(
        crab.canvas,
        2 * (x - r),
        2 * (y - r),
        r * 4,
        r * 4,
        x - r,
        y - r + t * 3,
        r * 2,
        r * 2,
      );
      const m = g.createRadialGradient(x + 6, y + 7, 0, x, y, r);
      m.addColorStop(0, "#b5271255");
      m.addColorStop(0.51, "#9c250952");
      m.addColorStop(0.68, "#ffeeaf6e");
      m.addColorStop(1, "#ffd78200");
      ellipse(g, x, y, r, r, m);
      if (t > 0.38) {
        g.globalAlpha = (t - 0.38) * 1.45;
        g.drawImage(cracks.canvas, 0, 0, 400, 400);
      }
      g.restore();
    }
  }
  if (brokenAt !== null || legVertices.length) {
    for (const a of cells) if (a.embedded && !a.z) tile(g, a);
    if (dirty) shadeCore(now);
    g.drawImage(field.canvas, 0, 0, 400, 400);
    for (const a of limbs) if (a.kind === "legShard") drawLeg(g, a);
    if (brokenAt !== null) for (const a of cells) if (!a.dead) tile(g, a);
    for (const a of cells) if (a.dead && (!a.embedded || a.z)) tile(g, a);
    if (brokenAt !== null) eyes(g);
    for (const c of chips) {
      g.save();
      g.translate(c.x, c.y - (c.z || 0));
      g.rotate(c.angle);
      g.scale(c.r, c.r * (0.4 + c.tint * 0.7));
      g.fillStyle = c.tint > 0.58 ? "#e34d19" : c.tint > 0.2 ? "#b5320b" : "#f88839";
      g.beginPath();
      g.moveTo(-1, -0.6);
      g.lineTo(0.25, -0.84);
      g.lineTo(0.61, 0.05);
      g.lineTo(1, 0.42);
      g.lineTo(-0.89, 0.8);
      g.closePath();
      g.fill();
      g.strokeStyle = "#ffc18eaa";
      g.lineWidth = 0.19;
      g.stroke();
      g.restore();
    }
  }
  if (roe.drops.length) paintRoe(g);
  const shake = brokenAt === null ? 0 : clamp(1 - (now - brokenAt) / 125);
  ctx.save();
  ctx.translate(0, Math.sin(now * 0.1) * shake * 1.2);
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = brokenAt === null ? 12 : 6;
  ctx.shadowBlur = brokenAt === null ? 16 : 9;
  ctx.shadowColor = "#5326098c";
  ctx.drawImage(g.canvas, 0, 0, 400, 400);
  ctx.restore();
}
