import { Boulder, randomSource } from "./stone.js";
import { deposits } from "./round.js";
const { cos, sin, PI, hypot } = Math;
const band = Array.from({ length: 12 }, (_, i) => [cos((i * PI) / 6), sin((i * PI) / 6)]);

export class Mine {
  constructor(stone, history = []) {
    this.rock = new Boulder(stone.seed, false);
    this.stone = stone;
    this.sites = [];
    for (const cut of history) this.strike(cut, false);
    this.rock.rebuild();
  }
  place({ x, y }) {
    // On the thin outermost lip, seat the lead slightly inboard.
    const d = hypot(x / 1.03, y / 0.86);
    if (d > 1) {
      const f = Math.min(1 - 1 / d, 0.16 / hypot(x, y));
      x *= 1 - f;
      y *= 1 - f;
    }
    this.sites = deposits(this.stone, { x, y }).map((s) => {
      const front = this.rock.front(s.x, s.y);
      return { ...s, top: front - s.depth, loose: false, open: 0 };
    });
  }
  sample(g) {
    const { size, x, y, top } = g;
    const center = this.rock.front(x, y);
    let highest = -Infinity,
      next = null;
    let open = 0;
    for (const [dx, dy] of band) {
      const u = x + dx * size * 0.74,
        v = y + dy * size * 0.74;
      const z = this.rock.front(u, v);
      if (z < top - 0.16 * size) open++;
      else if (z > highest) {
        highest = z;
        next = { x: u, y: v, z };
      }
    }
    const visible = center < top - 0.006;
    g.open = (open + (visible ? 2 : 0)) / 14;
    g.next = visible ? next : { x, y, z: center };
    if (visible && open >= 10) {
      g.loose = true;
      g.open = 1;
      g.next = null;
      this.rock.seat(g);
    }
  }
  strike(hit, draw = true) {
    const { rock } = this;
    if (!this.sites.length) this.place(hit);
    rock.rng = randomSource(this.stone.seed ^ ((rock.hits + 1) * 7919));
    const volume = rock.carve(hit, hit.radius, hit.depth, draw);
    if (!volume) {
      if (!rock.hits) this.sites = [];
      return 0;
    }
    const before = this.sites.filter((g) => g.loose).length;
    for (const g of this.sites) if (!g.loose) this.sample(g);
    if (draw && this.sites.filter((g) => g.loose).length > before) rock.rebuild();
    return volume;
  }
}
