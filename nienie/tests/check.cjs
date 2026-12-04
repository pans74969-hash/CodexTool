const assert = require("node:assert/strict");
require("fs").mkdirSync("test-results", { recursive: true });
const { chromium } = require("playwright-core");
(async () => {
  let b = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined,
  });
  try {
    let p = await b.newPage({
      viewport: { width: 390, height: 820 },
      hasTouch: true,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(require("url").pathToFileURL("index.html").href);
    await p.waitForFunction(() => typeof cells !== "undefined");
    let r = await p.locator("canvas").boundingBox(),
      x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    let snap = async (name) => {
      await p.waitForTimeout(550);
      await p.screenshot({
        path: "test-results/" + name + ".png",
        clip: { x: 0, y: y - 200, width: 390, height: 400 },
      });
      console.log(
        name,
        await p.evaluate(() => [
          hands.size,
          balls.length,
          material({ x: 200, y: 200 }),
          material({ x: 55, y: 90 }),
        ]),
      );
    };
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 110, y + 45, { steps: 10 });
    await snap("pull");
    assert(
      await p.evaluate(
        () =>
          material({ x: 200, y: 200 }).x < 180 &&
          Math.abs(material({ x: 55, y: 90 }).x - 55) < 1,
      ),
    );
    await p.mouse.move(x, y, { steps: 10 });
    await p.mouse.up();
    await snap("back");
    assert(
      await p.evaluate(
        () => Math.abs(material({ x: 200, y: 200 }).x - 200) < 6,
      ),
    );
    await p.click("#reset");
    let d = await p.context().newCDPSession(p);
    let send = (type, h) =>
      d.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: h
          ? [
              { x: x - h, y, id: 1 },
              { x: x + h, y, id: 2 },
            ]
          : [],
      });
    await send("touchStart", 26);
    for (let i = 32; i <= 132; i += 10) await send("touchMove", i);
    await snap("two");
    assert(await p.evaluate(() => hands.size === 2 && balls.length > 0));
    await send("touchEnd");
    await p.click("#reset");
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(250);
    console.log(await p.evaluate(() => [balls.length, Math.max(...U)]));
    assert(await p.evaluate(() => balls.length > 0 && Math.max(...U) === 0));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
