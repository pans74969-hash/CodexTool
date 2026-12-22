import { canvas } from "./art.js";

// Coordinates match the plane that flattens the base of the rock in stone.js.
// Recompute only on a mesh replacement. A small, soft mask keeps the grain visible.
const density = 80;
const left = -2,
  top = 0.25,
  width = 5,
  height = 1.5;

export class TableShadow {
  constructor(el) {
    this.el = el;
    el.width = width * density;
    el.height = height * density;
    this.surface = el.getContext("2d");
    this.mask = canvas(el.width, el.height);
    this.pixels = this.mask.createImageData(el.width, el.height);
    for (let i = 0; i < this.pixels.data.length; i += 4) {
      this.pixels.data[i] = 24;
      this.pixels.data[i + 1] = 10;
      this.pixels.data[i + 2] = 5;
    }
  }
  resize(screenWidth, unit, centerY) {
    Object.assign(this.el.style, {
      width: width * unit + "px",
      height: height * unit + "px",
      left: screenWidth * 0.5 + left * unit + "px",
      top: centerY + top * unit + "px",
    });
  }
  update(positions) {
    const ctx = this.surface,
      stride = this.el.width;
    const bits = this.pixels.data;
    ctx.clearRect(0, 0, this.el.width, this.el.height);
    // Soft window light, diffuse occlusion, then the dark contact edge.
    for (const [reach, falloff, blur, alpha] of [
      [0.53, 0, 8.5, 0.57],
      [0.065, 1.6, 5.5, 0.79],
      [0, 7.5, 1.6, 0.96],
    ]) {
      for (let i = 3; i < bits.length; i += 4) bits[i] = 0;
      for (let i = 0; i < positions.length; i += 3) {
        const x = positions[i],
          y = positions[i + 1],
          z = positions[i + 2];
        const floor = 1.04 + 0.24 * z;
        const h = Math.max(0, y + floor);
        const value = 255 * (1 - h * falloff);
        if (value <= 0) continue;
        const u = Math.round((x + h * reach - left) * density);
        const v = Math.round((floor - h * reach * 0.11 - top) * density);
        const start = ((v - 1) * stride + u - 1) * 4 + 3;
        for (let row = start; row <= start + stride * 8; row += stride * 4) {
          for (let j = row; j < row + 12; j += 4) if (bits[j] < value) bits[j] = value;
        }
      }
      this.mask.putImageData(this.pixels, 0, 0);
      ctx.filter = "blur(" + blur + "px)";
      ctx.globalAlpha = alpha;
      ctx.drawImage(this.mask.canvas, 0, 0);
    }
  }
}
