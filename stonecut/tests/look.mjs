import { chromium } from "playwright-core";
import { fingertip } from "./touch.mjs";
import { pathToFileURL } from "node:url";
import { mkdir } from "node:fs/promises";
await mkdir("test-results", { recursive: true });
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    offline: true,
  });
  const finger = await fingertip(p);
  const wait = (t) => p.waitForTimeout(t);
  const shot = (n) => p.screenshot({ path: "test-results/" + n + ".png" });
  const info = () => p.evaluate(() => inspectStone());
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 500));
  });
  p.setDefaultTimeout(3700);
  await p.goto(pathToFileURL("index.html") + "?qa");
  await p.waitForFunction(() => window.inspectStone?.().ready);
  await wait(335);
  await shot("rock");
  await p.touchscreen.tap(195, 389);
  await wait(530);
  await shot("glint");
  const { sites } = await info();
  console.log(sites, (await info()).gems);
  for (const id of [0, 1, 3, 2]) {
    const pt = sites[id];
    await finger.down(pt);
    for (let i = 0; i < 14; i++) {
      await wait(192);
      let r = await info();
      if (id === 0 && [0, 2, 4].includes(i)) await shot("dig" + i);
      if (r.gems[id].loose) break;
    }
    await finger.up();
    await wait(480);
    await shot("free" + id);
    let state = await info();
    console.log(
      id,
      state.hits,
      state.gems.map((g) => g.open.toFixed(2)),
      state.tray,
    );
    if (id === 3) continue;
    await p.touchscreen.tap(...pt);
    await wait(334);
    await shot("pop" + id);
    await wait(810);
    await shot("tray" + id);
  }
  await wait(640);
  await shot("pay");
  let r = await info();
  console.log(r.bank, r.tray, r.completed);
} finally {
  await b.close();
}
