import { hitsMarker, markerBounds, paintMarker, paintStage, stageLayout } from '../stage.js';

export async function createDetail(state) {
  const response = await fetch('detail/assets/level.json');
  if (!response.ok) throw new Error(`Detail level could not load (${response.status})`);
  const level = await response.json();
  const start = level?.marker?.start;
  if (!Array.isArray(start) || start.length !== 2 ||
      start.some(value => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error('Detail level requires a normalized marker start position');
  }
  if (!state.position) state.position = { x: start[0], y: start[1] };

  let layout;
  let range;
  let center;
  let drag;
  let pending;

  function cancel() {
    drag = undefined;
    pending = undefined;
  }

  return {
    layout(width, height, snapshot) {
      cancel();
      layout = stageLayout(width, height, snapshot, true);
      const { radius, box } = layout;
      range = box && { left: box.left + radius + 4, top: box.top + radius + 35,
        right: box.right - radius - 4, bottom: box.bottom - radius - 4 };
      center = range && {
        x: range.left + state.position.x * (range.right - range.left),
        y: range.top + state.position.y * (range.bottom - range.top),
      };
    },
    pointer(type, point, id) {
      if (type === 'pointerdown') {
        cancel();
        if (point && center && hitsMarker(point, center, layout.radius)) {
          drag = { id, dx: center.x - point.x, dy: center.y - point.y };
        }
        return false;
      }
      if (!drag || drag.id !== id) return false;
      if (type === 'pointercancel') {
        cancel();
        return false;
      }
      if (point) {
        pending = {
          x: Math.max(range.left, Math.min(range.right, point.x + drag.dx)),
          y: Math.max(range.top, Math.min(range.bottom, point.y + drag.dy)),
        };
      }
      if (type === 'pointerup') drag = undefined;
      return Boolean(pending);
    },
    cancel,
    playable() { return Boolean(center); },
    advance() {
      if (!pending) return null;
      const next = pending;
      pending = undefined;
      if (next.x === center.x && next.y === center.y) return null;
      const before = markerBounds(center, layout.radius);
      const after = markerBounds(next, layout.radius);
      center = next;
      state.position.x = (center.x - range.left) / (range.right - range.left);
      state.position.y = (center.y - range.top) / (range.bottom - range.top);
      return {
        left: Math.min(before.left, after.left), top: Math.min(before.top, after.top),
        right: Math.max(before.right, after.right), bottom: Math.max(before.bottom, after.bottom),
      };
    },
    drawBackground(ctx) { paintStage(ctx, layout, 'Drag the marker'); },
    drawMoving(ctx) { if (center) paintMarker(ctx, center, layout.radius, state.selected); },
  };
}
