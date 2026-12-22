export function createView(canvas, createCache) {
  const screen = canvas.getContext('2d');
  const cache = createCache();
  const background = cache.getContext('2d');
  if (!screen || !background) throw new Error('需要可绘制的上屏和离屏 2D 画布');

  let width = 1;
  let height = 1;
  let scaleX = 1;
  let scaleY = 1;
  let cachedScene;

  function resize(nextWidth, nextHeight, dpr) {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    const pixelsWide = Math.max(1, Math.round(width * dpr));
    const pixelsHigh = Math.max(1, Math.round(height * dpr));
    for (const target of [canvas, cache]) {
      if (target.width !== pixelsWide) target.width = pixelsWide;
      if (target.height !== pixelsHigh) target.height = pixelsHigh;
    }
    scaleX = pixelsWide / width;
    scaleY = pixelsHigh / height;
    cachedScene = undefined;
  }

  function point(event) {
    if (Number.isFinite(event.canvasX) && Number.isFinite(event.canvasY)) {
      return { x: event.canvasX / scaleX, y: event.canvasY / scaleY };
    }
    if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: (event.clientX - rect.left) * width / rect.width,
      y: (event.clientY - rect.top) * height / rect.height,
    };
  }

  function restore(bounds) {
    const left = Math.max(0, Math.floor(bounds.left * scaleX));
    const top = Math.max(0, Math.floor(bounds.top * scaleY));
    const right = Math.min(canvas.width, Math.ceil(bounds.right * scaleX));
    const bottom = Math.min(canvas.height, Math.ceil(bounds.bottom * scaleY));
    if (right <= left || bottom <= top) return;
    screen.setTransform(1, 0, 0, 1, 0, 0);
    screen.drawImage(cache, left, top, right - left, bottom - top,
      left, top, right - left, bottom - top);
  }

  function draw(scene) {
    const dirty = scene.advance();
    if (scene !== cachedScene) {
      background.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      scene.drawBackground(background);
      cachedScene = scene;
      restore({ left: 0, top: 0, right: width, bottom: height });
    } else if (dirty) {
      restore(dirty);
    } else {
      return;
    }
    screen.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    scene.drawMoving(screen);
  }

  return { resize, point, draw };
}
