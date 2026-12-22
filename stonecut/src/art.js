import * as T from "three";
import { randomSource } from "./stone.js";
import mineral from "./mineral.glsl";
export function canvas(w, h = w) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d");
}
export function texture(ctx) {
  const t = new T.CanvasTexture(ctx.canvas);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
function noiseMap() {
  const n = 512,
    data = new Uint8Array(n * n * 4),
    rand = randomSource(176);
  const source = Float32Array.from({ length: n * n }, rand);
  const mix = (a, b, t) => a + (b - a) * t;
  const at = (x, y, d) => source[(x & (d - 1)) + n * (y & (d - 1))];
  function noise(x, y, d) {
    const u = (x * d) / n,
      v = (y * d) / n,
      a = u | 0,
      b = v | 0;
    let i = u - a,
      j = v - b;
    i *= i * (3 - 2 * i);
    j *= j * (3 - 2 * j);
    return mix(mix(at(a, b, d), at(a + 1, b, d), i), mix(at(a, b + 1, d), at(a + 1, b + 1, d), i), j);
  }
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = noise(i, j, 8),
        b = noise(i, j, 16),
        c = noise(i, j, 32),
        d = noise(i, j, 64),
        e = noise(i, j, 128),
        f = noise(i, j, 256);
      data[k++] = 255 * (0.34 * a + 0.27 * b + 0.18 * c + 0.13 * d + 0.08 * e);
      data[k++] = 255 * (0.32 * d + 0.32 * e + 0.36 * f);
      data[k++] = 255 * rand();
      data[k++] = 255 * a;
    }
  const t = new T.DataTexture(data, n, n);
  t.generateMipmaps = true;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
export const rockMaterial = () =>
  new T.ShaderMaterial({
    uniforms: {
      bed: { value: noiseMap() },
      sockets: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
      preview: { value: 0 },
      tip: { value: new T.Vector3() },
      lifted: { value: new T.Vector4() },
      shaft: { value: new T.Vector3(1, 1, 1) },
      tint: { value: new T.Vector3(1, 1, 1) },
      veins: { value: Array.from({ length: 4 }, () => new T.Vector3()) },
      sites: { value: Array.from({ length: 4 }, () => new T.Vector3()) },
    },
    vertexShader: `attribute vec2 detail;
 varying vec3 vP,vN;
 varying vec2 vD;
 void main(){vP=position;vN=normalMatrix*normal;vD=detail;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: mineral,
  });
export function glow(c, x, y, r, color, edge = color.replace(/[^,]+\)$/, "0)")) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, edge);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
export function spriteMap() {
  const c = canvas(128);
  glow(c, 64, 64, 64, "rgba(255,255,255,.65)");
  return texture(c);
}
