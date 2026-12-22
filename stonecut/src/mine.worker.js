import { Boulder } from "./stone.js";
import { Mine } from "./mine.js";
import { prospects } from "./round.js";
let mine;
function pack(g) {
  const out = {};
  for (const [k, a] of Object.entries({ ...g.attributes, index: g.index })) {
    out[k] = a.array.slice(0, a.count * a.itemSize);
  }
  return out;
}
function send(data, geometries) {
  self.postMessage(
    data,
    geometries.filter(Boolean).flatMap((g) => Object.values(g).map((a) => a.buffer)),
  );
}
self.onmessage = ({ data }) => {
  const start = performance.now();
  if (data.stone) mine = new Mine(data.stone, data.history);
  const volume = data.hit ? mine.strike(data.hit) : 0;
  const arrays = data.hit && !volume ? null : pack(mine.rock.geometry);
  const fragment = data.hit && mine.rock.fragment ? pack(mine.rock.fragment) : null;
  send({ arrays, fragment, volume, sites: mine.sites, ms: performance.now() - start }, [
    arrays,
    fragment,
  ]);
  if (data.previews) {
    const choices = prospects(mine.stone).map((s) => pack(new Boulder(s.seed).geometry));
    send({ choices }, choices);
  }
};
