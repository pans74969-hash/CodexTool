// Sample the time from input dispatch to the first draw containing a cut.
// This measures browser callbacks, not a physical display or the motor.
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
try {
  for (let i = 0; i < 5; i++) {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await p.goto(pathToFileURL("index.html") + "?qa");
    await p.waitForFunction(() => window.inspectStone?.().ready);
    const [x, y] = await p.evaluate(() => {
      const marks = (window.measured = {});
      let prev = 0;
      document.addEventListener(
        "pointerdown",
        () => {
          marks.down = performance.now();
        },
        true,
      );
      Object.defineProperty(navigator, "vibrate", {
        value: (pattern) => {
          marks.pattern = pattern;
          marks.pulse = performance.now() - marks.down;
          return true;
        },
      });
      function record() {
        const state = inspectStone();
        const t = performance.now();
        if (marks.down && state.hits) {
          marks.draw = t - marks.down;
          marks.frame = t - prev;
          marks.peek = state.glimpse;
          return;
        }
        prev = t;
        requestAnimationFrame(record);
      }
      requestAnimationFrame(record);
      return inspectStone().sites[0];
    });
    await p.waitForTimeout(680);
    await p.touchscreen.tap(x, y);
    await p.waitForFunction(() => window.measured.draw, {}, { timeout: 4000 });
    console.log(await p.evaluate(() => window.measured));
    await p.close();
  }
} finally {
  await b.close();
}
