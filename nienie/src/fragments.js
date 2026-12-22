// Loose pieces have two separate sources of motion: a brief impact at
// fracture, and friction between the film and the dough while rubbing.
const isShard = (p) => p.dead || p.kind === "crumb" || p.kind === "legShard";

function breakImpulse(p, dx, dy, height) {
  if (height <= 0) {
    // The pad is already bearing down. Let adjacent edges part in place.
    const scale = Math.min(1, 1.1 / (Math.hypot(dx, dy) || 1));
    p.x += dx * scale;
    p.y += dy * scale;
    clampPoint(p);
    seatShard(p);
    return;
  }
  p.z = 0;
  p.impact = {
    dx,
    dy,
    height,
    elapsed: 0,
    ms: 86 + 12 * height,
    turn: p.spin * (0.024 + 0.041 * height),
  };
}
function seatShard(p) {
  p.impact = null;
  p.z = 0;
  if (p.dead) p.tilt = p.restTilt;
}
function advanceImpact(p, dt) {
  const hit = p.impact;
  if (!hit) return;
  const prev = hit.elapsed / hit.ms;
  hit.elapsed = Math.min(hit.ms, hit.elapsed + dt);
  const t = hit.elapsed / hit.ms;
  // Decelerate to rest under the bag, without a second bounce.
  const step = (t - prev) * (2 - t - prev);
  p.x += hit.dx * step;
  p.y += hit.dy * step;
  p.angle += hit.turn * step;
  p.z = 4 * hit.height * t * (1 - t);
  if (p.dead) p.tilt = p.restTilt * t * (2 - t) + p.z * p.spin * 0.038;
  clampPoint(p);
  if (t >= 1) seatShard(p);
  else motion = Math.max(motion, STEP);
}

// A coarse displacement field samples the actual motion of the filling
// beneath a piece. Reset each tick so a stationary hand cannot cause drift.
const pitch = 24,
  stride = 19;
const carriedX = new Float32Array(stride * stride);
const carriedY = new Float32Array(stride * stride);
const carriedMass = new Float32Array(stride * stride);
function addMotion(i, w, dx, dy) {
  carriedMass[i] += w;
  carriedX[i] += w * dx;
  carriedY[i] += w * dy;
}
function recordMotion(x, y, dx, dy) {
  const u = x / pitch,
    v = y / pitch,
    ix = u | 0,
    iy = v | 0;
  const a = u - ix,
    b = v - iy,
    i = ix + iy * stride;
  addMotion(i, (1 - a) * (1 - b), dx, dy);
  addMotion(i + 1, a * (1 - b), dx, dy);
  addMotion(i + stride, (1 - a) * b, dx, dy);
  addMotion(i + stride + 1, a * b, dx, dy);
}
function motionAt(field, i) {
  return field[i] / Math.max(2, carriedMass[i]);
}
function beneath(field, i, a, b) {
  return mix(
    mix(motionAt(field, i), motionAt(field, i + 1), a),
    mix(motionAt(field, i + stride), motionAt(field, i + stride + 1), a),
    b,
  );
}

function queueShard(p, x, y, dx, dy, pin, paired) {
  const dist = Math.sqrt(x * x + y * y);
  const local = easeContact(clamp(((paired ? 66 : 46) - dist) / (paired ? 49 : 32)));
  // Release contact when the finger has slid past the fragment.
  const load = Math.max(local, pin * clamp((54 - dist) / 25));
  if (load < 0.015) return;
  if (p.impact && load > 0.4) seatShard(p);
  if (!p.pressure) {
    p.pushX = 0;
    p.pushY = 0;
    p.torque = 0;
    p.pressure = 0;
  }
  p.pressure = Math.max(p.pressure, load);
  p.pushX += dx * load;
  p.pushY += dy * load;
  p.torque += (load * (x * dy - y * dx)) / Math.max(18, dist);
}

function settleShard(p) {
  const pressure = p.pressure;
  if (!pressure) {
    // Lost contact dissipates static strain, never turning it into speed.
    p.strainX = p.strainY = 0;
    return;
  }
  p.pressure = 0;
  const u = p.x / pitch,
    v = p.y / pitch,
    ix = u | 0,
    iy = v | 0,
    i = ix + iy * stride;
  const crumb = p.kind === "crumb",
    leg = p.kind === "legShard";
  const size = crumb ? clamp(p.r / 4) : leg ? clamp(p.samples.length / 130) : p.scale;
  const buried = p.sink ?? (leg ? 0.32 : 0.48);
  const bed = 0.22 + 0.43 * buried;
  const scale = crumb ? 0.79 - 0.11 * size : leg ? 0.57 - 0.11 * size : 0.72 - 0.16 * size;
  const dx = scale * mix(p.pushX, pressure * beneath(carriedX, i, u - ix, v - iy), bed);
  const dy = scale * mix(p.pushY, pressure * beneath(carriedY, i, u - ix, v - iy), bed);
  // Until the local load exceeds static friction only the film deforms.
  // On reversal the pressure has to unload before changing direction.
  const threshold = (crumb ? 1.35 : leg ? 2.55 : 1.95) + size * 0.94 + buried * 0.65;
  const sx = (p.strainX || 0) + dx,
    sy = (p.strainY || 0) + dy;
  const d = Math.hypot(sx, sy);
  const slip = d > threshold ? 1 - threshold / d : 0;
  p.strainX = sx * (1 - slip);
  p.strainY = sy * (1 - slip);
  if (!slip) return;
  const travel = d - threshold;
  p.x += sx * slip;
  p.y += sy * slip;
  const torque = clamp(p.torque / Math.max(0.001, Math.hypot(p.pushX, p.pushY)), -1, 1);
  p.angle += travel * ((leg ? 0.0022 : 0.0038) * torque + p.spin * (crumb ? 0.0026 : 0.0016));
  if (p.dead) {
    p.scale = Math.max(0.48, p.scale - 0.0014 * travel);
    p.sink = Math.min(0.95, p.sink + 0.0047 * travel * pressure);
    p.embedded = p.sink > 0.55;
    p.tilt *= Math.exp(-travel * 0.013);
    p.restTilt = p.tilt;
  } else if (leg) {
    p.crush = Math.max(0.32, (p.crush ?? 1) - 0.0045 * travel);
    p.sink = Math.min(0.84, buried + 0.004 * travel * pressure);
  }
  clampPoint(p);
}
