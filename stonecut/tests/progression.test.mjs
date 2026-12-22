import { test } from "node:test";
import assert from "node:assert/strict";
import { deposits, prospects, firstStone, score, strikeProfile } from "../src/round.js";
test("two equal colors double the entire tray and three triple it", () => {
  const a = { index: 0, price: 110 },
    b = { index: 1, price: 90 },
    c = { index: 2, price: 350 };
  assert.deepEqual(score([]), { total: 0, multiplier: 1 });
  assert.equal(score([a, b, c]).total, 550);
  assert.equal(score([a, b, a]).total, 620);
  assert.equal(score([a, a, a]).total, 990);
});
test("the choice of a third gem can beat a pricier single gem", () => {
  const pair = [
    { index: 3, price: 450 },
    { index: 4, price: 720 },
  ];
  assert.ok(
    score([...pair, { index: 4, price: 230 }]).total >
      score([...pair, { index: 5, price: 1020 }]).total,
  );
});
test("all stones offer at least one pair, and deep stones have a triple", () => {
  let stone = firstStone;
  for (let i = 0; i < 100; i++) {
    const [a, b] = prospects(stone);
    const sites = deposits(b);
    assert.deepEqual(sites, deposits(b));
    assert.equal(sites.length, 4);
    assert.equal(sites.filter((g) => g.index === sites[0].index).length, 3);
    assert.equal(deposits(a).filter((g) => g.index === deposits(a)[0].index).length >= 2, true);
    assert.ok(sites.slice(1).every((g) => g.depth >= 0.55));
    stone = i % 2 ? a : b;
  }
});
test("power changes the size of a real cut with bounded long-term growth", () => {
  const tap = strikeProfile(0, false, 0),
    repeat = strikeProfile(0, false, 3),
    experienced = strikeProfile(75, false, 3);
  assert.ok(tap.radius < repeat.radius && repeat.radius < experienced.radius);
  assert.ok(tap.depth < repeat.depth && repeat.depth < experienced.depth);
  assert.ok(strikeProfile(1e6, false, 20).depth < 0.4);
});
