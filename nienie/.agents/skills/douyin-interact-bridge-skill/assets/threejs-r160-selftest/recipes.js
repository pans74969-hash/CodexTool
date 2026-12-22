// 抖音小游戏容器里，白名单要求改写的地方怎么写（对应 references/threejs/threejs-recipes.md）。
// 这些写法在 Web 模拟器和 iPhone 真机上都跑通了（自检用例 recipe.*、loader.gltf），游戏里可以直接照抄。
import * as THREE from 'three';

// GLTFLoader 只用 TextureLoader 读贴图。
// 真机没有 createImageBitmap，GLTFLoader 本来就走 TextureLoader；浏览器模拟器有 createImageBitmap，
// GLTFLoader 会改走 ImageBitmapLoader，而容器里的 fetch 给不出原生 Blob，贴图会读失败。注册这个插件后两边一致。
export function useTextureLoader(gltfLoader) {
  return gltfLoader.register((parser) => {
    const loader = new THREE.TextureLoader(parser.options.manager);
    loader.setCrossOrigin(parser.options.crossOrigin);
    loader.setRequestHeader(parser.options.requestHeader);
    parser.textureLoader = loader;
    return { name: 'douyin_texture_loader' };
  });
}

// TextEncoder 的替代：字符串转 UTF-8 字节（真机没有 TextEncoder）
export function utf8Encode(text) {
  const out = [];
  for (const ch of String(text)) {
    let c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(out);
}

// Worker 的替代：把一大段计算拆到多帧里做，每帧最多跑 budgetMs 毫秒，不卡画面（真机没有 Worker）
export function runChunked(total, step, budgetMs = 4) {
  return new Promise((resolve, reject) => {
    let i = 0;
    function tick() {
      const end = performance.now() + budgetMs;
      try {
        while (i < total && performance.now() < end) step(i++);
      } catch (error) {
        reject(error);
        return;
      }
      if (i < total) requestAnimationFrame(tick);
      else resolve(i);
    }
    tick();
  });
}

// CSS2DRenderer 的替代：文字画到 CanvasTexture 上，用 Sprite 跟着物体走（容器里只显示画布，HTML 标签不显示）
export function createLabelSprite(text, { fontSize = 48, color = '#ffffff', background = 'rgba(20,24,32,0.85)', height = 0.3 } = {}) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  g.font = `${fontSize}px sans-serif`;
  const width = Math.ceil(g.measureText(text).width) + fontSize;
  canvas.width = width;
  canvas.height = Math.ceil(fontSize * 1.6);
  g.fillStyle = background;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.font = `${fontSize}px sans-serif`;
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.fillText(text, fontSize / 2, canvas.height / 2);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;           // 文字贴图不要 mipmap：省显存，改文字后重新上传也快
  map.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  sprite.scale.set(height * canvas.width / canvas.height, height, 1);
  return sprite;
}

// PointerLockControls 的替代：按住拖动转视角（容器里没有指针锁定，Feed 里也只能点按）
export function createDragLook(camera, { sensitivity = 0.005, maxPitch = Math.PI / 2 - 0.05 } = {}) {
  const euler = new THREE.Euler(0, 0, 0, 'YXZ').setFromQuaternion(camera.quaternion);
  let last = null;
  const look = {
    start(x, y) { last = { x, y }; },
    move(x, y) {
      if (!last) return;
      euler.y -= (x - last.x) * sensitivity;
      euler.x = Math.max(-maxPitch, Math.min(maxPitch, euler.x - (y - last.y) * sensitivity));
      camera.quaternion.setFromEuler(euler);
      last = { x, y };
    },
    end() { last = null; },
    // 接到画布的指针事件上；返回解绑函数
    attach(element) {
      const down = (e) => look.start(e.clientX, e.clientY);
      const move = (e) => look.move(e.clientX, e.clientY);
      const up = () => look.end();
      element.addEventListener('pointerdown', down);
      element.addEventListener('pointermove', move);
      element.addEventListener('pointerup', up);
      element.addEventListener('pointercancel', up);
      return () => {
        element.removeEventListener('pointerdown', down);
        element.removeEventListener('pointermove', move);
        element.removeEventListener('pointerup', up);
        element.removeEventListener('pointercancel', up);
      };
    },
  };
  return look;
}

// PositionalAudio 的替代：普通 Audio，按听者到声源的距离自己算音量（宿主 Web Audio 没有空间定位）
export function distanceGain(listener, source, { refDistance = 1, rolloff = 1, maxVolume = 1 } = {}) {
  const d = Math.max(refDistance, listener.distanceTo(source));
  return maxVolume * refDistance / (refDistance + rolloff * (d - refDistance));   // 和 PannerNode 的 inverse 模型一样
}

// SVGLoader 的替代（真机没有 DOMParser）：构建期把 SVG 转成路径 JSON，运行时用 ShapePath 还原成 Shape
// JSON：{ paths: [{ color: '#ff0000', subPaths: [[[x, y], [x, y], ...], ...] }] }
export function shapesFromJSON(json) {
  const out = [];
  for (const path of json.paths) {
    const shapePath = new THREE.ShapePath();
    shapePath.color.set(path.color || '#ffffff');
    for (const points of path.subPaths) {
      shapePath.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) shapePath.lineTo(points[i][0], points[i][1]);
    }
    for (const shape of shapePath.toShapes(true)) out.push({ shape, color: shapePath.color });
  }
  return out;
}

// VideoTexture 的替代（容器里视频元素不出帧）：把视频导成雪碧图，按帧切 offset
export function createFrameSequence(texture, columns, rows) {
  texture.repeat.set(1 / columns, 1 / rows);
  const sequence = {
    frames: columns * rows,
    setFrame(index) {
      const i = ((index % sequence.frames) + sequence.frames) % sequence.frames;
      texture.offset.set((i % columns) / columns, 1 - (Math.floor(i / columns) + 1) / rows);
    },
  };
  sequence.setFrame(0);
  return sequence;
}
