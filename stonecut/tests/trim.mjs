// Turn the Edge MediaRecorder fragments into a seekable, exact-length
// MP4 using the offline AVC frames and the original AAC track.
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const input = await readFile("test-results/raw-showcase.mp4");
const seconds = 10;
const encoded = JSON.parse(await readFile("test-results/avc.json", "utf8"));
const concat = (...items) => Buffer.concat(items);
function numbers(...values) {
  const out = Buffer.alloc(values.length * 4);
  values.forEach((v, k) => out.writeUInt32BE(v, k * 4));
  return out;
}
const box = (type, ...data) =>
  concat(numbers(data.reduce((size, v) => size + v.length, 8)), Buffer.from(type), ...data);
function parse(buf) {
  const items = [];
  for (let k = 0; k < buf.length; ) {
    const size = buf.readUInt32BE(k);
    assert.ok(size >= 8 && k + size <= buf.length);
    items.push({
      type: buf.toString("ascii", k + 4, k + 8),
      pos: k,
      bytes: buf.subarray(k, k + size),
      body: buf.subarray(k + 8, k + size),
    });
    k += size;
  }
  return items;
}
const children = (parent, name) => parse(parent.body).filter((i) => i.type === name);
const one = (parent, name) => children(parent, name)[0];
const root = { body: input },
  moov = one(root, "moov"),
  header = one(moov, "mvhd"),
  ftyp = one(root, "ftyp").bytes;
const adjust = (header, offset, value) => {
  const buf = Buffer.from(header.bytes);
  assert.equal(buf[8], 1);
  buf.writeBigUInt64BE(BigInt(value), offset + 8);
  return buf;
};
const duration = seconds * header.body.readUInt32BE(20);
const tracks = children(moov, "trak").map((trak) => {
  const tkhd = one(trak, "tkhd"),
    mdia = one(trak, "mdia"),
    mdhd = one(mdia, "mdhd"),
    minf = one(mdia, "minf");
  const id = tkhd.body.readUInt32BE(20);
  const video = one(mdia, "hdlr").body.toString("ascii", 8, 12) === "vide";
  const scale = mdhd.body.readUInt32BE(20),
    samples = [];
  let stsd = one(one(minf, "stbl"), "stsd").bytes;
  if (video) {
    const start = stsd.indexOf("avcC") - 4;
    assert.ok(start > 20);
    const end = start + stsd.readUInt32BE(start);
    const conf = box("avcC", Buffer.from(encoded.codec, "base64"));
    stsd = concat(stsd.subarray(0, start), conf, stsd.subarray(end));
    stsd.writeUInt32BE(stsd.length, 0);
    stsd.writeUInt32BE(stsd.length - 16, 16);
    for (const s of encoded.stream)
      samples.push({
        key: s.key,
        time: Math.round((s.time * scale) / 1e6),
        bytes: Buffer.from(s.data, "base64"),
      });
  } else
    for (const moof of children(root, "moof"))
      for (const frag of children(moof, "traf")) {
        if (one(frag, "tfhd").body.readUInt32BE(4) !== id) continue;
        let time = Number(one(frag, "tfdt").body.readBigUInt64BE(4));
        const trun = one(frag, "trun").body;
        const flags = trun.readUInt32BE(0) & 0xffffff;
        assert.equal(flags, video ? 0x305 : 0x301);
        let offset = moof.pos + trun.readInt32BE(8);
        for (let i = 0; i < trun.readUInt32BE(4); i++) {
          const k = (video ? 16 : 12) + i * 8;
          const span = trun.readUInt32BE(k),
            size = trun.readUInt32BE(k + 4);
          if (time < scale * seconds) {
            const bytes = input.subarray(offset, offset + size);
            assert.equal(bytes.length, size);
            if (samples.length && samples.at(-1).time >= time) samples.pop();
            samples.push({ time, offset, bytes, key: i === 0 });
          }
          time += span;
          offset += size;
        }
      }
  assert.ok(samples.length > 100);
  samples[0].time = 0;
  const times = samples.map((s, i) => (samples[i + 1]?.time ?? seconds * scale) - s.time);
  console.log(
    video ? "video" : "audio",
    samples.length,
    "samples, max gap",
    Math.max(...times) / scale,
  );
  assert.ok(times.every((t) => t > 0));
  assert.ok(Math.max(...times) < scale * 0.35, "Gap in recording");
  for (const s of samples) s.seconds = s.time / scale;
  return {
    samples,
    write(start) {
      const sync = video
        ? box(
            "stss",
            numbers(
              0,
              samples.filter((s) => s.key).length,
              ...samples.flatMap((s, i) => (s.key ? [i + 1] : [])),
            ),
          )
        : Buffer.alloc(0);
      const table = box(
        "stbl",
        stsd,
        box("stts", numbers(0, times.length, ...times.flatMap((t) => [1, t]))),
        sync,
        box("stsc", numbers(0, 1, 1, 1, 1)),
        box("stsz", numbers(0, 0, samples.length, ...samples.map((s) => s.bytes.length))),
        box("stco", numbers(0, samples.length, ...samples.map((s) => start + s.relative))),
      );
      return box(
        "trak",
        adjust(tkhd, 28, duration),
        box(
          "mdia",
          adjust(mdhd, 24, seconds * scale),
          one(mdia, "hdlr").bytes,
          box("minf", one(minf, video ? "vmhd" : "smhd").bytes, one(minf, "dinf").bytes, table),
        ),
      );
    },
  };
});
assert.equal(tracks.length, 2);
const all = tracks.flatMap((t) => t.samples).sort((a, b) => a.seconds - b.seconds);
let size = 0;
for (const s of all) {
  s.relative = size;
  size += s.bytes.length;
}
const movie = (offset) =>
  box("moov", adjust(header, 24, duration), ...tracks.map((t) => t.write(offset)));
const body = box("mdat", ...all.map((s) => s.bytes));
const out = concat(ftyp, movie(ftyp.length + movie(0).length + 8), body);
await writeFile("test-results/stonecut-10s.mp4", out);
console.log("Duration", seconds, "seconds", out.length, "bytes");
