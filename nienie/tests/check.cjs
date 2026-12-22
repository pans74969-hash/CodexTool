const assert = require("node:assert/strict");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright-core");

const out = "test-results";
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 820 },
      isMobile: true,
      hasTouch: true,
    });
    const errors = [];
    p.on("pageerror", (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    p.on("console", (e) => {
      if (e.type() === "warning" || e.type() === "error") console.log(e.text().slice(0, 450));
    });
    await p.addInitScript(() => {
      let seed = 8723;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    });
    await p.goto(pathToFileURL("index.html").href);
    await p.waitForFunction(() => typeof cells !== "undefined" && cells?.length);
    assert.ok(await p.evaluate(() => !!renderer?.gl), "WebGL2 must run during the GPU regression");
    const box = await p.locator("canvas").boundingBox();
    const cx = box.x + box.width / 2,
      cy = box.y + box.height / 2;
    const dev = await p.context().newCDPSession(p);
    const send = (type, pts = []) =>
      dev.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: pts.map(([x, y], i) => ({ x: cx + x, y: cy + y, id: i + 1 })),
      });
    const pause = (ms) => p.waitForTimeout(ms);
    async function frame() {
      await p.evaluate(
        () => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(() => f()))),
      );
    }
    const snapshot = async (name) => {
      await frame();
      await p.screenshot({ path: out + "/" + name + ".png" });
    };
    const stats = () =>
      p.evaluate(() => ({
        touches: hands.size,
        broken: cells.filter((a) => a.dead).length,
        tears: splitCount,
        folds,
        bonds: bodySolid.edges.length,
        splits: bodySolid.splits,
        cut: bodySolid.cut,
        // Check the rendered filling, not just pointer state or particle count.
        open: (() => {
          // R is actual height on visible faces. Check for exposed backing after the two sides tear apart.
          const { gl, surface } = renderer;
          gl.bindFramebuffer(gl.FRAMEBUFFER, surface.fb);
          const pixels = new Uint8Array(16 * 16 * 4);
          gl.readPixels(392, 392, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          if (gl.getError() !== gl.NO_ERROR) throw Error("WebGL drawing error");
          return pixels.filter((v, i) => i % 4 === 0 && v > 10).length < 16;
        })(),
        finite: loose().every((p) => Number.isFinite(p.x + p.y + p.angle)),
        left: solidVertices.filter((b) => b.x < cx - 45).length,
        right: solidVertices.filter((b) => b.x > cx + 45).length,
      }));
    const reset = async () => {
      await p.click("#reset");
      await frame();
      const s = await stats();
      assert.equal(s.broken + s.tears + s.folds + s.touches + s.splits, 0);
    };
    await snapshot("start");
    await send("touchStart", [[-25, -10]]);
    await pause(240);
    assert.equal((await stats()).broken, 0, "long-press prefracture");
    await snapshot("press");
    await p.waitForFunction(() => brokenAt !== null);
    await pause(420);
    await send("touchEnd");
    await snapshot("burst");
    const burst = await stats();
    assert.ok(burst.broken > 0);
    const pair = (a, b) => [
      [-a, -b],
      [a, b],
    ];
    const move = async (x0, y0, x1, y1, n) => {
      for (let i = 1; i <= n; i++)
        await send("touchMove", pair(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n));
    };
    await send("touchStart", pair(29, 17));
    await move(29, 17, 13, 1, 5);
    await move(13, 1, 146, 67, 15);
    await snapshot("stretch");
    let a = await stats();
    console.log("stretch", a);
    assert.ok(a.broken > burst.broken && a.tears === 1 && a.touches === 2);
    assert.ok(
      a.left > 15 && a.right > 15 && a.open && a.cut && a.splits === 1 && a.bonds < 1860,
      "the two-finger pull should expose the backing",
    );
    await move(146, 67, 28, 5, 13);
    await snapshot("knead");
    let b = await stats();
    console.log("fold", b);
    assert.ok(!b.open && !b.cut && b.folds === 1 && b.bonds > 1300 && b.broken >= a.broken);
    await move(28, 5, 14, -6, 4);
    await move(14, -6, 118, -108, 13);
    await snapshot("reverse");
    let c = await stats();
    console.log("reverse", c);
    assert.ok(
      c.tears === 2 &&
        c.left > 12 &&
        c.right > 12 &&
        c.open &&
        c.cut &&
        c.splits === 2 &&
        c.bonds < 1860 &&
        c.finite,
    );
    await send("touchEnd");
    await pause(540);
    await snapshot("release");
    let d = await stats();
    assert.equal(d.touches, 0);
    assert.ok(d.broken >= c.broken && d.left > 10 && d.right > 10);
    // No gaps between the tap threshold and drag threshold, including jitter.
    for (const x of [0, 2, 3, 6, 9, 12, 14, 16]) {
      await reset();
      await send("touchStart", [[0, 0]]);
      if (x) await send("touchMove", [[x, 0]]);
      await send("touchEnd");
      assert.ok((await stats()).broken > 0, "tap slip " + x);
    }
    await reset();
    await send("touchStart", [[0, 0]]);
    await send("touchCancel");
    await pause(640);
    assert.equal((await stats()).broken, 0, "canceled contact cannot pop later");
    // A stroke works through the film and slides past the touched material.
    const at = (x, y) => [
      ((x - 200) * box.width) / (400 * 1.077),
      (((y - 196) / 1.077 - 4) * box.height) / 400,
    ];
    const mouseAt = ([x, y]) => [cx + x, cy + y];
    const inspectGrip = () =>
      p.evaluate(() => {
        const g = grips[0];
        return {
          contacts: targets().length,
          handles: grips.length,
          pair: !!pair,
          tears: splitCount,
          legTravel: Math.max(0, ...legVertices.map((p) => distance(p, { x: p.ox, y: p.oy }))),
          fragments: loose()
            .filter((a) => a.dead || a.kind === "crumb" || a.kind === "legShard")
            .filter((a) => distance(a, { x: a.grabOriginX, y: a.grabOriginY }) > 4).length,
          core: Math.max(
            ...solidVertices.filter((a) => !a.leg).map((a) => distance(a, { x: a.ox, y: a.oy })),
          ),
          far: Math.max(
            0,
            ...limbs.filter((a) => a.kind === "limb").map((a) => distance(a, { x: a.ox, y: a.oy })),
          ),
        };
      });
    await p.mouse.move(cx, cy);
    await p.mouse.down();
    await p.mouse.move(cx + 95, cy + 48, { steps: 14 });
    await snapshot("mouse");
    const local = await inspectGrip();
    console.log("single drag", local);
    assert.ok(!local.pair && local.contacts === 1 && local.handles === 1 && !local.tears);
    assert.ok(local.fragments > 0 && local.core > 32 && local.core < 87 && local.far < 1);
    await p.mouse.move(cx + 55, cy + 119, { steps: 12 });
    await frame();
    const roundCorner = await inspectGrip();
    assert.ok(roundCorner.core > 12 && roundCorner.fragments > 0 && !roundCorner.pair);
    await p.mouse.up();
    await pause(450);
    assert.ok(
      await p.evaluate(
        () =>
          !hands.size &&
          !grips.length &&
          solidVertices.some((b) => distance(b, { x: b.ox, y: b.oy }) > 4),
      ),
    );
    await reset();

    // Shift is the opt-in two-contact shortcut on desktop.
    await p.keyboard.down("Shift");
    await p.mouse.move(cx, cy);
    await p.mouse.down();
    await p.mouse.move(cx + 142, cy, { steps: 10 });
    await snapshot("mouse-double");
    const mousePull = await stats();
    assert.ok(mousePull.open && mousePull.cut && mousePull.bonds < 1860);
    await p.mouse.move(cx + 14, cy, { steps: 10 });
    await p.mouse.up();
    await p.keyboard.up("Shift");
    assert.equal((await stats()).folds, 1);
    await reset();
    // Fixed visible locations include outer tips, elbows, and both claws.
    const legTargets = [
      [105, 77],
      [77, 143],
      [78, 190],
      [53, 249],
      [86, 294],
      [294, 77],
      [323, 143],
      [322, 190],
      [347, 249],
      [314, 294],
    ];
    for (const [index, pt] of legTargets.entries()) {
      await send("touchStart", [at(...pt)]);
      await send("touchEnd");
      await frame();
      const result = await p.evaluate(
        ({ index, pt }) => {
          const original = legSprites[index],
            remaining = limbs.find((l) => l.index === index && l.kind === "limb");
          const pieces = limbs.filter((l) => l.kind === "legShard");
          const hit = { x: pt[0], y: pt[1] };
          const intact = remaining?.samples ?? [];
          const samples = new Set(intact);
          const far = original.samples.filter(
            ([x, y]) => Math.hypot(original.x + x - hit.x, original.y + y - hit.y) > 38,
          );
          const local = pieces.flatMap((l) => l.samples);
          const { gl, surface } = renderer;
          const data = new Uint8Array(800 * 800 * 4);
          gl.bindFramebuffer(gl.FRAMEBUFFER, surface.fb);
          gl.readPixels(0, 0, 800, 800, gl.RGBA, gl.UNSIGNED_BYTE, data);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          const hasPaste = ([u, v]) =>
            data[4 * (Math.floor(2 * (original.x + u)) + 800 * Math.floor(2 * (original.y + v)))] >
            10;
          return {
            untouched: far.length > 0 && far.every((q) => samples.has(q) && !hasPaste(q)),
            intact: intact.length / original.samples.length,
            coverage: local.filter(hasPaste).length / Math.max(1, local.length),
            pristine:
              brokenAt === null &&
              cells.every((a) => !a.dead) &&
              bodySolid.vertices.every((b) => b.x === b.ox && b.y === b.oy),
            count: pieces.length,
            one: pieces.every((l) => l.index === index),
            glError: gl.getError(),
          };
        },
        { index, pt },
      );
      assert.ok(
        result.pristine &&
          result.untouched &&
          result.intact > 0.28 &&
          result.intact < 0.99 &&
          result.coverage > 0.74 &&
          result.count > 0 &&
          result.one &&
          !result.glError,
        "local break, filled gap and undamaged ends " + index + " " + JSON.stringify(result),
      );
      await reset();
    }
    await send("touchStart", [at(77, 190)]);
    await send("touchCancel");
    await frame();
    assert.ok(await p.evaluate(() => !legVertices.length && limbs.length === 10));
    await send("touchStart", [at(77, 190)]);
    await pause(320);
    assert.ok(
      await p.evaluate(
        () => hands.size === 1 && brokenAt === null && blocks.length === 2 && blocks[1].index === 2,
      ),
      "holding a leg fractures it before release",
    );
    await send("touchEnd");
    await reset();
    await send("touchStart", [at(77, 190)]);
    for (let i = 1; i <= 14; i++)
      await send("touchMove", [at(77 + (12 * i) / 14, 190 + (90 * i) / 14)]);
    await snapshot("leg-pull");
    assert.ok(
      await p.evaluate(() => brokenAt === null && blocks.some((m) => m.index === 3)),
      "sweeping across the next leg works before breaking the lid",
    );
    const finger = await inspectGrip();
    assert.ok(
      !finger.pair &&
        !finger.tears &&
        finger.legTravel > 12 &&
        finger.legTravel < 80 &&
        finger.fragments > 0 &&
        finger.core === 0 &&
        finger.far === 0,
    );
    await send("touchEnd");
    await pause(450);
    // This path crosses other legs. Track only material from the original leg,
    // even when an adjacent break adds more points under the moving finger.
    const plug = await p.evaluate(() =>
      blocks.find((m) => m.index === 2).vertices.map((a) => ({ x: a.x, y: a.y })),
    );
    const best = plug.reduce((a, b) => (a.y > b.y ? a : b));
    await send("touchStart", [at(best.x, best.y)]);
    for (let i = 1; i <= 15; i++)
      await send("touchMove", [at(best.x + (64 * i) / 15, best.y + (21 * i) / 15)]);
    await snapshot("leg-regrab");
    const regrab = await inspectGrip();
    const rubbed = await p.evaluate(
      (prev) =>
        Math.max(...blocks.find((m) => m.index === 2).vertices.map((p, i) => distance(p, prev[i]))),
      plug,
    );
    console.log("Leg recontact", regrab, rubbed);
    assert.ok(regrab.contacts === 1 && rubbed > 5 && rubbed < 59 && regrab.core === 0);
    await send("touchEnd");
    await send("touchStart", [at(198, 194)]);
    await send("touchEnd");
    await pause(465);
    assert.ok(await p.evaluate(() => brokenAt !== null && legVertices.length > 0));
    await send("touchStart", [at(294, 77)]);
    await send("touchEnd");
    await pause(485);
    assert.ok(
      await p.evaluate(
        () =>
          limbs.some((a) => a.index === 5 && a.kind === "legShard") && renderer.gl.getError() === 0,
      ),
    );
    await snapshot("leg-and-body");
    await reset();
    await send("touchStart", [at(198, 194)]);
    await send("touchEnd");
    for (const [index, pt] of legTargets.entries()) {
      await send("touchStart", [at(...pt)]);
      await send("touchEnd");
      await frame();
      assert.ok(
        await p.evaluate(
          (index) =>
            brokenAt !== null &&
            blocks.filter((m) => m.index === index).length === 1 &&
            limbs.some((a) => a.index === index && a.kind === "limb") &&
            limbs.some((a) => a.index === index && a.kind === "legShard"),
          index,
        ),
        "sequential limb tap after opening the lid " + index,
      );
    }
    await snapshot("ten-legs");
    await reset();
    await send("touchStart", [at(77, 190)]);
    for (let i = 1; i <= 34; i++) await send("touchMove", [at(77 + (111 * i) / 34, 190)]);
    await send("touchEnd");
    await frame();
    assert.ok(
      await p.evaluate(() => brokenAt !== null && seams.edges.some((e) => e.a.leg !== e.b.leg)),
      "a continuous stroke can work leg filling into an unopened body",
    );
    await reset();
    // Lifting one of two contacts leaves one visible point. Motion must
    // resume from that point instead of moving the old pair.
    await send("touchStart", pair(20, 5));
    await move(20, 5, 116, 44, 12);
    // CDP touchEnd lists the contacts being lifted.
    await dev.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [{ x: cx + 116, y: cy + 44, id: 2 }],
    });
    await frame();
    const lifted = await inspectGrip();
    assert.ok(lifted.contacts === 1 && lifted.handles === 1 && !lifted.pair);
    await send("touchMove", [[-100, -31]]);
    await send("touchMove", [[-68, -25]]);
    await frame();
    const remaining = await inspectGrip();
    assert.ok(!remaining.pair && remaining.handles === 1 && remaining.contacts === 1);
    await send("touchEnd");
    await reset();
    await p.touchscreen.tap(9, 9);
    assert.equal((await stats()).broken, 0);
    await p.click("#sound");
    assert.equal(await p.locator("#sound").getAttribute("aria-pressed"), "false");
    // Track the SAME vertices throughout slow and fast strokes, even after slip.
    const paste = await p.evaluate(() => {
      init(8723);
      smash(center);
      const run = (n, path) => {
        for (let i = 1; i <= n; i++) {
          simTime += STEP;
          if (path) drag(path(i / n));
          advance();
        }
      };
      const line = (a, b) => (u) => [{ x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) }];
      function swipe(n) {
        init(8723);
        smash(center);
        run(72);
        const near = solidVertices.filter((p) => distance(p, center) < 22);
        const pressed = near.filter((p) => distance(p, center) < 10);
        const side = solidVertices.filter((p) => Math.abs(p.y - center.y) > 48);
        const far = solidVertices.filter((p) => p.x < 145 && p.y < 195);
        const offset = (p) => distance(p, { x: p.grabOriginX, y: p.grabOriginY });
        const endpoint = { x: center.x + 110, y: center.y };
        grab([center]);
        run(n, line(center, endpoint));
        const core = pressed.reduce((s, p) => s + offset(p), 0) / pressed.length;
        const lateral = Math.max(...side.map(offset));
        const moved = near.reduce((sum, p) => sum + offset(p), 0) / near.length;
        const away = far.reduce((sum, p) => sum + offset(p), 0) / far.length;
        const dent = Math.max(...solidVertices.map((p) => p.dent));
        const ridge = solidVertices.filter((p) => p.ridge > 0.35).length;
        const hold = near.map((p) => ({ x: p.x, y: p.y }));
        const tension = grips[0].shearX;
        run(32);
        const settled = grips[0].shearX;
        const drift = Math.max(...near.map((p, i) => distance(p, hold[i])));
        release();
        run(66);
        const retained = Math.max(...solidVertices.map((p) => p.dent));
        return { core, lateral, moved, away, dent, ridge, tension, settled, drift, retained };
      }
      const slow = swipe(72),
        fast = swipe(18);
      init(8723);
      smash(center);
      run(76);
      const both = (r) =>
        [-1, 1].map((dir) => ({
          x: 200 + dir * r * Math.cos(0.42),
          y: 200 + dir * r * Math.sin(0.42),
        }));
      grab(both(20));
      run(35, (u) => both(20 + 78 * u));
      const m = bodySolid;
      const measure = () => {
        renderer.paint(simTime);
        const { gl, surface } = renderer;
        gl.bindFramebuffer(gl.FRAMEBUFFER, surface.fb);
        const patch = new Uint8Array(48 * 48 * 4);
        gl.readPixels(376, 376, 48, 48, gl.RGBA, gl.UNSIGNED_BYTE, patch);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        const covered = patch.filter((v, i) => i % 4 === 0 && v > 22).length / 2304;
        return { covered, split: m.cut, bonds: m.edges.length, points: m.vertices.length };
      };
      const half = measure();
      run(35, (u) => both(98 + 57 * u));
      run(40);
      const stretched = measure();
      release();
      run(65);
      const held = measure();
      const edge = m.vertices
        .filter((p) => p.x < cx - 30 && Math.abs(p.y - cy) < 40)
        .sort((a, b) => distance(a, center) - distance(b, center))[0];
      const tip = { x: edge.x, y: edge.y };
      const remote = m.vertices.filter((p) => p.x > cx + 52);
      const offset = (p) => Math.hypot(p.x - p.grabOriginX, p.y - p.grabOriginY);
      grab([tip]);
      run(55, line(tip, { x: tip.x + 47, y: tip.y + 16 }));
      const patchPull = {
        dragged: offset(edge),
        otherHalf: Math.max(...remote.map(offset)),
        stillTorn: m.cut,
      };
      release();
      run(65);
      grab(both(104));
      run(52, (u) => both(104 - 86 * u));
      run(42);
      const folded = measure();
      release();
      run(65);
      const mid = m.vertices.reduce((a, b) => (distance(a, center) < distance(b, center) ? a : b));
      const start = { x: mid.x, y: mid.y },
        target = { x: mid.x - 6, y: mid.y + 19 };
      grab([start]);
      run(24, line(start, target));
      const regrip = distance(mid, target);
      release();
      run(65);
      const right = m.vertices.reduce((a, b) => (a.x > b.x ? a : b)),
        left = m.vertices.reduce((a, b) => (a.x < b.x ? a : b));
      const r = { x: right.x, y: right.y },
        l = { x: left.x, y: left.y };
      grab([r]);
      run(52, line(r, { x: r.x - 38, y: r.y + 22 }));
      release();
      run(65);
      const local = { rim: distance(right, r), remote: distance(left, l) };
      init(8723);
      smash(center);
      run(72);
      const fixed = { x: cx - 36, y: cy };
      const rightward = (s) => [fixed, { x: cx + 24 + 124 * s, y: cy }];
      const outer = bodySolid.vertices.filter(
        (v) => Math.abs(v.y - cy) < 14 && Math.abs(v.x - cx) > 72,
      );
      const shiftAt = (side) =>
        Math.max(...outer.filter((p) => side * (p.ox - cx) > 0).map((p) => Math.abs(p.x - p.ox)));
      grab(rightward(0));
      run(66, rightward);
      run(30);
      const asymmetric = { fixed: shiftAt(-1), moving: shiftAt(1) };
      grab([fixed]);
      release();
      run(63);
      const saved = bodySolid.vertices.map((v) => ({ x: v.x, y: v.y }));
      grab([fixed]);
      run(5);
      release();
      run(63);
      asymmetric.secondRelease = Math.max(
        ...bodySolid.vertices.map((v, i) => distance(v, saved[i])),
      );
      init();
      return { slow, fast, half, stretched, held, folded, regrip, local, asymmetric, patchPull };
    });
    console.log("Local grip, stretch, release, rejoin", paste);
    const { slow, fast, half, stretched, held, folded, local: rimRub, patchPull } = paste;
    assert.ok(
      slow.moved > 34 &&
        slow.core > 48 &&
        slow.core < 97 &&
        slow.lateral < 6 &&
        fast.moved > 12 &&
        fast.moved < 0.86 * slow.moved,
    );
    assert.ok(slow.away < 2 && slow.drift < 0.01 && slow.tension > 0.9 && slow.settled < 0.02);
    assert.ok(
      slow.dent > 0.55 &&
        slow.ridge >= 3 &&
        slow.retained > slow.dent * 0.6 &&
        slow.retained <= slow.dent,
    );
    assert.ok(paste.regrip > 1 && paste.regrip < 15);
    assert.ok(rimRub.rim > 9 && rimRub.remote < 1);
    assert.ok(
      paste.asymmetric.moving > 30 &&
        paste.asymmetric.fixed < 9 &&
        paste.asymmetric.secondRelease < 0.01,
    );
    assert.ok(
      half.covered > 0.75 &&
        !half.split &&
        stretched.covered < 0.12 &&
        stretched.split &&
        held.split &&
        held.covered < 0.12,
    );
    assert.ok(stretched.bonds < half.bonds && folded.covered > 0.92 && !folded.split);
    assert.ok(patchPull.dragged > 26 && patchPull.otherHalf < 0.5 && patchPull.stillTorn);
    for (const phase of [half, stretched, held, folded]) assert.equal(phase.points, 661);
    // Run repeated pulls across different initial shell cuts and directions.
    const cases = await p.evaluate(() => {
      const results = [];
      for (let k = 0; k < 8; k++) {
        init();
        smash(center);
        const points = (r, a) =>
          [-1, 1].map((sign) => ({
            x: 200 + sign * r * Math.cos(a),
            y: 200 + sign * r * Math.sin(a),
          }));
        let theta = (k * Math.PI) / 8;
        grab(points(20, theta));
        for (let round = 0; round < 3; round++) {
          for (let r = 26; r < 166; r += 10) {
            drag(points(r, theta));
            advance();
          }
          const separated = bodySolid.cut && bodySolid.splits === round + 1;
          const connections = bodySolid.edges.every(
            ({ a, b }) => a.links.has(b) && b.links.has(a) && a !== b,
          );
          const opening = bodySolid.vertices.filter((v) => distance(v, center) < 13).length;
          for (let r = 154; r >= 14; r -= 10) {
            drag(points(r, theta));
            advance();
          }
          results.push({
            separated,
            connections,
            opening,
            joined:
              !bodySolid.cut &&
              bodySolid.vertices.length === 661 &&
              solidContains(bodySolid, center),
            folds,
            round,
            finite: loose().every((p) => Number.isFinite(p.x + p.y + p.angle)),
          });
          theta += Math.PI / 2;
          drag(points(14, theta));
        }
        release();
      }
      init();
      return results;
    });
    console.log("multi-direction", cases.length);
    assert.deepEqual(
      cases.filter(
        (s) => !(s.finite && s.separated && s.connections && s.joined && s.folds === s.round + 1),
      ),
      [],
    );
    // Keep keyframes on all three sample grids. A buffered replay isolates
    // numerical variation from late or missing events on physical devices.
    const comparison = await p.evaluate(() => {
      enabled = false;
      function replay(rate, seed) {
        init(seed);
        simTime = 0;
        smash(center);
        const at = (r, a) =>
          [-1, 1].map((sign) => ({
            x: 200 + sign * r * Math.cos(a),
            y: 200 + sign * r * Math.sin(a),
          }));
        const keyframes = [
          [0, at(20, 0.42)],
          [600, at(155, 0.42)],
          [1200, at(20, 0.42)],
          [1400, at(20, -0.73)],
          [2000, at(155, -0.73)],
        ];
        for (let id = 0; id < 2; id++) {
          const p = keyframes[0][1][id],
            queue = [];
          for (let i = 1; i < keyframes.length; i++) {
            const [t0, a] = keyframes[i - 1],
              [t1, b] = keyframes[i],
              n = Math.round((rate * (t1 - t0)) / 1000);
            for (let j = 1; j <= n; j++)
              queue.push({
                x: mix(a[id].x, b[id].x, j / n),
                y: mix(a[id].y, b[id].y, j / n),
                t: mix(t0, t1, j / n),
              });
          }
          hands.set(id + 10, {
            start: p,
            p,
            moved: true,
            popped: true,
            last: { ...p, t: 0 },
            queue,
          });
        }
        grab(targets());
        const positions = [];
        for (let frame = 1; frame <= 120; frame++) {
          driveTo((frame * 1000) / 60);
          if ([36, 72, 120].includes(frame))
            positions.push(
              ...solidVertices.flatMap((p) => [p.x, p.y]),
              ...cells.flatMap((p) => [p.x, p.y]),
            );
        }
        hands.clear();
        return { positions, folds, tears: splitCount };
      }
      let max = 0;
      for (const seed of [8723, 347, 125, 554, 611]) {
        const baseline = replay(60, seed);
        for (const rate of [25, 120]) {
          const other = replay(rate, seed);
          if (other.tears !== 2 || other.folds !== 1)
            throw Error("missed rupture or fold at " + rate + " Hz");
          const sum = other.positions.reduce((s, v, i) => s + (v - baseline.positions[i]) ** 2, 0);
          max = Math.max(max, Math.sqrt((2 * sum) / other.positions.length));
        }
      }
      init();
      return max;
    });
    console.log("25/60/120 Hz buffered input, max RMS", comparison);
    assert.ok(comparison < 0.001);
    // A late 30 Hz stream should move the grips on intervening 60 Hz frames too.
    const motionFrames = await p.evaluate(() => {
      init(8723);
      simTime = 0;
      smash(center);
      const box = canvas.getBoundingClientRect();
      const start = { x: 200, y: 196 };
      hands.set(99, {
        start,
        p: start,
        time: -66,
        last: { ...start, t: -66 },
        mirror: false,
        moved: true,
        popped: true,
        queue: [],
      });
      grab(targets());
      let moving = 0,
        x = 200;
      for (let i = 0; i < 40; i++) {
        if (i % 2 === 0)
          move({
            type: "pointermove",
            pointerId: 99,
            timeStamp: simTime - 33,
            clientX: box.left + box.width * (0.5 + (i + 2) * 0.006),
            clientY: box.top + 0.49 * box.height,
          });
        driveTo(((i + 1) * 1000) / 60);
        if (grips[0].x > x + 0.01) moving++;
        x = grips[0].x;
      }
      hands.clear();
      init();
      return moving;
    });
    assert.ok(motionFrames >= 38, "interpolate delayed touch input");
    const landed = await p.evaluate(() => {
      init(8723);
      smash(center);
      const impacted = hardParts().filter((part) => part.impact);
      // Even with one tick left on the idle timer every piece must land.
      motion = STEP;
      for (let frame = 0; frame < 60 && motion > 0; frame++) advance();
      return (
        impacted.some((part) => part.dead) &&
        impacted.some((part) => part.kind === "crumb") &&
        motion === 0 &&
        impacted.every((part) => !part.impact && part.z === 0)
      );
    });
    assert.ok(landed, "late shell fragments must land before idle");
    {
      // Replay a light nudge followed by a sustained push, then test leg and two-finger contact.
      const weight = await p.evaluate(() => {
        const tick = (path) => {
          simTime += STEP;
          if (path) drag(path);
          advance();
        };
        const run = (n, path) => {
          for (let i = 1; i <= n; i++) tick(path && path(i / n));
        };
        const first = (parts) => parts.map((p) => ({ p, x: p.x, y: p.y, angle: p.angle }));
        const shift = (q) => distance(q.p, q),
          turn = (q) => Math.abs(q.p.angle - q.angle);
        const max = (parts, fn) => Math.max(0, ...parts.map(fn));
        const peakZ = () => max(hardParts(), (p) => p.z || 0);
        const mean = (parts, f) => parts.reduce((s, q) => s + f(q), 0) / Math.max(1, parts.length);
        const P = (x, y) => ({ x, y });
        init(8723);
        smash(center);
        const shell = first(cells.filter((p) => p.dead)),
          bits = first(chips);
        let height = 0,
          busy = 0;
        for (let i = 1; i <= 80; i++) {
          tick();
          height = Math.max(height, peakZ());
          if (peakZ() > 0.01) busy = i;
        }
        const impact = {
          height,
          busy,
          shell: max(shell, shift),
          crumb: max(bits, shift),
          turn: max(shell, turn),
        };
        const start = P(cx - 24, cy - 24);
        const local = first(
          hardParts().filter((p) => (p.dead || p.kind === "crumb") && distance(p, start) < 20),
        );
        const far = first(hardParts().filter((p) => distance(p, start) > 70));
        grab([start]);
        run(12, (u) => [P(start.x + 10 * u, start.y)]);
        const nudge = {
          count: local.length,
          average: mean(local, shift),
          peak: max(local, shift),
          far: max(far, shift),
          turn: max(local, turn),
        };
        run(39, (u) => [P(start.x + 10 + 60 * u, start.y)]);
        const carried = {
          average: mean(local, shift),
          peak: max(local, shift),
          turn: max(local, turn),
          height: peakZ(),
        };
        const still = first(hardParts().filter((p) => p.kind !== "limb"));
        run(50);
        carried.hold = max(still, shift);
        release();
        run(55);
        carried.released = max(still, shift);
        init(8723);
        const foot = P(77, 190);
        crackLeg(pickLeg(foot), foot);
        const legPieces = first(limbs.filter((p) => p.kind === "legShard"));
        let top = 0;
        for (let i = 0; i < 65; i++) {
          tick();
          top = Math.max(top, peakZ());
        }
        const leg = { height: top, shift: max(legPieces, shift), spin: max(legPieces, turn) };
        const target = legPieces[0].p,
          pos = P(target.x, target.y);
        crackLeg({ part: target }, pos);
        leg.reclickZ = 0;
        for (let i = 0; i < 55; i++) {
          tick();
          leg.reclickZ = Math.max(leg.reclickZ, target.z || 0);
        }
        leg.reclick = distance(pos, target);
        init(8723);
        smash(center);
        run(74);
        const duo = (r) => [P(cx - r, cy), P(cx + r, cy)];
        const stationary = first(
          hardParts().filter((p) => (p.dead || p.kind === "crumb") && p.y < cy - 40),
        );
        grab(duo(19));
        run(10, (u) => duo(19 + 5 * u));
        const pinch = { shift: max(stationary, shift), height: peakZ() };
        let jump = 0;
        for (let i = 0; i < 130; i++) {
          const u = (i + 1) / 130;
          tick(duo(24 + 128 * Math.sin(Math.PI * u)));
          jump = Math.max(jump, peakZ());
        }
        pinch.maxHeight = jump;
        release();
        init();
        return { impact, nudge, carried, leg, pinch };
      });
      console.log("Fragment contact", weight);
      const { impact, nudge, carried, leg, pinch } = weight;
      assert.ok(
        impact.height > 0 &&
          impact.height <= 4.1 &&
          impact.busy <= 17 &&
          impact.shell < 11 &&
          impact.crumb < 16 &&
          impact.turn < 0.24,
        "short, bounded first impact",
      );
      assert.ok(
        nudge.count >= 3 &&
          nudge.average < 2 &&
          nudge.peak < 3 &&
          nudge.far === 0 &&
          nudge.turn < 0.02,
        "static friction under a light nudge",
      );
      assert.ok(
        carried.average > 17 &&
          carried.average < 41 &&
          carried.turn < 0.26 &&
          carried.height === 0 &&
          carried.hold < 0.01 &&
          carried.released < 0.01,
        "sustained pressure carries pieces without lift or coasting",
      );
      assert.ok(
        leg.height < 3.4 &&
          leg.shift < 6.5 &&
          leg.spin < 0.15 &&
          leg.reclickZ === 0 &&
          leg.reclick === 0,
        "broken leg remains seated on a second tap",
      );
      assert.ok(
        pinch.shift < 0.2 && pinch.height === 0 && pinch.maxHeight === 0,
        "no distant kicks or launches during pinch and fold",
      );
    }
    const combined = await p.evaluate(() => {
      const run = (n) => {
        for (let k = 0; k < n; k++) {
          simTime += STEP;
          advance();
        }
      };
      const point = (x, y) => ({ x, y });
      const l = point(77, 190);
      init(8723);
      smash(center);
      run(88);
      const leg = pickLeg(l);
      crackLeg(leg, l);
      run(36);
      const opened = legVertices.length;
      const stroke = (start, end, n) => {
        grab([start]);
        for (let k = 1; k <= n; k++) {
          drag([point(mix(start.x, end.x, k / n), mix(start.y, end.y, k / n))]);
          run(1);
        }
        release();
        run(60);
      };
      const seamCount = () => seams.edges.filter((e) => e.a.leg !== e.b.leg).length;
      stroke(l, point(190, 196), 85);
      const first = seamCount(),
        n = legVertices.length;
      const far = Math.max(...legVertices.map((p) => p.x));
      const firstTint = Math.max(...legVertices.map((p) => p.blend));
      const linked = seams.edges
        .filter((e) => e.a.leg !== e.b.leg)
        .map((e) => (e.a.leg ? [e.a, e.b] : [e.b, e.a]));
      const grabAgain = point(far + 6, 193);
      const orig = linked.map(([a, b]) => [a.y, b.y]);
      stroke(grabAgain, point(far + 13, 237), 50);
      const both = linked.filter(
        ([a, b], i) => a.y > orig[i][0] + 6 && b.y > orig[i][1] + 6 && a.links.has(b),
      ).length;
      return {
        opened,
        n,
        far,
        first,
        firstTint,
        final: seamCount(),
        both,
        finite: filling().every((a) => Number.isFinite(a.x + a.y)),
      };
    });
    console.log("Joined filling", combined);
    assert.ok(
      combined.first >= 5 &&
        combined.firstTint > 0.45 &&
        combined.both >= 4 &&
        combined.final >= 4 &&
        combined.far > 146 &&
        combined.finite,
      "leg and body form bonds that transmit motion after release",
    );
    // All ten limbs and the broken body share one rendering budget.
    const crowded = await p.evaluate(() => {
      init(8723);
      for (const a of [...limbs]) {
        for (let i = 0; i < 40 && limbs.includes(a); i++) {
          const q = a.samples[Math.floor(a.samples.length / 2)];
          crackLeg({ part: a, point: q }, { x: a.x + q[0], y: a.y + q[1] });
        }
        const m = blocks.find((m) => m.index === a.index);
        if (
          m.vertices.length !== legSprites[a.index].filling.nodes.length ||
          !m.exposed.every(Boolean)
        )
          return false;
        const linked = new Set(m.vertices.slice(0, 1));
        for (const p of linked) for (const other of p.links) linked.add(other);
        if (linked.size !== m.vertices.length) return false;
      }
      smash(center);
      grab([
        { x: 175, y: 190 },
        { x: 225, y: 210 },
      ]);
      for (let i = 0; i < 28; i++) {
        drag([
          { x: 175 - 4 * i, y: 190 - 1.3 * i },
          { x: 225 + 4 * i, y: 210 + 1.3 * i },
        ]);
        advance();
      }
      renderer.paint(simTime);
      const ok =
        renderer.gl.getError() === 0 &&
        loose().every((a) => Number.isFinite(a.x + a.y)) &&
        limbs.every((a) => a.kind === "legShard") &&
        legVertices.length > 60;
      init();
      return ok;
    });
    assert.ok(crowded, "render every broken leg together with the body");
    const samples = await p.evaluate(() => {
      const types = ["crack", "chip", "snap", "rub", "squish"];
      return types.map((type) => {
        const b = makeSound(type),
          x = b.getChannelData(0);
        const peak = x.reduce((s, v) => Math.max(s, Math.abs(v)), 0);
        return { peak, length: b.duration, end: x[x.length - 1] };
      });
    });
    assert.ok(
      samples.every(
        (s) => s.peak > 0.1 && s.peak <= 1 && s.length <= 0.27 && Math.abs(s.end) < 0.01,
      ),
      "short non-silent sound effects end on a quiet sample",
    );
    assert.ok(await p.evaluate(() => !enabled && sound.getAttribute("aria-pressed") === "false"));
    await p.click("#sound");
    assert.ok(await p.evaluate(() => enabled && sound.getAttribute("aria-pressed") === "true"));
    // Exercise the complete fallback with WebGL2 unavailable.
    const fallback = await browser.newPage({ viewport: { width: 390, height: 820 } });
    fallback.on("pageerror", (e) => errors.push(e.message));
    await fallback.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === "webgl2" ? null : original.call(this, type, ...args);
      };
    });
    await fallback.goto(pathToFileURL("index.html").href);
    await fallback.waitForFunction(() => typeof cells !== "undefined" && cells?.length);
    const area = await fallback.locator("canvas").boundingBox();
    await fallback.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
    await fallback.mouse.down();
    await fallback.mouse.move(area.x + area.width * 0.84, area.y + area.height / 2, { steps: 12 });
    await fallback.mouse.up();
    await fallback.waitForTimeout(490);
    assert.ok(
      await fallback.evaluate(
        () =>
          !renderer &&
          splitCount === 0 &&
          solidVertices.some((b) => b.x - b.ox > 24) &&
          solidVertices.filter((b) => b.ox < cx - 60).every((b) => Math.abs(b.x - b.ox) < 4) &&
          field.getImageData(0, 0, grid, grid).data.some((x) => x > 0),
      ),
    );
    await fallback.click("#reset");
    await fallback.mouse.click(area.x + area.width * 0.2, area.y + area.height * 0.475);
    await fallback.waitForTimeout(490);
    assert.ok(
      await fallback.evaluate(
        () =>
          !renderer &&
          brokenAt === null &&
          legVertices.length > 0 &&
          limbs.some((a) => a.kind === "legShard") &&
          field.getImageData(0, 0, grid, grid).data.some((x) => x > 0),
      ),
    );
    await fallback.close();
    assert.deepEqual(errors, []);
    console.log("Gesture, rendering, reset and layout checks passed");
  } finally {
    await browser.close();
  }
})();
