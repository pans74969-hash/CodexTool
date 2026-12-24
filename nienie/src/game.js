const tip = $("#tip"),
  hint = $("#hint"),
  sound = $("#sound");
const mouseMode = window.matchMedia("(pointer:fine)");
let playing = false;
function updateTip() {
  const h = hands.values().next().value;
  if (pair?.opened) {
    tip.textContent = bodySolid.cut ? "往中间推，揉回一团" : "继续往两边拉";
    hint.textContent = bodySolid.cut
      ? h?.mirror
        ? "往回拖动，揉进碎壳"
        : "合拢双指，再换方向拉"
      : "轻拉会变薄，用力拉开会撕裂";
    return;
  }
  if (h?.moved && hands.size === 1 && !h.mirror) {
    tip.textContent = "隔着袋子慢慢揉";
  } else if (h?.leg && !h.popped)
    tip.textContent = h.leg.part.hand ? "按住蟹钳" : "按住蟹腿";
  else if (brokenAt === null && !legVertices.length)
    tip.textContent = h ? "继续按住蟹盖" : "按住蟹盖或蟹腿";
  else if (brokenAt === null) tip.textContent = "轻轻搓动袋子";
  else if (bodySolid.cut) tip.textContent = "拖动局部，或捏住两边往回推";
  else if (splitCount) tip.textContent = "换个方向，再捏一次";
  else
    tip.textContent =
      performance.now() - brokenAt < 570
        ? "蟹黄冒出来了"
        : "按住一处，来回搓揉";
  hint.textContent = mouseMode.matches
    ? "点按破壳，拖动揉捏 · Shift + 拖动模拟双指"
    : "点按破壳，单指揉捏，双指拉开";
}
function wake() {
  if (!playing) {
    playing = true;
    requestAnimationFrame(draw);
  }
}
// The input clock trails the event stream by one screen interval. Consume
// both hands together, at the same simulation time, once per 120 Hz tick.
const LAG = 2 * STEP;
function resetInputs() {
  for (const id of hands.keys())
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}
function sampleAt(h, t) {
  const q = h.queue;
  while (q.length && t >= q[0].t - 1e-6) h.last = q.shift();
  const a = h.last,
    b = q[0];
  if (!b) return a;
  const f = clamp((t - a.t) / (b.t - a.t || 1));
  return { x: mix(a.x, b.x, f), y: mix(a.y, b.y, f) };
}
function integrateInput(t) {
  let step = 0;
  for (const h of hands.values()) {
    const p = sampleAt(h, t);
    if (!h.moved) {
      if (distance(p, h.start) < 7) {
        if (!h.popped && t - h.time >= (h.leg ? 155 : 590)) pop(h);
        continue;
      }
      h.moved = true;
      if (
        h.leg ||
        (h.lid &&
          (brokenAt === null ||
            cells.some((a) => !a.dead && distance(a, h.start) < 16)))
      )
        pop(h);
      grab(targets());
      updateTip();
    }
    if (h.regrip) {
      if (distance(h.p, p) < 1) continue;
      h.regrip = false;
      updateTip();
    }
    step = Math.max(step, distance(p, h.p));
    h.p = p;
  }
  if (step > 0.00001) {
    drag(targets());
    rubSound(step);
  }
}
function driveTo(time) {
  // Drop background-tab backlog. Never substitute a long variable step.
  if (time - simTime > 8 * STEP) simTime = time - 8 * STEP;
  while (time - simTime >= STEP - 0.000001) {
    simTime += STEP;
    if (hands.size) integrateInput(simTime);
    if (motion > 0 || rebound > 0) advance();
    if (roe.life > 0 || (motion > 0 && roe.drops.length)) stepRoe();
  }
}
function draw(now) {
  playing = false;
  driveTo(now - LAG);
  if (renderer) renderer.paint(simTime);
  else paintPouch(simTime);
  const pending = [...hands.values()].some(
    (h) => h.queue.length || (!h.moved && !h.popped),
  );
  if (
    brokenAt !== null &&
    simTime - brokenAt >= 570 &&
    tip.textContent === "蟹黄冒出来了"
  )
    updateTip();
  if (motion > 0 || rebound > 0 || roe.life > 0 || pending) wake();
}
function pos(e) {
  const r = canvas.getBoundingClientRect(),
    scale = renderer ? VIEW_SCALE : 1;
  return {
    x: clamp(
      200 + (((e.clientX - r.left) * 400) / r.width - 200) * scale,
      25,
      375,
    ),
    y: clamp(
      196 + (((e.clientY - r.top) * 400) / r.height - 196) * scale,
      30,
      370,
    ),
  };
}
function pick(p) {
  // The intact lid occludes the leg roots. Elsewhere the outline follows
  // the actual triangles, including displaced claws and individual shards.
  const leg = pickLeg(p);
  const onFilling = blocks.some((m) => exposed(m) && solidContains(m, p));
  if (brokenAt === null && Math.hypot((p.x - cx) / 86, (p.y - cy) / 89) <= 1) {
    return { lid: true };
  }
  // A visible solid leg can lie over filling dragged out from a previous break.
  if (leg) return { leg };
  if (brokenAt !== null && cells.some((a) => distance(a, p) < 19))
    return { lid: true };
  if (onFilling || chips.some((c) => distance(c, p) < 9)) return {};
  return null;
}
function pop(h) {
  if (h.popped) return;
  h.popped = true;
  if (h.leg) {
    // The other finger may already have opened this spot on the same leg.
    const hit = pickLeg(h.start);
    if (hit) crackLeg(hit, h.start, h.moved);
    else pressDough(h.start);
  } else if (h.lid) smash(h.start, h.moved ? 0.44 : 1);
  else {
    pressDough(h.start);
    fx("squish", 0.6);
    motion = Math.max(motion, 350);
    wake();
  }
}
function targets() {
  const all = [...hands.values()],
    a = all[0];
  if (all.length === 1 && a.mirror) {
    const origin = a.mirrorOrigin;
    return [
      a.p,
      {
        x: clamp(2 * origin.x - a.p.x, 25, 375),
        y: clamp(2 * origin.y - a.p.y, 30, 370),
      },
    ];
  }
  return all.map((h) => h.p);
}
function begin(e) {
  if (!cells || hands.size >= 2 || e.button > 0) return;
  const p = pos(e);
  const picked = pick(p);
  if (!picked) return;
  const time = e.timeStamp;
  if (!hands.size && !motion && !rebound) simTime = time;
  else driveTo(time);
  unlock();
  canvas.setPointerCapture(e.pointerId);
  const h = {
    ...picked,
    start: p,
    p,
    time,
    last: { ...p, t: time },
    queue: [],
    moved: false,
    popped: false,
    mirror:
      e.pointerType === "mouse" &&
      e.shiftKey &&
      !picked.leg &&
      (bodySolid.cut || distance(p, center) < 105),
    mirrorOrigin: bodySolid.cut ? center : p,
  };
  hands.set(e.pointerId, h);
  rebound = 0;
  if (brokenAt === null && h.lid) makeCracks(p);
  if (hands.size === 2) {
    for (const a of hands.values()) {
      if (a.leg || (brokenAt === null && a.lid)) pop(a);
      a.popped = true;
      a.moved = true;
      a.mirror = false;
      a.regrip = false;
    }
    grab(targets());
  } else if (brokenAt !== null || legVertices.length) {
    if (!h.leg && !(h.lid && brokenAt === null)) pressDough(p);
    fx("squish", 0.42);
  }
  updateTip();
  wake();
}
function move(e) {
  const h = hands.get(e.pointerId);
  if (!h) return;
  const events = e.getCoalescedEvents?.();
  // Some browsers deliver a 30 Hz stream a full frame behind the simulation.
  // Give a late packet three substeps to reach its destination. Preserve all
  // relative timestamps inside it. Never extrapolate past a measured sample.
  const span = e.timeStamp - (h.lastReport ?? h.time);
  h.lastReport = e.timeStamp;
  const delay =
    span > 24 && span < 58 && e.type === "pointermove"
      ? Math.max(0, simTime + 3 * STEP - e.timeStamp)
      : 0;
  for (const point of events?.length ? events : [e]) {
    const a = h.queue.at(-1) || h.last;
    // Do not interpolate across a long stationary hold.
    const t = Math.max(a.t, point.timeStamp + delay);
    if (t - a.t > 60) h.queue.push({ x: a.x, y: a.y, t: t - LAG });
    h.queue.push({ ...pos(point), t });
  }
  wake();
}
function end(e) {
  const h = hands.get(e.pointerId);
  if (!h) return;
  if (e.type === "pointerup") {
    move(e);
    const endTime = h.queue.at(-1)?.t ?? e.timeStamp;
    driveTo(endTime);
    // Consume the fractional final interval, including an up between frames.
    integrateInput(endTime);
    if (!h.moved && !h.popped) pop(h);
  }
  hands.delete(e.pointerId);
  if (hands.size) {
    const remaining = hands.values().next().value;
    remaining.regrip = true;
    grab(targets());
    updateTip();
  } else release();
  wake();
}
function bindInput() {
  canvas.onpointerdown = begin;
  canvas.onpointermove = move;
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      end;
  canvas.oncontextmenu = (e) => e.preventDefault();
}
function useCanvas() {
  renderer = null;
  const next = canvas.cloneNode(false);
  canvas.replaceWith(next);
  canvas = next;
  ctx = canvas.getContext("2d");
}
function startRenderer() {
  try {
    renderer = createRenderer(canvas);
    if (!renderer) useCanvas();
    else
      canvas.addEventListener(
        "webglcontextlost",
        (e) => {
          e.preventDefault();
          hands.clear();
          release();
          useCanvas();
          bindInput();
          prepareFragments();
          for (const a of cells) if (a.dead) a.texture = a.fragment;
          dirty = true;
          wake();
        },
        { once: true },
      );
  } catch (e) {
    console.warn("WebGL2 initialization failed", e);
    useCanvas();
  }
  bindInput();
}
window.addEventListener("blur", () => {
  if (hands.size) {
    hands.clear();
    release();
  }
});
sound.onclick = () => {
  enabled = !enabled;
  muteEffects();
  sound.setAttribute("aria-pressed", String(enabled));
  sound.querySelector("span").textContent = enabled ? "声音开" : "声音关";
  $("#waves").setAttribute(
    "d",
    enabled ? "M16 8q4 4 0 8m3-11q7 7 0 14" : "M16 9l6 6m-6 0l6-6",
  );
  if (enabled) {
    unlock();
    fx("chip", 0.55);
  }
};
$("#reset").onclick = () => {
  if (cells) init();
};
const image = new Image();
image.onload = () => {
  prepareCrab(image);
  preparePouch();
  startRenderer();
  prepareLegShapes();
  init();
};
image.src = "data:image/png;base64,__CRAB__";
