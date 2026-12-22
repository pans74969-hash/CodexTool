const fs = require("node:fs"),
  { chromium } = require("playwright-core"),
  { pathToFileURL } = require("node:url");
fs.mkdirSync("test-results", { recursive: true });
// Measure only the active gesture. No screenshots or GPU fences.
const contacts = process.argv.includes("--single") ? 1 : 2;
async function run(b, rate, trial) {
  const p = await b.newPage({
    viewport: { width: 390, height: 820 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1.5,
  });
  p.on("pageerror", (e) => console.log("ERROR", e.message));
  await p.addInitScript(() => {
    let seed = 8723;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  });
  await p.goto(pathToFileURL("index.html").href);
  await p.waitForFunction(() => typeof cells !== "undefined" && cells?.length);
  const d = await p.context().newCDPSession(p);
  const r = await p.locator("canvas").boundingBox(),
    cx = r.x + r.width / 2,
    cy = r.y + r.height / 2;
  await p.waitForTimeout(620);
  await d.send("Emulation.setCPUThrottlingRate", { rate });
  await p.evaluate(() => {
    window.log = { events: [], frames: [], raf: [], long: [] };
    new PerformanceObserver((ls) =>
      ls.getEntries().forEach((v) => log.long.push([v.startTime, v.duration])),
    ).observe({ type: "longtask" });
    let draw0 = draw,
      drag0 = drag,
      step0 = solve,
      sh0 = renderer.paint,
      evt = 0,
      shadeMs = 0,
      dragMs = 0,
      solveMs = 0,
      count = 0;
    solve = function (...args) {
      let t = performance.now();
      step0(...args);
      count++;
      solveMs += performance.now() - t;
    };
    drag = function (...args) {
      let t = performance.now();
      drag0(...args);
      dragMs += performance.now() - t;
    };
    renderer.paint = function (...args) {
      let t = performance.now();
      sh0(...args);
      shadeMs += performance.now() - t;
    };
    const move0 = canvas.onpointermove;
    canvas.onpointermove = function (e) {
      let t = performance.now();
      move0(e);
      log.events.push({ n: ++evt, start: t, ts: e.timeStamp, elapsed: performance.now() - t });
    };
    draw = function (t) {
      let start = performance.now();
      draw0(t);
      let end = performance.now();
      log.frames.push({
        start,
        end,
        t,
        draw: end - start,
        shade: shadeMs,
        gripX: grips[0]?.x,
        gripY: grips[0]?.y,
        drag: dragMs,
        solve: solveMs,
        steps: count,
        evt,
        hands: hands.size,
        tears: splitCount,
        folds,
        bonds: bodySolid.edges.length,
        splits: bodySolid.splits,
      });
      count = solveMs = dragMs = shadeMs = 0;
    };
    const raf = (t) => {
      log.raf.push([t, performance.now()]);
      if (!window.finished) requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
  });
  const send = (type, x, y) =>
    d.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd"
          ? []
          : [
              { x: cx - x, y: cy - y, id: 1 },
              { x: cx + x, y: cy + y, id: 2 },
            ].slice(0, contacts),
    });
  await p.touchscreen.tap(cx - 22, cy - 8);
  await p.waitForTimeout(800);
  await send("touchStart", 26, 14);
  await p.waitForTimeout(130);
  let start = performance.now(),
    num = 0;
  for (;;) {
    const ms = performance.now() - start;
    if (ms > 4250) break;
    const phi = Math.floor(ms / 1062.5) % 2 ? -0.73 : 0.44;
    const radius = 15 + 140 * (0.5 - 0.5 * Math.cos((2 * Math.PI * ms) / 1062.5));
    await send("touchMove", Math.cos(phi) * radius, Math.sin(phi) * radius);
    num++;
    let dt = performance.now() - start - ms;
    if (dt < 10) await new Promise((r) => setTimeout(r, 10 - dt));
  }
  await send("touchEnd");
  await p.waitForTimeout(460);
  const log = await p.evaluate(() => {
    window.finished = true;
    return window.log;
  });
  await d.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await p.close();
  fs.writeFileSync(
    "test-results/v12-" + contacts + "pt-" + rate + "-" + trial + ".json",
    JSON.stringify(log),
  );
  const used = log.frames.filter((f) => f.hands === contacts && f.evt > 0);
  const dif = used.slice(1).map((v, i) => v.start - used[i].start);
  const unique = used.filter((f, i) => i === 0 || f.evt > used[i - 1].evt);
  const pct = (arr) => {
    let s = arr.sort((a, b) => a - b);
    return [0.5, 0.95, 1].map((q) => +(s[Math.ceil(q * s.length) - 1] || 0).toFixed(2));
  };
  const get = (k) => pct(used.map((t) => t[k]));
  console.log(
    JSON.stringify({
      hz: +((dif.length * 1000) / (used.at(-1).start - used[0].start)).toFixed(1),
      rate,
      contacts,
      trial,
      num,
      frames: used.length,
      inputFrames: unique.length,
      gripFrames: used.filter(
        (v, i) => i === 0 || v.gripX !== used[i - 1].gripX || v.gripY !== used[i - 1].gripY,
      ).length,
      draw: get("draw"),
      gpuSubmit: get("shade"),
      solve: get("solve"),
      drag: get("drag"),
      steps: get("steps"),
      gaps: pct(dif),
      over25: dif.filter((dt) => dt > 25).length,
      long: log.long.length,
      folds: used.at(-1)?.folds,
    }),
  );
}
(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const c = await b.newBrowserCDPSession(),
      info = await c.send("SystemInfo.getInfo");
    console.log(
      b.version(),
      info.gpu.auxAttributes.glRenderer,
      info.gpu.featureStatus.canvas,
      info.gpu.featureStatus.gpu_compositing,
    );
    for (let i = 1; i <= 3; i++) for (let rate of [1, 4]) await run(b, rate, i);
  } finally {
    await b.close();
  }
})();
