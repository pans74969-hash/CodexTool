// Local developer recording of an actual run. Capture just the game tab
// and a copy of its synthesized audio bus. No system audio or microphone.
import { fingertip } from "./touch.mjs";
import { chromium } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
await mkdir("test-results", { recursive: true });
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  args: ["--autoplay-policy=no-user-gesture-required"],
});
try {
  const p = await b.newPage({
    viewport: { width: 720, height: 1280 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    offline: true,
  });
  p.on("pageerror", (e) => console.log(e));
  p.setDefaultTimeout(4500);
  await p.addInitScript(() => {
    const Original = window.AudioContext;
    const audio = new Original();
    const dest = audio.createMediaStreamDestination();
    const silence = audio.createConstantSource();
    silence.offset.value = 0;
    silence.connect(dest);
    silence.start();
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (...args) {
      if (args[0] === audio.destination) connect.call(this, dest);
      return connect.apply(this, args);
    };
    window.AudioContext = function () {
      return audio;
    };
    const preview = document.createElement("canvas");
    preview.width = 720;
    preview.height = 1280;
    const ctx = preview.getContext("2d");
    const stream = preview.captureStream(12);
    stream.addTrack(dest.stream.getAudioTracks()[0]);
    const rec = new MediaRecorder(stream, {
      mimeType: "video/mp4;codecs=avc1.42001f,mp4a.40.2",
      videoBitsPerSecond: 8700000,
      audioBitsPerSecond: 128000,
    });
    const frames = [];
    rec.ondataavailable = (e) => frames.push(e.data);
    window.capture = async (b64) => {
      const s = atob(b64),
        data = new Uint8Array(s.length);
      for (let i = 0; i < data.length; i++) data[i] = s.charCodeAt(i);
      const pic = await createImageBitmap(new Blob([data], { type: "image/jpeg" }));
      ctx.drawImage(pic, 0, 0, preview.width, preview.height);
      pic.close();
    };
    window.recordStart = async () => {
      await audio.resume();
      frames.length = 0;
      rec.start();
    };
    window.recordStop = () =>
      new Promise((resolve) => {
        rec.onstop = () => {
          const file = new FileReader();
          file.onload = () => resolve(file.result.split(",")[1]);
          file.readAsDataURL(new Blob(frames));
        };
        rec.stop();
      });
  });
  await p.goto(pathToFileURL("index.html") + "?qa");
  await p.waitForFunction(() => window.inspectStone?.().ready);
  const cdp = await p.context().newCDPSession(p);
  const shots = [];
  let n = 0,
    busy = false;
  cdp.on("Page.screencastFrame", async ({ sessionId, data, metadata }) => {
    shots.push([metadata.timestamp * 1000, data]);
    await cdp.send("Page.screencastFrameAck", { sessionId });
    if (busy || shots.length % 4) return;
    busy = true;
    await p.evaluate((s) => capture(s), data);
    busy = false;
    n++;
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, everyNthFrame: 2 });
  await p.waitForTimeout(1280);
  await p.evaluate(() => recordStart());
  // Warm up the browser video encoder before the first visible gesture.
  await p.waitForTimeout(4050);
  await p.evaluate(() => recordStop());
  await p.evaluate(() => recordStart());
  const start = Date.now();
  shots.splice(0, shots.length - 1);
  const info = () => p.evaluate(() => inspectStone());
  const finger = await fingertip(p);
  const wait = (ms) => p.waitForTimeout(ms);
  await wait(455);
  await p.touchscreen.tap(...(await info()).sites[0]);
  await p.waitForFunction(() => inspectStone().hits === 1);
  await wait(495);
  const sites = (await info()).sites;
  for (const id of [0, 1, 2]) {
    if (!(await info()).gems[id].loose) {
      await finger.down(sites[id]);
      await p.waitForFunction((id) => inspectStone().gems[id].loose, id);
      await finger.up();
    }
    console.log("Uncovered", id, (await info()).hits, (Date.now() - start) / 1000);
    await wait(id === 2 ? 430 : 280);
    await p.touchscreen.tap(...sites[id]);
    await p.waitForFunction((id) => inspectStone().tray.includes(id) && !inspectStone().flight, id);
    await wait(87);
  }
  await p.waitForSelector("#choices button");
  assert.deepEqual((await info()).tray, [0, 1, 2]);
  console.log("Final tray", (await info()).price, (Date.now() - start) / 1000);
  await wait(Math.max(320, 10750 - (Date.now() - start)));
  await cdp.send("Page.stopScreencast");
  const seconds = (Date.now() - start) / 1000;
  const data = Buffer.from(await p.evaluate(() => recordStop()), "base64");
  await writeFile(
    "test-results/sequence.json",
    JSON.stringify(shots.map(([t, data]) => [Math.max(0, t - start), data])),
  );
  console.log("source", shots.length, "frames", shots[0][0] - start, shots.at(-1)[0] - start);
  assert.ok(data.length > 240000);
  await writeFile("test-results/raw-showcase.mp4", data);
  console.log({ frames: n, seconds, kb: data.length / 1024 });
} finally {
  await b.close();
}
