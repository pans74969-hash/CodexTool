const $ = (x) => document.querySelector(x),
  c = $("canvas"),
  g = layer(1000),
  img = new Image(),
  N = 400,
  rand = Math.random,
  cl = (x, a, b) => Math.max(a, Math.min(b, x)),
  dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function layer(w) {
  let l = document.createElement("canvas");
  l.width = l.height = w;
  return l.getContext("2d");
}
const src = layer(800),
  shell = layer(800),
  juice = layer(500),
  f = new Float32Array(250000),
  pix = juice.createImageData(500, 500),
  fract = layer(800),
  base = layer(800);
let cells,
  balls,
  chips,
  hands = new Map(),
  ox,
  oy,
  kick,
  ac,
  on = true,
  last = 0,
  active = false;
fract.scale(2, 2);
base.scale(2, 2);
function init() {
  clearWarp();
  fract.clearRect(0, 0, 400, 400);
  base.clearRect(0, 0, 400, 400);
  hands.clear();
  ox = oy = kick = 0;
  balls = [];
  chips = [];
  cells = [];
  $("#tip").textContent = "轻点碎壳 · 按住拉开";
  for (let i = 0; i < 21; i++)
    for (let j = 0; j < 21; j++)
      cells.push({
        x: ((i + 0.1 + 0.8 * rand()) * N) / 21,
        y: ((j + 0.1 + 0.8 * rand()) * N) / 21,
      });
  for (let a of cells) {
    let p = [
      [0, 0],
      [N, 0],
      [N, N],
      [0, N],
    ];
    for (let b of cells) {
      if (a === b) continue;
      let d = ([x, y]) =>
          (x - (a.x + b.x) / 2) * (b.x - a.x) +
          (y - (a.y + b.y) / 2) * (b.y - a.y),
        q = [];
      p.forEach((v, i) => {
        let w = p[(i + 1) % p.length],
          u = d(v),
          t = d(w);
        if (u <= 0) q.push(v);
        if (u > 0 != t > 0)
          q.push(v.map((z, k) => z + ((w[k] - z) * u) / (u - t)));
      });
      p = q;
    }
    a.path = new Path2D();
    p.forEach((v) => a.path.lineTo(...v));
    a.path.closePath();
  }
  rebuild();
  wake();
}
function rebuild() {
  shell.setTransform(2, 0, 0, 2, 0, 0);
  shell.clearRect(0, 0, N, N);
  shell.drawImage(src.canvas, 0, 0, N, N);
  shell.globalCompositeOperation = "source-atop";
  shell.drawImage(fract.canvas, 0, 0, N, N);
  for (let a of cells)
    if (a.dead) {
      shell.globalCompositeOperation = "source-atop";
      shell.lineWidth = 4;
      shell.strokeStyle = "#79200d";
      shell.stroke(a.path);
      shell.lineWidth = 2;
      shell.strokeStyle = "#ffd08a";
      shell.stroke(a.path);
      shell.globalCompositeOperation = "destination-out";
      shell.fill(a.path);
    }
  shell.globalCompositeOperation = "source-over";
}
function hit(p) {
  return (
    p.x >= 0 &&
    p.x < N &&
    p.y >= 0 &&
    p.y < N &&
    shell.getImageData(p.x * 2, p.y * 2, 1, 1).data[3] > 70
  );
}
function fx(crack) {
  let now = performance.now();
  if (now - last < 55) return;
  last = now;
  try {
    if (window.dy?.vibrateShort) dy.vibrateShort({});
    else navigator.vibrate?.(crack ? 22 : 9);
  } catch {}
  if (!on || !ac) return;
  for (let i = 0; i < (crack ? 9 : 2); i++) {
    let t = ac.currentTime + rand() * 0.085,
      d = 0.025 + rand() * 0.055,
      v = ac.createGain(),
      o;
    if (crack && i < 7) {
      let b = ac.createBuffer(1, Math.ceil(d * ac.sampleRate), ac.sampleRate),
        z = b.getChannelData(0);
      for (let j = 0; j < z.length; j++) z[j] = rand() * 2 - 1;
      o = ac.createBufferSource();
      o.buffer = b;
      let h = ac.createBiquadFilter();
      h.type = "bandpass";
      h.frequency.value = 800 + rand() * 5100;
      o.connect(h).connect(v);
    } else {
      o = ac.createOscillator();
      o.frequency.setValueAtTime(150 + rand() * 150, t);
      o.frequency.exponentialRampToValueAtTime(crack ? 62 : 650, t + d);
      o.connect(v);
    }
    v.gain.setValueAtTime(0.17, t);
    v.gain.exponentialRampToValueAtTime(0.001, t + d);
    v.connect(ac.destination);
    o.start(t);
    o.stop(t + d);
  }
}
const tau = Math.PI * 2;
function fissure(x, y, t, len, width) {
  let path = new Path2D();
  path.moveTo(x, y);
  for (let i = 0; i < len; i++) {
    let a = t + (rand() - 0.5) * 1.55,
      d = 4 + rand() * 6;
    x += Math.cos(a) * d;
    y += Math.sin(a) * d;
    path.lineTo(x, y);
    if (width > 1 && i === 4)
      fissure(x, y, t + (rand() < 0.5 ? 1 : -1), 4, 0.85);
  }
  fract.save();
  fract.lineJoin = "round";
  fract.translate(0.8, 1);
  fract.strokeStyle = "#ffe8a9";
  fract.lineWidth = width;
  fract.stroke(path);
  fract.translate(-0.8, -1);
  fract.strokeStyle = "#721a07";
  fract.stroke(path);
  fract.restore();
}
function pearl(ctx, x, y, r) {
  let m = ctx.createRadialGradient(x - r * 0.35, y - r * 0.46, 0, x, y, r);
  m.addColorStop(0, "#fffbcc");
  m.addColorStop(0.22, "#ffdc60");
  m.addColorStop(0.68, "#ff9800");
  m.addColorStop(1, "#cc5100");
  ctx.fillStyle = m;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fill();
}
function smash(p) {
  if (!hit(p)) return false;
  for (let i = 0; i < 9; i++)
    fissure(
      p.x,
      p.y,
      ((i + rand() * 0.64) * tau) / 9,
      8 + rand() * 4,
      1.3 + rand() * 0.8,
    );
  let now = performance.now();
  for (let a of cells)
    if (
      !a.dead &&
      (dist(a, p) < 31 + rand() * 10 ||
        shell.isPointInPath(a.path, p.x * 2, p.y * 2))
    ) {
      a.dead = true;
      let dx = a.x - p.x,
        dy = a.y - p.y;
      base.save();
      base.clip(a.path);
      base.fillStyle = "#e87706";
      base.fillRect(a.x - 35, a.y - 35, 70, 70);
      for (let i = 0; i < 45; i++)
        pearl(
          base,
          a.x + rand() * 32 - 16,
          a.y + rand() * 32 - 16,
          1 + rand() * 4,
        );
      base.restore();
      chips.push({
        a,
        dx: dx * 1.6 + rand() * 23 - 12,
        dy: dy * 1.6 + rand() * 23 - 12,
        h: 25 + rand() * 39,
        spin: rand() * 6 - 3,
        time: now + dist(a, p) * 1.3,
        scale: 0.43 + rand() * 0.35,
      });
      for (let j = 0; j < 2; j++)
        spawn(a.x, a.y, 10 + rand() * 11, dx * 0.044, dy * 0.044, now + 85);
    }
  spawn(p.x, p.y, 29, 0, 0, now + 85);
  for (let i = 0; i < 11; i++) {
    let t = rand() * tau,
      v = 3 + rand() * 7;
    spawn(p.x, p.y, 2 + rand() * 4, v * Math.cos(t), v * Math.sin(t), now);
  }
  chips = chips.slice(-70);
  balls = balls.slice(-450);
  rebuild();
  kick = 1;
  fx(true);
  $("#tip").textContent = "双指拉开 · 往回揉一揉";
  return true;
}
function spawn(x, y, r, vx, vy, time) {
  balls.push({ x, y, r, vx, vy, time, seed: rand() * 8 });
}
let prev = 0;
function fluid(now, dt) {
  f.fill(0);
  let moving = false;
  for (let b of balls) {
    let t = cl((now - b.time) / 320, 0, 1),
      decay = 0.83 ** dt;
    b.x = cl(b.x + (b.vx * (1 - decay)) / 0.17, -28, 428);
    b.y = cl(b.y + (b.vy * (1 - decay)) / 0.17, -28, 428);
    b.vx *= decay;
    b.vy *= decay;
    moving ||= t < 1 || Math.abs(b.vx) + Math.abs(b.vy) > 0.03;
    let X = b.x + 50,
      Y = b.y + 50,
      R = b.r * (0.3 + 1.36 * t * (2 - t) + 0.22 * Math.sin(t * Math.PI)),
      inv = 1 / (R * R);
    for (let y = Math.max(0, Math.floor(Y - R)); y <= Math.min(499, Y + R); y++)
      for (
        let x = Math.max(0, Math.floor(X - R));
        x <= Math.min(499, X + R);
        x++
      ) {
        let w = 1 - ((x - X) ** 2 + (y - Y) ** 2) * inv;
        if (w > 0) f[y * 500 + x] += w * w;
      }
  }
  let data = pix.data;
  data.fill(0);
  for (let i = 501; i < 249499; i++)
    if (f[i] > 0.29) {
      let u = f[i],
        x = i % 500,
        y = (i / 500) | 0;
      let n = Math.sin(0.31 * x + 0.18 * y) + Math.cos(0.38 * y - 0.21 * x),
        k = 0.65 + u;
      let dx = (f[i + 1] - f[i - 1]) / k + 0.019 * n,
        dy =
          (f[i + 500] - f[i - 500]) / k + 0.019 * Math.cos(0.64 * x + 0.3 * y);
      let l = (dx + dy) / Math.sqrt(0.009 + dx * dx + dy * dy);
      let spec =
        Math.max(
          0,
          (0.09 + 0.62 * dx + 0.55 * dy) /
            Math.sqrt(0.09 ** 2 + dx * dx + dy * dy) /
            1.299,
        ) ** 27;
      let t = Math.min(1, (u - 0.29) * 2.4),
        a = 180 * spec;
      data[i * 4] = 188 + 60 * t + 36 * l + a;
      data[i * 4 + 1] = 48 + 94 * t + 42 * l + a + 9 * n;
      data[i * 4 + 2] = 4 + 5 * t + a + 10 * l;
      data[i * 4 + 3] = Math.min(255, (u - 0.29) * 2500);
    }
  juice.putImageData(pix, 0, 0);
  g.save();
  g.shadowColor = "#73300388";
  g.shadowBlur = 5;
  g.shadowOffsetY = 4;
  g.drawImage(juice.canvas, -50, -50);
  g.restore();
  for (let b of balls)
    if (b.r > 9) {
      let r = cl((now - b.time) / 250, 0, 1);
      for (let j = 0; j < 3; j++) {
        let a = b.seed + j * 2.4;
        pearl(
          g,
          b.x + Math.cos(a) * b.r * 0.65 * r,
          b.y + Math.sin(a) * b.r * 0.65 * r,
          (1.6 + 1.1 * Math.sin(a)) * r,
        );
      }
    }
  return moving;
}
function wake() {
  if (!active) {
    active = true;
    requestAnimationFrame(draw);
  }
}
function draw(now) {
  let dt = cl((now - prev) / 16.67, 0.3, 3);
  prev = now;
  active = false;
  if (!dirty) {
    renderWarp(now);
    return;
  }
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, 500, 500);
  g.translate(50 + ox, 50 + oy + kick * 2);
  kick *= 0.68;
  g.drawImage(base.canvas, 0, 0, N, N);
  g.save();
  g.shadowColor = "#5b230962";
  g.shadowOffsetY = 15;
  g.shadowOffsetX = 5;
  g.shadowBlur = 15;
  g.drawImage(shell.canvas, 0, 0, N, N);
  g.restore();
  let moving = balls.length && fluid(now, dt);
  for (let b of chips) {
    let t = cl((now - b.time) / 490, 0, 1),
      v = 1 - (1 - t) ** 2,
      z = 4 * t * (1 - t) * b.h,
      s = 1 - v * (1 - b.scale),
      a = b.a;
    let x = a.x + b.dx * v,
      y = a.y + b.dy * v;
    g.save();
    g.translate(x, y - z);
    g.rotate(v * b.spin);
    g.scale(s, s * Math.cos(t * tau));
    g.translate(-a.x, -a.y);
    g.shadowColor = "#59210088";
    g.shadowBlur = 2 + z * 0.2;
    g.shadowOffsetY = 4 + z;
    g.fillStyle = "#ab410d";
    g.fill(a.path);
    g.shadowColor = "transparent";
    g.clip(a.path);
    g.translate(0, -2);
    if (t > 0.32 && t < 0.59) {
      g.fillStyle = "#ffad52";
      g.fill(a.path);
    } else g.drawImage(src.canvas, 0, 0, N, N);
    g.strokeStyle = "#ffe9ab";
    g.lineWidth = 2;
    g.stroke(a.path);
    g.restore();
    if (t < 1) moving = true;
  }

  raw = g.getImageData(0, 0, 1000, 1000).data;
  dirty = moving || kick > 0.01;
  renderWarp(now);
  if (dirty) wake();
}
const out = c.getContext("2d"),
  size = 800,
  step = 4,
  W = size / step + 1,
  unit = size / 500;
c.width = c.height = size;
let U,
  V,
  T,
  S,
  raw,
  dirty = true,
  returning = 0,
  clock = 0;
const frame = out.createImageData(size, size);
function clearWarp() {
  U = new Float32Array(W * W);
  V = U.slice();
  T = U.slice();
  S = U.slice();
  dirty = true;
  returning = 0;
}
function sample(a, x, y) {
  let i = x | 0,
    j = y | 0,
    k = i + j * W,
    u = x - i,
    v = y - j;
  return (
    (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) +
    (a[k + W] * (1 - u) + a[k + W + 1] * u) * v
  );
}
function material(p) {
  let x = cl(((p.x + 50) * unit) / step, 0, W - 1.001),
    y = cl(((p.y + 50) * unit) / step, 0, W - 1.001);
  return { x: p.x + sample(U, x, y) / unit, y: p.y + sample(V, x, y) / unit };
}
// Advect rest coordinates in small steps. Nearby contact points pin the opposite side.
function pull(a, p) {
  const n = Math.ceil(dist(a.p, p) / 5);
  if (!n) return;
  const dx = (p.x - a.p.x) / n,
    dy = (p.y - a.p.y) / n;
  const others = [...hands.values()].filter((h) => h !== a);
  for (let m = 1; m <= n; m++) {
    const X = a.p.x + m * dx,
      Y = a.p.y + m * dy;
    const rad = a.radius;
    for (let j = 0, k = 0; j < W; j++)
      for (let i = 0; i < W; i++, k++) {
        let x = (i * step) / unit - 50,
          y = (j * step) / unit - 50,
          r = ((x - X) ** 2 + (y - Y) ** 2) / (rad * rad);
        if (r >= 1) {
          T[k] = U[k];
          S[k] = V[k];
          continue;
        }
        let w = (1 - r) ** 3;
        for (let h of others) {
          let d = (x - h.p.x) ** 2 + (y - h.p.y) ** 2;
          w *= d / (d + r * rad * rad + 0.001);
        }
        // Thin the trailing bridge under tension, thicken it on a reverse stroke.
        let len = Math.hypot(dx, dy),
          nx = -dy / len,
          ny = dx / len;
        let along = ((x - X) * dx + (y - Y) * dy) / len,
          across = (x - X) * nx + (y - Y) * ny;
        let pinch =
          cl(((-along * across) / (rad * rad)) * 1.9, -0.32, 0.32) * len * w;
        let sx = cl(i - ((dx * w - pinch * nx) * unit) / step, 0, W - 1.001),
          sy = cl(j - ((dy * w - pinch * ny) * unit) / step, 0, W - 1.001);
        T[k] = sample(U, sx, sy) - dx * w * unit;
        S[k] = sample(V, sx, sy) - dy * w * unit;
      }
    [U, T] = [T, U];
    [V, S] = [S, V];
  }
  a.p = p;
}
function renderWarp(now) {
  let dt = cl(now - clock, 1, 45);
  clock = now;
  if (!hands.size && returning > 0) {
    let q = Math.min(returning, dt),
      f = Math.exp(
        -0.275 *
          (Math.exp(-(540 - returning) / 145) -
            Math.exp(-(540 - returning + q) / 145)),
      );
    for (let k = 0; k < U.length; k++) {
      U[k] *= f;
      V[k] *= f;
    }
    returning -= q;
  }
  let dst = frame.data;
  for (let y = 0; y < size; y++) {
    let j = y >> 2,
      v = (y & 3) * 0.25;
    for (let i = 0; i < W - 1; i++) {
      let k = j * W + i,
        u0 = U[k] * (1 - v) + U[k + W] * v,
        v0 = V[k] * (1 - v) + V[k + W] * v;
      let du = (U[k + 1] * (1 - v) + U[k + W + 1] * v - u0) * 0.25,
        dv = (V[k + 1] * (1 - v) + V[k + W + 1] * v - v0) * 0.25;
      let shade = cl(1 - 0.12 * du - 0.08 * dv, 0.82, 1.14);
      for (let b = 0; b < 4; b++) {
        let x = i * 4 + b,
          xx = ((x + u0 + b * du) / unit) * 2,
          yy = ((y + v0 + b * dv) / unit) * 2,
          o = (y * size + x) * 4;
        if (xx < 0 || yy < 0 || xx >= 999 || yy >= 999) {
          dst[o + 3] = 0;
          continue;
        }
        let h = xx | 0,
          l = yy | 0,
          t = (l * 1000 + h) * 4,
          rx = xx - h,
          ry = yy - l;
        for (let z = 0; z < 4; z++, t++)
          dst[o + z] =
            ((raw[t] + (raw[t + 4] - raw[t]) * rx) * (1 - ry) +
              (raw[t + 4000] + (raw[t + 4004] - raw[t + 4000]) * rx) * ry) *
            (z === 3 ? 1 : shade);
      }
    }
  }
  out.putImageData(frame, 0, 0);
  if (returning > 0 && !hands.size) wake();
}
function pos(e) {
  let r = c.getBoundingClientRect();
  return {
    x: cl(((e.clientX - r.left) * 500) / r.width - 50, -14, 414),
    y: cl(((e.clientY - r.top) * 500) / r.height - 50, -25, 425),
  };
}
function breakAt(a) {
  if (!a.hard || a.broken) return;
  a.broken = smash(a.anchor);
  dirty = true;
  wake();
}
c.onpointerdown = (e) => {
  if (!cells || e.button > 0) return;
  let p = pos(e),
    anchor = material(p),
    hard = hit(anchor) && !balls.some((b) => dist(b, anchor) < b.r * 0.7);
  if (!hard && !balls.some((b) => dist(b, anchor) < 32)) return;
  try {
    ac ??= new AudioContext();
    ac.resume();
  } catch {}
  c.setPointerCapture(e.pointerId);
  let a = {
    p,
    start: p,
    anchor,
    hard,
    moved: false,
    radius: dist(anchor, { x: 200, y: 200 }) < 112 ? 156 : 116,
  };
  hands.set(e.pointerId, a);
  if (hard) a.timer = setTimeout(() => breakAt(a), 185);
  else fx(false);
  returning = 0;
};
c.onpointermove = (e) => {
  let a = hands.get(e.pointerId);
  if (!a) return;
  let p = pos(e);
  if (!a.moved && dist(a.start, p) < 2.5) return;
  a.moved = true;
  if (dist(a.start, p) > 15) breakAt(a);
  if (balls.length) {
    let m = material(a.p),
      dx = cl(p.x - a.p.x, -8, 8),
      dy = cl(p.y - a.p.y, -8, 8);
    for (let b of balls) {
      let w = Math.max(0, 1 - dist(m, b) / 48);
      if (!w) continue;
      b.vx = cl(b.vx + dx * w * 0.045, -1.7, 1.7);
      b.vy = cl(b.vy + dy * w * 0.045, -1.7, 1.7);
      dirty = true;
    }
  }
  pull(a, p);
  if (performance.now() - last > 195 && dist(a.start, p) > 10) fx(false);
  wake();
};
c.onpointerup =
  c.onpointercancel =
  c.onlostpointercapture =
    (e) => {
      let a = hands.get(e.pointerId);
      if (!a) return;
      clearTimeout(a.timer);
      if (e.type === "pointerup") {
        if (a.moved) pull(a, pos(e));
        else if (a.hard) breakAt(a);
        else {
          let edge = cells
            .filter((b) => !b.dead && dist(b, a.anchor) < 68 && hit(b))
            .sort((b, d) => dist(b, a.anchor) - dist(d, a.anchor))[0];
          if (edge) {
            smash({ x: edge.x, y: edge.y });
            dirty = true;
          }
        }
      }
      hands.delete(e.pointerId);
      if (!hands.size) returning = 540;
      wake();
    };
$("#sound").onclick = () => {
  $("#sound").textContent = (on = !on) ? "声音 开" : "声音 关";
};
$("#reset").onclick = () => {
  for (let h of hands.values()) clearTimeout(h.timer);
  init();
};
function tray() {
  const l = layer(850),
    im = l.createImageData(850, 850),
    d = im.data;
  const grain = Array.from({ length: 2500 }, () => Math.random() - 0.5);
  for (let i = 0; i < 850 * 850; i++) {
    const x = i % 850,
      y = (i / 850) | 0,
      u = x * 0.76 + y * 0.65,
      v = 700 + y * 0.76 - x * 0.65,
      h = v + 4 * Math.sin(u / 139 + v / 87) + 2 * Math.sin(v / 43 + u / 191);
    const n =
      grain[Math.floor(h)] * 24 +
      grain[Math.floor(h * 0.26)] * 13 +
      Math.sin(h * 0.094) * 6 +
      Math.random() * 14 -
      7 +
      Math.sin(u / 50 + h * 2) * 3 +
      25 * (y / 850) -
      Math.cos(x / 215) * 14;
    d.set([184 + n, 112 + n, 48 + n * 0.78, 255], 4 * i);
  }
  l.putImageData(im, 0, 0);
  $("#plate").style.backgroundImage = "url(" + l.canvas.toDataURL() + ")";
  $("#plate").style.backgroundSize = "cover";
}
tray();
img.onload = () => {
  src.drawImage(img, 0, 0, 800, 800);
  init();
};
img.src = "data:image/png;base64,__CRAB__";
