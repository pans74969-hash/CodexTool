const assert = require("node:assert/strict"),
  fs = require("fs");
const { chromium } = require("playwright-core");
(async () => {
  const b = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined,
  });
  try {
    const p = await b.newPage({
      viewport: { width: 390, height: 820 },
      hasTouch: true,
      isMobile: true,
    });
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.on("console", (e) => {
      if (e.type() === "warning") console.log(e.text().slice(0, 180));
    });
    await p.goto(require("url").pathToFileURL("index.html").href);
    await p.waitForFunction(
      () => typeof cells !== "undefined" && cells?.length,
      {},
      { timeout: 5000 },
    );
    await p.evaluate(() => init(77));
    const r = await p.locator("canvas").boundingBox(),
      x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    let d = await p.context().newCDPSession(p);
    let send = (type, h) =>
      d.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: h
          ? [
              { x: x - h, y: y - 6, id: 1 },
              { x: x + h, y: y + 6, id: 2 },
            ]
          : [],
      });
    fs.mkdirSync("test-results", { recursive: true });
    async function snap(name) {
      await p.waitForTimeout(160);
      let z = await p.evaluate(() => ({
        gold: solidVertices.reduce((sum, v) => sum + v.gold, 0),
        gpu: !!renderer,
        n: roe.drops.length,
        s: roe.strings.length,
        blend:
          roe.drops.reduce((a, b) => a + b.blend, 0) /
          Math.max(1, roe.drops.length),
        folds,
      }));
      console.log(name, z);
      await p.screenshot({ path: "test-results/" + name + ".png", clip: r });
      return z;
    }
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(450);
    const start = await snap("burst");
    await send("touchStart", 22);
    for (let h = 26; h <= 118; h += 4) await send("touchMove", h);
    const wide = await snap("silk");
    for (let h = 114; h >= 14; h -= 4) await send("touchMove", h);
    await send("touchEnd");
    const fold = await snap("fold");
    await p.click("#reset");
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.waitForFunction(() => roe.drops.length > 30, {}, { timeout: 4000 });
    await p.mouse.up();
    assert(await p.evaluate(() => roe.drops.length + roe.budget === 128));
    await p.click("#reset");
    assert.equal(
      await p.evaluate(() => roe.drops.length + roe.strings.length),
      0,
    );
    assert(
      start.gpu &&
        start.n > 0 &&
        wide.s &&
        fold.blend > wide.blend &&
        fold.folds &&
        fold.gold > wide.gold,
    );
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
