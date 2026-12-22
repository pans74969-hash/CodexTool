import { fingertip } from "./touch.mjs";
import { chromium } from "playwright-core";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { mkdir } from "node:fs/promises";
let browser;
before(async () => {
  await mkdir("test-results", { recursive: true });
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
});
after(() => browser?.close());
test("standalone page accepts the first tap without a network connection", async (t) => {
  const page = await browser.newPage({
    viewport: { width: 360, height: 720 },
    hasTouch: true,
    isMobile: true,
    offline: true,
  });
  t.after(() => page.close());
  await page.goto(pathToFileURL("index.html").href);
  await page.touchscreen.tap(182, 350);
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("stonecut.mine.1"))?.round.history.length > 0,
    null,
    {
      timeout: 5500,
    },
  );
  assert.equal(await page.evaluate(() => typeof window.inspectStone), "undefined");
  assert.ok(await page.locator("#error").isHidden());
  const bench = page.locator("#workbench img");
  const isPortrait = () =>
    bench.evaluate(async (img) => {
      await img.decode();
      return img.naturalHeight > img.naturalWidth;
    });
  assert.equal(await isPortrait(), true);
  await page.setViewportSize({ width: 900, height: 540 });
  await page.waitForFunction(
    () => {
      const img = document.querySelector("#workbench img");
      return img.complete && img.naturalWidth > img.naturalHeight;
    },
    null,
    { timeout: 4500 },
  );
  assert.equal(await isPortrait(), false);
  assert.ok(
    await page.locator("#shadow").evaluate((el) => {
      const pixels = el.getContext("2d").getImageData(0, 0, el.width, el.height).data;
      return pixels.some((n, i) => i % 4 === 3 && n > 100);
    }),
  );
});
async function setup(t, phone = false, mockFeedback) {
  const page = await browser.newPage(
    phone
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1440, height: 900 } },
  );
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  if (mockFeedback) await page.addInitScript(mockFeedback);
  await page.goto(pathToFileURL("index.html") + "?qa");
  page.setDefaultTimeout(6500);
  await page.waitForFunction(() => window.inspectStone?.().ready);
  return {
    page,
    info: () => page.evaluate(() => inspectStone()),
    shot: (name) => page.screenshot({ path: "test-results/" + name + ".png" }),
  };
}

const soundStub = () => {
  window.taps = [];
  Object.defineProperty(navigator, "vibrate", {
    value: (n) => {
      if (n) taps.push(n);
      return true;
    },
  });
};

async function exposeGem(page, info, id) {
  const finger = await fingertip(page);
  const s = await info();
  if (s.gems[id].loose) return;
  await finger.down(s.sites[id]);
  await page.waitForFunction((id) => inspectStone().gems[id]?.loose, id);
  await finger.up();
}
async function collect(page, info, id) {
  await page.touchscreen.tap(...(await info()).sites[id]);
  await page.waitForFunction((id) => !inspectStone().flight && inspectStone().tray.includes(id), id);
}
test("a tap sees just a small part of the first diamond, and reload preserves the excavation", async (t) => {
  const { page, info, shot } = await setup(t, true, soundStub);
  await page.touchscreen.tap(12, 160);
  await page.waitForTimeout(150);
  assert.equal((await info()).hits, 0);
  await page.touchscreen.tap(...(await info()).sites[0]);
  await page.waitForFunction(() => inspectStone().hits === 1);
  const first = await info();
  assert.ok(first.gems[0].open > 0 && first.gems[0].open < 0.5);
  assert.ok(first.gems.slice(1).every((g) => g.open === 0));
  assert.equal(first.bank, 0);
  assert.deepEqual(await page.evaluate(() => taps), [[34, 30, 16]]);
  await page.waitForTimeout(535);
  await shot("first-cut");
  await page.reload();
  await page.waitForFunction(() => window.inspectStone?.().ready);
  assert.deepEqual((await info()).gems, first.gems);
  await page.tap("#vibrate");
  await page.reload();
  await page.waitForFunction(() => window.inspectStone?.().ready);
  assert.equal(await page.getByRole("button", { name: "打开震动" }).count(), 1);
});
test("holding excavates until loose, then stops without automatically taking the gem", async (t) => {
  const { page, info } = await setup(t, true);
  const finger = await fingertip(page);
  const point = (await info()).sites[0];
  await finger.down(point);
  await page.waitForFunction(() => inspectStone().gems[0]?.loose);
  const dug = await info();
  assert.ok(dug.hits > 2);
  await page.waitForTimeout(460);
  await finger.up();
  assert.equal((await info()).hits, dug.hits);
  assert.equal((await info()).bank, 0);
  assert.equal(await page.locator("#quotes button").count(), 1);
  await collect(page, info, 0);
  const saved = await info();
  assert.equal(saved.bank, dug.gems[0].price);
  assert.equal(saved.counts[5], 1);
  await page.reload();
  await page.waitForFunction(() => window.inspectStone?.().ready);
  assert.deepEqual((await info()).tray, [0]);
  assert.equal((await info()).bank, saved.bank);
  assert.equal(await page.locator("#quotes button").count(), 0);
  await page.tap("#inventory");
  assert.equal(await page.locator(".item").count(), 6);
  assert.doesNotMatch(await page.locator("body").innerText(), /\p{L}/u);
  await page.tap("#close");
});
test("a tap-only player can collect three stones and play a second rock", async (t) => {
  const { page, info, shot } = await setup(t);
  const t0 = (await info()).frames.length;
  for (const id of [0, 1, 2]) {
    const pt = (await info()).sites[id];
    for (let attempt = 0; attempt < 18; attempt++) {
      const before = await info();
      if (before.gems[id]?.loose) break;
      await page.mouse.click(...pt);
      await page.waitForFunction((n) => inspectStone().hits > n, before.hits);
    }
    assert.ok((await info()).gems[id].loose);
    await page.mouse.click(...pt);
    await page.waitForFunction((id) => !inspectStone().flight && inspectStone().tray.includes(id), id);
  }
  const s = await info(),
    frames = s.frames.slice(t0);
  assert.equal(s.bank, 2 * (s.gems[0].price + s.gems[1].price + s.gems[2].price));
  assert.ok(s.completed);
  const intervals = frames
    .slice(1)
    .map((m, i) => m - frames[i])
    .sort((a, b) => a - b);
  console.log("1440x900 excavation", {
    fps: Math.round((intervals.length * 10000) / (frames.at(-1) - frames[0])) / 10,
    p95Ms: intervals[Math.floor(0.95 * intervals.length)].toFixed(1),
  });
  await page.waitForSelector("#choices button");
  await page.waitForTimeout(320);
  await shot("payout-desktop");
  await page.reload();
  await page.waitForSelector("#choices button");
  assert.equal((await info()).bank, s.bank);
  await page.locator("#choices button").last().click();
  await page.waitForFunction(() => inspectStone().ready && inspectStone().level === 2);
  const next = await info();
  assert.ok(next.stone.deep);
  assert.equal(next.bank, s.bank);
  assert.equal(next.hits, 0);
});
test("the last spot offers a genuine four-for-three choice with a pair preview", async (t) => {
  const { page, info, shot } = await setup(t, true);
  await page.touchscreen.tap(...(await info()).sites[0]);
  await page.waitForFunction(() => inspectStone().hits === 1);
  for (const id of [0, 1, 3, 2]) {
    await exposeGem(page, info, id);
    if (id < 2) await collect(page, info, id);
  }
  await page.waitForTimeout(490);
  await shot("selection");
  const before = await info();
  assert.equal(await page.locator("#quotes button").count(), 2);
  assert.equal(await page.locator("#quotes em").innerText(), "×2");
  await page
    .locator("#quotes button")
    .filter({ has: page.locator("em") })
    .tap();
  await page.waitForSelector("#choices button");
  const out = await info();
  assert.deepEqual(out.tray, [0, 1, 2]);
  assert.equal(out.bank, (before.bank + before.gems[2].price) * 2);
  assert.equal(out.counts[before.gems[3].index], 0);
});
test("moving and cancelling a touch never draws a path through the rock", async (t) => {
  const { page, info } = await setup(t, true);
  const finger = await fingertip(page);
  const pt = (await info()).sites[0];
  await finger.down(pt);
  await finger.move([63, 405]);
  await finger.up();
  await finger.down(pt);
  await finger.cancel();
  await page.waitForTimeout(240);
  assert.equal((await info()).hits, 0);
  await finger.down(pt);
  await page.waitForFunction(() => inspectStone().hits === 1);
  await finger.move([75, 371]);
  await finger.up();
  await page.waitForTimeout(365);
  assert.equal((await info()).hits, 1);
});
test("keeps previous wallet, collection and preferences separate from the new cuts", async (t) => {
  const { page, info } = await setup(t, true, () => {
    localStorage.setItem(
      "stonecut.shell.1",
      JSON.stringify({ coins: 1452, counts: [0, 1, 2, 3, 0, 0], strokes: 27, muted: true }),
    );
    Object.defineProperty(navigator, "vibrate", { value: undefined });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const s = await info();
  assert.equal(s.bank, 1452);
  assert.deepEqual(s.counts, [0, 1, 2, 3, 0, 0]);
  assert.equal(s.hits, 0);
  assert.equal(s.strokes, 27);
  assert.ok(await page.locator("#vibrate").isHidden());
  await page.touchscreen.tap(290, 380);
  await page.waitForFunction(() => inspectStone().hits === 1);
  assert.ok((await info()).glimpse);
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem("stonecut.shell.1")).strokes),
    27,
  );
});
