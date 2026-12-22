import * as T from "three";
import { rockMaterial } from "./art.js";
import { TableShadow } from "./table.js";
import { chisel, collection, lights } from "./props.js";
import { Effects, AudioFX } from "./effects.js";
import { Haptics } from "./feedback.js";
import { Pit } from "./pit.js";
import { firstStone, blankRound, prospects, strikeProfile } from "./round.js";
const $ = (id) => document.getElementById(id);
const { min, max, sin, cos, PI, hypot } = Math;
const clamp = (n, a, b) => max(a, min(n, b)),
  ease = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const canvas = $("play"),
  invite = $("invite"),
  V = T.Vector3;
const store = "stonecut.mine.1";
let progress = {
  round: blankRound(firstStone),
  coins: 0,
  strokes: 0,
  counts: collection.map(() => 0),
  records: collection.map(() => 0),
  muted: false,
  noVibration: false,
};
if (!FIRST_STRIKE_PREVIEW) {
  try {
    const current = JSON.parse(localStorage.getItem(store));
    if (current?.round?.history && current?.round?.tray) progress = current;
    else {
      const old = JSON.parse(
        localStorage.getItem("stonecut.shell.1") || localStorage.getItem("stonecut.save.1"),
      );
      if (old?.counts?.length === 6) {
        for (const k of ["coins", "counts", "strokes", "muted", "noVibration"])
          if (old[k] !== undefined) progress[k] = old[k];
      }
    }
  } catch {}
}
function save() {
  if (FIRST_STRIKE_PREVIEW) return;
  try {
    localStorage.setItem(store, JSON.stringify(progress));
  } catch {}
}
const bank = () => progress.coins;
const coins = (n) => n.toLocaleString("en-US");
function icon(type) {
  return (
    '<svg class="sigil" style="--color:' +
    type.color +
    '" viewBox="0 0 60 52" stroke="none" aria-hidden="true"><path d="M3 20 15 6H45L57 20 30 47Z" fill="var(--color)"/><path d="M3 20 15 6 19 20 30 6 41 20 45 6 57 20Z" fill="white" opacity=".54"/><path d="M3 20H19L30 47ZM30 6H45L41 20 30 47 57 20H41Z" fill="#001030" opacity=".42"/><path d="M19 20H41L30 47Z" fill="white" opacity=".19"/><path d="M15 6H45L57 20 30 47 3 20 15 6 19 20H41L45 6M3 20H57M19 20 30 47 41 20" fill="none" stroke="white" opacity=".48" stroke-width=".9"/></svg>'
  );
}
function fail() {
  $("error").hidden = false;
  $("error").textContent = "未能启动 3D 画面，请用开启硬件加速的新版浏览器打开。";
}
function run() {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  const haptics = new Haptics($("vibrate"), progress, save);
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 20);
  camera.position.z = 6;
  camera.updateMatrixWorld();
  renderer.autoClear = false;
  lights(scene, renderer);
  const material = rockMaterial(),
    U = material.uniforms;
  const flake = material.clone();
  flake.uniforms.bed.value = U.bed.value;
  flake.uniforms.tip.value.z = 8;
  for (const key of ["sites", "veins", "sockets"])
    flake.uniforms[key].value = U[key].value.map((v) => v.clone());
  const shadow = new TableShadow($("shadow"));
  const fx = new Effects(scene, U.bed),
    audio = new AudioFX(progress.muted);
  const tool = chisel();
  scene.add(tool);
  tool.visible = false;
  function updateAudio() {
    $("sound")
      .querySelector("use")
      .setAttribute("href", progress.muted ? "#silent" : "#audio");
    $("sound").setAttribute("aria-label", progress.muted ? "打开音效" : "关闭音效");
  }

  let width,
    height,
    unit,
    middle,
    spacing,
    round,
    pit,
    ready = false,
    press = null,
    swing = null,
    flight = null;
  let now = 0,
    last = 0,
    impact = -20,
    force = 0,
    idleAt = 0,
    shown = bank(),
    angle = 0.55;
  const pending = [],
    fps = [],
    aim = new V(),
    goal = new V();
  const fresh = () => !round.history.length;
  const done = () => round.tray.length === 3;
  const screen = (x, y) => [width * 0.5 + x * unit, middle - y * unit];
  const world = (e) => ({ x: (e.clientX - width * 0.5) / unit, y: (middle - e.clientY) / unit });
  const clock = () => performance.now() * 0.001;
  const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "application/javascript" }));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  worker.onerror = fail;
  function resize() {
    press = null;
    width = innerWidth;
    height = innerHeight;
    renderer.setPixelRatio(min(2, devicePixelRatio || 1, Math.sqrt(3200000 / (width * height))));
    renderer.setSize(width, height, false);
    middle = height * 0.46;
    unit = min(width / 3.14, height / 4.46);
    camera.left = (-width * 0.5) / unit;
    camera.right = -camera.left;
    camera.top = middle / unit;
    camera.bottom = (middle - height) / unit;
    camera.updateProjectionMatrix();
    tool.scale.setScalar(width / height < 0.72 ? 1.12 : 1.02);
    shadow.resize(width, unit, middle);
    spacing = min(0.62 * unit, 0.123 * height);
    $("game").style.setProperty("--space", spacing + "px");
    [...$("choices").children].forEach((button, i) => {
      button.style.left = width * 0.5 + (i ? 1 : -1) * 0.69 * unit + "px";
      button.style.width = 1.12 * unit + "px";
      button.style.height = 0.94 * unit + "px";
    });
    if (ready) quotes();
  }
  function bounce(el) {
    if (!reduced.matches)
      el.animate([{ scale: "1.12" }, { scale: "1" }], { duration: 260, easing: "ease-out" });
  }
  function quotes() {
    $("quotes").replaceChildren();
    if (done() || flight) return;
    const score = pit.trayValue();
    const labels = [];
    for (const g of pit.gems) {
      if (!g.loose || round.tray.includes(g.id)) continue;
      const button = document.createElement("button");
      const [x, y] = screen(g.x, g.y);
      // Keep the tap targets for the other inclusions clear. In particular,
      // the price of a lower gem must not steal a tap on the gem above it.
      const offset = g.size * 1.23 * unit + 14;
      const centers = pit.gems.filter((o) => o !== g && !round.tray.includes(o.id));
      const options = [
        [x, y - offset],
        [x, y + offset],
        [x - offset - 30, y],
        [x + offset + 30, y],
      ];
      let best = Infinity;
      for (const [px, py] of options) {
        const left = clamp(px, 54, width - 54),
          top = clamp(py, 64, height * 0.827 - spacing * 0.58 - 18);
        const cost =
          centers.reduce((n, o) => {
            const [cx, cy] = screen(o.x, o.y);
            const d = hypot(max(0, Math.abs(cx - left) - 45), max(0, Math.abs(cy - top) - 14));
            return n + max(0, o.size * unit - d);
          }, 0) +
          labels.filter(([a, b]) => Math.abs(a - left) < 95 && Math.abs(b - top) < 33).length * 80;
        if (cost < best) {
          best = cost;
          button.style.left = left + "px";
          button.style.top = top + "px";
        }
      }
      labels.push([parseFloat(button.style.left), parseFloat(button.style.top)]);
      const next = pit.trayValue([...round.tray, g.id]);
      const badge = next.multiplier > score.multiplier ? "<em>×" + next.multiplier + "</em>" : "";
      button.innerHTML = '<svg><use href="#coin"/></svg>' + coins(g.price) + badge;
      button.setAttribute("aria-label", "收取" + collection[g.index].name + " " + g.price);
      button.onclick = () => {
        audio.unlock();
        take(g);
      };
      $("quotes").append(button);
    }
  }
  function hud() {
    const value = pit.trayValue();
    [...$("tray").children].forEach((slot, i) => {
      const g = pit.gems[round.tray[i]];
      slot.classList.toggle("filled", !!g);
      const match = g && round.tray.some((id) => id !== g.id && pit.gems[id].index === g.index);
      slot.classList.toggle("pair", !!match);
      if (g) slot.style.setProperty("--gem", collection[g.index].color);
    });
    $("multiple").hidden = value.multiplier === 1 || done();
    $("multiple").textContent = "×" + value.multiplier;
    $("tray").hidden = done();
    $("payout").hidden = !done();
    $("bonus").hidden = value.multiplier === 1;
    $("bonus").textContent = "×" + value.multiplier;
    $("sum").textContent = "+" + coins(value.total);
    quotes();
  }
  function level() {
    round = progress.round;
    press = null;
    swing = null;
    flight = null;
    pending.length = 0;
    ready = false;
    for (const id of ["tray", "payout", "choices", "multiple", "gain", "invite"]) $(id).hidden = true;
    $("quotes").replaceChildren();
    shown = bank();
    $("bank").textContent = coins(shown);
    shadow.el.style.opacity = 0;
    tool.visible = false;
    if (pit) pit.dispose();
    pit = new Pit(scene, material, shadow, round);
    flake.uniforms.tint.value.copy(U.tint.value);
    worker.postMessage({ stone: round.stone, history: round.history, previews: !fresh() });
  }
  worker.onmessage = ({ data }) => {
    if (data.choices) {
      pit.createChoices(data.choices);
      return;
    }
    if (swing) {
      swing.data = data;
      return;
    }
    pit.display(data, now, true);
    ready = true;
    idleAt = fresh() ? 0 : now + 1.2;
    aim.set(0, 0, 1.06);
    tool.visible = !done();
    hud();
  };
  function take(g) {
    if (!ready || !g.loose || swing || flight || done() || round.tray.includes(g.id)) return;
    press = null;
    pending.length = 0;
    invite.hidden = true;
    tool.visible = false;
    const before = pit.trayValue();
    pit.collect(g, now);
    const outcome = pit.trayValue(),
      gain = outcome.total - before.total;
    progress.coins += gain;
    progress.counts[g.index]++;
    progress.records[g.index] = max(progress.records[g.index], g.price);
    save();
    flight = { time: now, g };
    $("quotes").replaceChildren();
    $("gain").querySelector("b").textContent = "+" + coins(gain);
    $("gain").hidden = false;
    bounce($("gain"));
    const pair = outcome.multiplier > before.multiplier;
    audio.collect(pair || g.index === 5);
    haptics.play(pair ? "match" : "collect");
  }
  function start(input) {
    if (!ready || swing || done() || flight) return;
    const { pos, run } = input;
    const g = pit.near(pos.x, pos.y);
    if (g?.loose) {
      if (input.pick === g.id) take(g);
      press = null;
      return;
    }
    // A tap on exposed crystal aims the steel at the stone holding its edge.
    // Until the first glint, the depression follows the actual touch point.
    let target = g && (g.open || run > 0) ? g.next : null;
    const p = target ? new V(target.x, target.y, target.z) : pit.rockAt(pos.x, pos.y);
    if (!p || !Number.isFinite(p.z) || p.z < -0.84) {
      press = null;
      return;
    }
    const cut = { x: p.x, y: p.y, z: p.z, ...strikeProfile(progress.strokes, fresh(), run) };
    swing = { to: p, cut, run, from: tool.position.clone(), time: clock(), id: g?.id };
    invite.hidden = true;
    worker.postMessage({ hit: cut, previews: fresh() });
  }
  function land() {
    const { to, data, cut, run, id } = swing;
    swing = null;
    const first = fresh();
    if (!data.volume) {
      press = null;
      return;
    }
    const { peek, free } = pit.display(data, now);
    round.history.push(cut);
    progress.strokes++;
    save();
    impact = now;
    force = first ? 1.53 : 1 + min(0.58, run * 0.18);
    if (data.fragment) fx.drop(data.fragment, flake);
    fx.burst(to, first || free);
    audio.strike(first || run >= 3);
    if (free) audio.free();
    else if (peek) audio.reveal();
    haptics.play(first ? "first" : free ? "free" : peek ? "reveal" : run >= 3 ? "heavy" : "stone");
    if (free || pit.gems[id]?.loose) {
      press = null;
      pending.length = 0;
    } else if (press && press.repeat) press.next = now + max(0.102, 0.205 - run * 0.023);
    idleAt = now + (free ? 0.66 : first ? 0.82 : 1.85);
    quotes();
  }
  function stop() {
    press = null;
    pending.length = 0;
    haptics.cancel();
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (press || !e.isPrimary || e.button !== 0 || done() || flight || $("catalog").open) return;
    audio.unlock();
    const pos = world(e),
      g = pit.near(pos.x, pos.y);
    press = {
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      pos,
      next: clock() + 0.16,
      repeat: 0,
      pick: g?.loose ? g.id : null,
    };
    canvas.setPointerCapture(e.pointerId);
    invite.hidden = true;
  });
  function moved(e) {
    if (press?.pointer === e.pointerId && hypot(press.x - e.clientX, press.y - e.clientY) > 26)
      press = null;
  }
  canvas.addEventListener("pointermove", moved);
  canvas.addEventListener("pointerup", (e) => {
    moved(e);
    if (press?.pointer !== e.pointerId) return;
    if (!press.repeat && pending.length < 3) pending.push({ pos: press.pos, pick: press.pick, run: 0 });
    press = null;
    if (ready && !swing && pending.length) start(pending.shift());
  });
  for (const name of ["pointercancel", "lostpointercapture"])
    canvas.addEventListener(name, (e) => {
      if (press?.pointer === e.pointerId) press = null;
    });
  canvas.oncontextmenu = (e) => e.preventDefault();
  window.addEventListener("resize", resize);
  window.addEventListener("blur", stop);
  document.addEventListener("visibilitychange", stop);
  [...$("choices").children].forEach(
    (button, i) =>
      (button.onclick = () => {
        if (!ready || !done() || $("choices").hidden) return;
        audio.unlock();
        audio.pulse(118, 0.15, 0.14, 0, "triangle", 50);
        progress.round = blankRound(prospects(round.stone)[i]);
        save();
        level();
      }),
  );
  function toolFrame(dt) {
    tool.visible = ready && !done() && !flight;
    if (!tool.visible) return;
    if (!swing && !$("catalog").open) {
      if (pending.length) start(pending.shift());
      else if (press && now >= press.next)
        start({ pos: press.pos, pick: press.pick, run: press.repeat++ });
    }
    let lift = 0;
    if (swing) {
      const t = clamp((now - swing.time) / 0.083, 0, 1);
      const phase = swing.data ? t : min(0.74, t);
      aim.lerpVectors(swing.from, swing.to, phase * phase);
      lift = 0.14 * sin(PI * phase);
      if (t >= 1 && swing.data) land();
    } else {
      const t = now - impact;
      if (t > 0.11) {
        if (fresh()) goal.set(0, 0, 1.025);
        else if (press) goal.set(press.pos.x, press.pos.y, 1.03);
        else goal.set(0.32, 0.45, 1.01);
        aim.lerp(goal, 1 - Math.exp(-dt * 14));
      }
      const r = clamp(t / 0.21, 0, 1);
      lift = 0.18 * sin(PI * r) + ease((t - 0.018) / 0.16) * (press ? 0.38 : 0.255);
      if (!reduced.matches) lift += sin(now * 3.7) * r * (fresh() ? 0.047 : 0.01);
    }
    const tall = width / height < 0.72,
      length = 1.89 * tool.scale.x;
    const desired = min(
      Math.asin(clamp((camera.right - aim.x - 0.34) / ((length + lift) * 0.9), -0.42, 1)),
      tall ? 0.53 : 0.71,
    );
    angle += (desired - angle) * (1 - Math.exp(-dt * 17));
    const rot = angle + lift * 0.12;
    const pitch = max(
      0.595,
      Math.acos(
        clamp(
          (camera.top - aim.y - min(0.8, (height * 0.06 + 36) / unit)) / ((length + lift) * cos(rot)),
          0.37,
          1,
        ),
      ),
      Math.atan2(max(0, 0.76 - aim.z), 0.43),
    );
    tool.rotation.set(pitch, 0.18, -rot, "ZXY");
    const direction = U.shaft.value.set(0, 1, 0).applyQuaternion(tool.quaternion);
    tool.position.copy(aim).addScaledVector(direction, lift);
    U.tip.value.copy(tool.position);
  }

  function guide() {
    invite.hidden = true;
    if (!ready || done() || press || swing || flight || now < idleAt || $("catalog").open) return;
    if (!fresh() && (now - idleAt) % 5 > 1.48) return;
    const gems = pit.gems.filter((g) => !round.tray.includes(g.id));
    const g = gems.find((g) => g.loose) || gems.find((g) => g.open) || gems[0];
    const [x, y] = screen(g?.x ?? 0, g?.y ?? 0);
    invite.classList.toggle("hold", !!g && !g.loose);
    invite.style.left = x + "px";
    invite.style.top = y + "px";
    invite.hidden = false;
  }
  function draw(ms) {
    now = ms * 0.001;
    const dt = clamp(now - last, 0, 0.05);
    last = now;
    toolFrame(dt);
    if (!tool.visible) U.tip.value.z = 8;
    if (ready) pit.frame(now, unit, middle, height, spacing, reduced.matches);
    fx.update(dt);
    const shake = reduced.matches ? 0 : force * (1 - clamp((now - impact) / 0.18, 0, 1)) ** 2;
    camera.position.x = shake * 0.011 * cos((now - impact) * 113);
    camera.position.y = shake * 0.017 * cos((now - impact) * 95);
    if (flight && now - flight.time > 0.76) {
      const slot = round.tray.indexOf(flight.g.id);
      flight = null;
      $("gain").hidden = true;
      audio.settle();
      hud();
      bounce($("tray").children[slot]);
      idleAt = now + 1.32;
    }
    if (shown !== bank() && (!flight || now - flight.time > 0.51)) {
      shown += Math.ceil((bank() - shown) * min(1, dt * 12));
      $("bank").textContent = coins(shown);
      if (shown === bank()) bounce($("bank"));
    }
    if (done() && pit.choices.length && now - pit.finishAt > 0.49) $("choices").hidden = false;
    guide();
    renderer.clear();
    renderer.render(scene, camera);
    if (qa && ready) {
      fps.push(ms);
      if (fps.length > 1800) fps.shift();
    }
    requestAnimationFrame(draw);
  }
  $("inventory").onclick = () => {
    stop();
    invite.hidden = true;
    $("items").innerHTML = collection
      .map(
        (a, i) =>
          '<div class="item" aria-label="' +
          a.name +
          "，最高单颗价值 " +
          (progress.records?.[i] ?? 0) +
          " 金币，已收集 " +
          progress.counts[i] +
          ' 颗">' +
          icon(a) +
          '<strong><svg><use href="#coin"/></svg>' +
          coins(progress.records?.[i] ?? 0) +
          "</strong><small>×" +
          coins(progress.counts[i]) +
          "</small></div>",
      )
      .join("");
    $("catalog").showModal();
  };
  $("catalog").onclose = () => (idleAt = now + 1);
  $("close").onclick = () => $("catalog").close();
  $("catalog").onclick = (e) => {
    if (e.target === $("catalog") && e.target.closest("dialog")) {
      const b = e.target.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
        e.target.close();
    }
  };
  $("sound").onclick = () => {
    progress.muted = !progress.muted;
    audio.muted = progress.muted;
    save();
    updateAudio();
    audio.unlock();
    audio.pulse(880, 0.21, 0.05);
  };
  const qa = new URLSearchParams(location.search).has("qa");

  if (qa)
    window.inspectStone = () => ({
      ready,
      level: round.stone.level,
      stone: round.stone,
      hits: round.history.length,
      strokes: progress.strokes,
      bank: bank(),
      counts: progress.counts,
      price: ready ? pit.trayValue().total : 0,
      tray: round.tray,
      completed: done(),
      guide: !invite.hidden,
      glimpse: pit.gems.some((g) => g.open > 0),
      held: !!press,
      swing: !!swing,
      flight: !!flight,
      frames: fps,
      middle,
      unit,
      sites: pit.gems.length ? pit.gems.map((g) => screen(g.x, g.y)) : [screen(0, 0)],
      gems: pit.gems.map(({ index, open, loose, price, top, x, y }) => ({
        index,
        open,
        loose,
        price,
        top,
        x,
        y,
      })),
    });
  resize();
  updateAudio();
  level();
  requestAnimationFrame(draw);
}
try {
  run();
} catch (error) {
  fail();
  console.error(error);
}
