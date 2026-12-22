import { chromium } from "playwright-core";
import { fingertip } from "./touch.mjs";
import { pathToFileURL } from "node:url";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
await mkdir("test-results", { recursive: true });
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    offline: true,
  });
  const finger = await fingertip(page);
  const shot = (n) => page.screenshot({ path: "test-results/" + n + ".png" });
  const info = () => page.evaluate(() => inspectStone());
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 200));
  });
  page.setDefaultTimeout(4800);
  await page.goto(pathToFileURL("index.html") + "?qa");
  let balance = 0;
  for (let i = 1; i <= 6; i++) {
    await page.waitForFunction((i) => window.inspectStone?.().ready && inspectStone().level === i, i);
    const s = await info();
    assert.equal(s.bank, balance);
    assert.equal(s.hits, 0);
    await page.touchscreen.tap(195 + ((i % 3) - 1) * 55, s.middle + Math.sin(i) * 26);
    await page.waitForFunction(() => inspectStone().hits === 1);
    const a = await info();
    assert.ok(a.gems[0].open > 0);
    const points = a.sites;
    await page.waitForTimeout(465);
    await shot("ore" + i);
    const chosen = [0, 1, 2, 3]
      .sort(
        (x, y) =>
          Number(a.gems[y].index === a.gems[0].index) - Number(a.gems[x].index === a.gems[0].index) ||
          a.gems[y].price - a.gems[x].price,
      )
      .slice(0, 3);
    for (const id of chosen) {
      if (!(await info()).gems[id].loose) {
        await finger.down(points[id]);
        await page.waitForFunction((id) => inspectStone().gems[id].loose, id);
        await finger.up();
      }
      await page.waitForTimeout(260);
      if (id === chosen[2]) await shot("pick" + i);
      await page.touchscreen.tap(...points[id]);
      await page.waitForFunction(
        (id) => inspectStone().tray.includes(id) && !inspectStone().flight,
        id,
      );
    }
    const out = await info();
    assert.deepEqual(out.tray, chosen);
    assert.equal(out.completed, true);
    const multiplier = chosen.filter((k) => a.gems[k].index === a.gems[0].index).length;
    assert.equal(out.price, chosen.reduce((sum, id) => sum + a.gems[id].price, 0) * multiplier);
    balance += out.price;
    assert.equal(out.bank, balance);
    await page.waitForSelector("#choices button");
    await page.waitForTimeout(255);
    await shot("trio" + i);
    console.log(i, s.stone.deep ? "deep" : "light", out.hits, "blows", multiplier, "times", out.price);
    assert.doesNotMatch(await page.locator("body").innerText(), /\p{L}/u);
    await page
      .locator("#choices button")
      .nth(i % 2)
      .tap();
  }
  await page.waitForFunction(() => inspectStone().level === 7 && inspectStone().ready);
  assert.deepEqual(errors, []);
  console.log("Balance", balance);
} finally {
  await browser.close();
}
