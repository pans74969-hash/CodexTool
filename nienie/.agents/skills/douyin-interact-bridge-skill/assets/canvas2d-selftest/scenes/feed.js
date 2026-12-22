import { hitsMarker, markerBounds, paintMarker, paintStage, stageLayout } from '../stage.js';

export function createFeed(state) {
  let layout;
  let center;
  let press;
  let dirty = false;

  return {
    layout(width, height, snapshot) {
      layout = stageLayout(width, height, snapshot, false);
      const box = layout.box;
      center = box && { x: (box.left + box.right) / 2, y: (box.top + box.bottom + 32) / 2 };
      press = undefined;
    },
    pointer(type, point, id) {
      if (type === 'pointerdown') {
        press = point && center && hitsMarker(point, center, layout.radius) ? { ...point, id } : undefined;
        return false;
      }
      if (!press || press.id !== id) return false;
      if (!point || Math.hypot(point.x - press.x, point.y - press.y) > 10 || type === 'pointercancel') {
        press = undefined;
        return false;
      }
      if (type !== 'pointerup') return false;
      press = undefined;
      if (!hitsMarker(point, center, layout.radius)) return false;
      state.selected = !state.selected;
      dirty = true;
      return true;
    },
    cancel() { press = undefined; },
    playable() { return Boolean(center); },
    advance() {
      const bounds = dirty && center ? markerBounds(center, layout.radius) : null;
      dirty = false;
      return bounds;
    },
    drawBackground(ctx) { paintStage(ctx, layout, 'Tap the marker'); },
    drawMoving(ctx) { if (center) paintMarker(ctx, center, layout.radius, state.selected); },
  };
}
