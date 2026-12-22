function subtract(rect, avoid) {
  const left = Math.max(rect.left, avoid.left);
  const top = Math.max(rect.top, avoid.top);
  const right = Math.min(rect.right, avoid.right);
  const bottom = Math.min(rect.bottom, avoid.bottom);
  if (left >= right || top >= bottom) return [rect];
  return [
    { ...rect, right: left }, { ...rect, left: right },
    { ...rect, bottom: top }, { ...rect, top: bottom },
  ].filter(box => box.right > box.left && box.bottom > box.top);
}

export function stageLayout(width, height, snapshot, detail) {
  const safe = snapshot?.safeArea ?? {
    left: width * 0.08, top: height * 0.17,
    right: width * (detail ? 0.92 : 0.78), bottom: height * (detail ? 0.87 : 0.72),
  };
  let boxes = [{
    left: Math.max(0, safe.left), top: Math.max(0, safe.top),
    right: Math.min(width, safe.right), bottom: Math.min(height, safe.bottom),
  }];
  for (const avoid of snapshot?.avoidAreas ?? []) {
    boxes = boxes.flatMap(box => subtract(box, avoid));
  }
  const radius = 44;
  const area = box => (box.right - box.left) * (box.bottom - box.top);
  const box = boxes.filter(box => box.right - box.left >= 2 * radius + 12 &&
    box.bottom - box.top >= 2 * radius + 54).sort((a, b) => area(b) - area(a))[0];
  return { width, height, box, radius };
}

export function markerBounds(point, radius) {
  const extent = radius + 3;
  return {
    left: point.x - extent, top: point.y - extent,
    right: point.x + extent, bottom: point.y + extent,
  };
}

export function hitsMarker(point, center, radius) {
  return (point.x - center.x) ** 2 + (point.y - center.y) ** 2 <= radius ** 2;
}

export function paintStage(ctx, layout, label) {
  const { width, height, box } = layout;
  ctx.fillStyle = '#101b24';
  ctx.fillRect(0, 0, width, height);

  // The scenery extends beneath the host chrome and uses viewport coordinates.
  ctx.fillStyle = '#1b3040';
  ctx.beginPath();
  ctx.moveTo(0, height * 0.46);
  ctx.lineTo(width * 0.38, height * 0.29);
  ctx.lineTo(width, height * 0.48);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.fill();

  ctx.fillStyle = '#244653';
  ctx.beginPath();
  ctx.moveTo(0, height * 0.74);
  ctx.lineTo(width * 0.68, height * 0.60);
  ctx.lineTo(width, height * 0.69);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.fill();

  if (!box) return;
  const { left, top, right } = box;
  ctx.fillStyle = '#e6f3f7';
  ctx.font = '16px sans-serif';
  ctx.fillText(label, left + 12, top + 25, right - left - 24);
}

export function paintMarker(ctx, center, radius, selected) {
  ctx.fillStyle = selected ? '#f5ba63' : '#5cd5bf';
  ctx.strokeStyle = '#0f2528';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
