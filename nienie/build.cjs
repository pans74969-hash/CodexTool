const fs = require("node:fs");
process.chdir(__dirname);
const read = (file) => fs.readFileSync(file, "utf8");
const image = fs.readFileSync("assets/crab.png").toString("base64");
const game = [
  "material",
  "fragments",
  "legs",
  "dough",
  "roe",
  "paint",
  "pack",
  "shaders",
  "gpu",
  "sound",
  "game",
]
  .map((name) => read("src/" + name + ".js"))
  .join("\n")
  .replace("__CRAB__", image);
const html = read("src/page.html")
  .replace("/*STYLE*/", () => read("src/style.css"))
  .replace("/*GAME*/", () => game);
fs.writeFileSync("index.html", html);
