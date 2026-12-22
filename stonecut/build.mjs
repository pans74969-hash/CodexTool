import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const preview = process.argv.includes("--preview");
const read = (file) => readFile(file, "utf8").then((t) => t.replace(/^\uFEFF/, ""));
const bundle = async (entry, defines = {}) =>
  (
    await build({
      entryPoints: ["src/" + entry],
      bundle: true,
      minify: true,
      write: false,
      format: "iife",
      target: "es2020",
      loader: { ".glsl": "text" },
      define: defines,
      legalComments: "none",
    })
  ).outputFiles[0].text;
const worker = await bundle("mine.worker.js");
const script = await bundle("game.js", {
  WORKER_SOURCE: JSON.stringify(worker),
  FIRST_STRIKE_PREVIEW: JSON.stringify(preview),
});
const css = await read("src/style.css");
const backdrop = async (name) =>
  "data:image/webp;base64," + (await readFile("src/assets/bench-" + name + ".webp")).toString("base64");
const [wide, tall] = await Promise.all([backdrop("wide"), backdrop("tall")]);
const html = (await read("src/page.html"))
  .replace("BENCH_WIDE", () => wide)
  .replace("BENCH_TALL", () => tall)
  .replace("/*STYLE*/", () => css)
  .replace("/*SCRIPT*/", () => script.replace(/<\/script/gi, "<\\/script"));
const license = await read("node_modules/three/LICENSE");
if (preview) await mkdir("test-results", { recursive: true });
const output = preview ? "test-results/first-strike.html" : "index.html";
await writeFile(output, html + "\n<!-- Three.js\n" + license + "-->\n");
console.log("stonecut/" + output, Math.round(Buffer.byteLength(html) / 1024), "KiB");
