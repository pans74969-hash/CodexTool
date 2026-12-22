import { test } from "node:test";
import assert from "node:assert/strict";
import { Mine } from "../src/mine.js";
import { firstStone, prospects, strikeProfile } from "../src/round.js";

function drill(m, p, run = 0, draw = false) {
  const hit = {
    x: p.x,
    y: p.y,
    z: m.rock.front(p.x, p.y),
    ...strikeProfile(m.rock.hits, !m.rock.hits, run),
  };
  assert.ok(Number.isFinite(hit.z));
  assert.ok(m.strike(hit, draw) > 0);
  return hit;
}
test("a strike removes a real chip and leaves distant rock unchanged", () => {
  const m = new Mine(firstStone),
    r = m.rock;
  const outer = r.front(-0.68, 0.16),
    center = r.front(0, 0);
  drill(m, { x: 0, y: 0 }, 0, true);
  assert.ok(center - r.front(0, 0) > 0.29);
  assert.equal(r.front(-0.68, 0.16), outer);
  assert.ok(r.fragment.index.count > 0);
  const part = r.fragment.getAttribute("position");
  for (let n = 0; n < part.count; n++) assert.ok(Math.hypot(part.getX(n), part.getY(n)) < 0.53);
  assert.equal(m.sites.length, 4);
  assert.ok(m.sites[0].open > 0 && m.sites[0].open < 0.65);
  for (const g of m.sites.slice(1)) assert.equal(g.open, 0);
});
test("separate taps along a face never unzip the whole boulder", () => {
  const m = new Mine(firstStone);
  const a = m.rock.front(0.77, 0.1);
  for (const p of [
    { x: -0.33, y: 0.23 },
    { x: -0.74, y: 0.29 },
    { x: -0.9, y: -0.22 },
  ])
    drill(m, p);
  assert.equal(m.rock.front(0.77, 0.1), a);
  assert.ok(m.rock.front(0, -0.4) > 0.35);
});
test("opening near the edges reveals an inclusion in the actual pocket", () => {
  for (const [x, y] of [
    [-0.91, 0.19],
    [0.98, 0],
    [0.25, -0.77],
    [-0.3, 0.7],
    [0, 0],
  ]) {
    const m = new Mine(firstStone);
    drill(m, { x, y });
    const g = m.sites[0];
    assert.ok(g.open > 0);
    assert.ok(Math.hypot(g.x - x, g.y - y) < 0.19);
  }
});
test("extraction depends on the remaining material and preserves a socket", () => {
  const m = new Mine(firstStone);
  drill(m, { x: 0, y: 0 });
  const g = m.sites[0],
    origin = [g.x, g.y, g.top];
  for (let i = 0; i < 14 && !g.loose; i++) drill(m, g.next, i);
  assert.ok(g.loose);
  assert.deepEqual([g.x, g.y, g.top], origin);
  assert.ok(m.rock.front(g.x, g.y) < g.top - g.size);
});
test("deep stones can be worked through, with identical material after replay", () => {
  const stone = prospects(firstStone)[1],
    m = new Mine(stone);
  const history = [drill(m, { x: 0.12, y: -0.08 }, 0, true)];
  for (const g of m.sites) {
    for (let n = 0; n < 14 && !g.loose; n++) history.push(drill(m, g.next, n, true));
    assert.ok(g.loose);
  }
  const replay = new Mine(stone, history);
  assert.deepEqual(m.sites, replay.sites);
  assert.ok(m.rock.field.every((v, i) => v === replay.rock.field[i]));
  assert.ok(m.rock.geometry.index.count === replay.rock.geometry.index.count);
});
