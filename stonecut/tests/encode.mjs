// Encode timestamped screenshots after play so the device encoder's
// initialization and frame queue cannot stall the recorded gameplay.
import { chromium } from "playwright-core";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const raw = JSON.parse(await readFile("test-results/sequence.json", "utf8"));
const samples = [];
for (const [time, data] of raw) {
  if (time >= 10000) break;
  if (samples.length && Math.floor(time * 0.06) <= Math.floor(samples.at(-1)[0] * 0.06)) continue;
  samples.push([time, data]);
}
samples[0][0] = 0;
const gaps = samples.slice(1).map(([t], i) => t - samples[i][0]);
console.log("captured", samples.length, "frames, longest gap", Math.max(...gaps).toFixed(1), "ms");
const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
try {
  await writeFile("test-results/encoder.html", "<!DOCTYPE html><title>Local AVC encoder</title>");
  const p = await b.newPage();
  await p.goto(pathToFileURL("test-results/encoder.html").href);
  await p.evaluate(async () => {
    const stream = [],
      errors = [];
    const config = {
      codec: "avc1.420020",
      width: 720,
      height: 1280,
      bitrate: 13800000,
      framerate: 60,
      latencyMode: "quality",
      avc: { format: "avc" },
    };
    const base64 = (buf) => {
      let bytes = new Uint8Array(buf),
        str = "";
      for (let i = 0; i < bytes.length; i += 16384)
        str += String.fromCharCode(...bytes.subarray(i, i + 16384));
      return btoa(str);
    };
    const encoder = new VideoEncoder({
      error: (e) => errors.push(e.message),
      output: (frame, meta) => {
        if (meta.decoderConfig) window.codec = base64(meta.decoderConfig.description);
        const bytes = new Uint8Array(frame.byteLength);
        frame.copyTo(bytes);
        stream.push({ key: frame.type === "key", time: frame.timestamp, data: base64(bytes) });
      },
    });
    if (!(await VideoEncoder.isConfigSupported(config)).supported) config.latencyMode = "realtime";
    encoder.configure(config);
    let frames = 0;
    window.encode = async (batch) => {
      for (const [t, b64] of batch) {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const pic = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
        if (pic.width !== 720 || pic.height !== 1280)
          throw new Error("size " + pic.width + " x " + pic.height);
        const video = new VideoFrame(pic, { timestamp: Math.round(t * 1000) });
        encoder.encode(video, { keyFrame: frames++ % 90 === 0 });
        pic.close();
        video.close();
        if (errors.length) throw new Error(errors[0]);
        if (encoder.encodeQueueSize > 18) await encoder.flush();
      }
    };
    window.finish = async () => {
      await encoder.flush();
      encoder.close();
      return { codec, stream, errors };
    };
  });
  for (let i = 0; i < samples.length; i += 24)
    await p.evaluate((batch) => window.encode(batch), samples.slice(i, i + 24));
  const encoded = await p.evaluate(() => window.finish());
  console.log("encoded", encoded.stream.length, encoded.errors);
  assert.equal(encoded.stream.length, samples.length);
  assert.ok(encoded.stream[0].key);
  assert.ok(encoded.stream.every((s, i) => !i || s.time > encoded.stream[i - 1].time));
  await writeFile("test-results/avc.json", JSON.stringify(encoded));
} finally {
  await b.close();
}
