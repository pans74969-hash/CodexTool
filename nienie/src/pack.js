// Background, sealed rim and film highlights are cached separately so the
// material can slide under the plastic without dragging the print or the seams.
const film = layer(800);
const outline = new Path2D(
  "M20 14 Q51 14 90 21 Q116 27 164 21 Q205 15 248 21 Q283 26 334 25 L377 22 Q389 22 384 42 Q360 97 372 145 Q378 163 372 192 Q366 226 371 255 Q375 277 366 307 Q361 336 373 375 Q379 389 357 383 Q301 371 258 378 Q234 386 191 378 Q154 369 96 377 Q39 379 23 373 Q10 371 17 356 Q31 318 28 289 Q23 248 29 218 Q33 189 25 167 Q20 139 31 111 Q41 86 27 54 Q10 15 20 14Z",
);
function tabletop() {
  const g = layer(900, 1050);
  const im = g.createImageData(900, 1050),
    d = im.data;
  const grain = Array.from({ length: 2000 }, () => artRange(-1, 1));
  for (let y = 0, k = 0; y < 1050; y++)
    for (let x = 0; x < 900; x++, k += 4) {
      const t =
        y +
        350 +
        18 * Math.sin(x * 0.007 + y * 0.006) +
        7 * Math.sin(y * 0.034 + x * 0.005) +
        1.8 * Math.cos(y * 0.23 + x * 0.008);
      const n =
        artRange(-4, 4) +
        grain[t | 0] * 4.8 +
        grain[(t * 0.28) | 0] * 4 +
        Math.sin(t * 0.079) * 3.6 +
        Math.sin(t * 0.63) * 1.4;
      d[k] = 230 + n;
      d[k + 1] = 199 + n;
      d[k + 2] = 166 + n;
      d[k + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  document.body.style.backgroundImage = "url(" + g.canvas.toDataURL("image/jpeg", 0.91) + ")";
  document.body.style.backgroundSize = "660px 770px";
}
function crease(g, x, y, u, v, w, opacity) {
  const len = Math.hypot(u - x, v - y);
  g.save();
  g.translate(x, y);
  g.rotate(Math.atan2(v - y, u - x));
  g.globalAlpha = opacity;
  const path = new Path2D();
  path.moveTo(0, -w);
  path.quadraticCurveTo(len * 0.56, -w * 0.23, len, 0);
  path.quadraticCurveTo(len * 0.4, w * 0.5, 0, w);
  path.closePath();
  g.fillStyle = stops(
    g.createLinearGradient(0, -w, 0, w),
    "#fff0",
    "#71432120",
    "#fffdf188",
    "#ffffffcd",
    "#74412a29",
    "#fff0",
  );
  g.fill(path);
  g.restore();
}
function preparePouch() {
  tabletop();
  const g = back,
    h = film;
  g.scale(2, 2);
  h.scale(2, 2);
  g.shadowColor = "#67381988";
  g.shadowOffsetX = 10;
  g.shadowOffsetY = 23;
  g.shadowBlur = 24;
  g.fillStyle = "#f6efde86";
  g.fill(outline);
  g.shadowColor = "transparent";
  g.clip(outline);
  g.fillStyle = stops(
    g.createLinearGradient(20, 0, 365, 400),
    "#b99a8177",
    "#faf2e731",
    "#a2866d22",
    "#fffef748",
    "#b2907288",
  );
  g.fillRect(0, 0, 400, 400);
  stroke(g, outline, "#5d39235a", 25);
  stroke(g, outline, "#fffcf6cb", 22);
  stroke(g, outline, "#76615446", 16);
  stroke(g, outline, "#fff9f088", 14);
  g.setLineDash([2.1, 2.5]);
  stroke(g, outline, "#9874555a", 13);
  g.setLineDash([]);
  stroke(g, outline, "#fffffff0", 10);
  stroke(g, outline, "#b39c8988", 5);
  stroke(g, outline, "#fffdf7", 3);
  h.save();
  h.clip(outline);
  h.fillStyle = stops(
    h.createLinearGradient(0, 30, 400, 361),
    "#ffffff1e",
    "#ffffff15",
    "#fff1",
    "#ffc19b0a",
    "#fff2",
    "#fffded12",
  );
  h.fillRect(0, 0, 400, 400);
  for (let i = 0; i < 4; i++) {
    h.save();
    h.translate(200, 200);
    h.rotate((i * Math.PI) / 2);
    h.translate(-200, -200);
    for (let j = 0; j < 5; j++) {
      const x = artRange(17, 52),
        y = artRange(16, 36);
      crease(h, x, y, artRange(57, 139), artRange(55, 141), artRange(4, 14), artRange(0.29, 0.88));
    }
    for (let j = 0; j < 19; j++) {
      const x = artRange(16, 372);
      crease(
        h,
        x,
        artRange(20, 36),
        x + artRange(-38, 38),
        artRange(44, 92),
        artRange(3, 8),
        artRange(0.16, 0.63),
      );
    }
    h.restore();
  }
  h.fillStyle = stops(
    h.createLinearGradient(0, 17, 0, 46),
    "#fffefb22",
    "#fdfffabb",
    "#fff2",
    "#65442b16",
    "#fff0",
  );
  h.fillRect(15, 15, 370, 36);
  h.fillStyle = stops(
    h.createLinearGradient(0, 350, 0, 383),
    "#fff0",
    "#ffffff66",
    "#fff4",
    "#fff9",
  );
  h.fillRect(11, 350, 379, 35);
  for (let [x, y, u, v, w] of [
    [77, 372, 151, 305, 16],
    [30, 268, 105, 241, 9],
    [225, 378, 285, 295, 15],
    [162, 24, 134, 99, 12],
    [356, 318, 290, 266, 19],
    [28, 69, 85, 126, 11],
    [302, 35, 243, 133, 10],
  ]) {
    crease(h, x, y, u, v, w, 0.62);
  }
  // Soft reflection across the vacuum film, independent of the filling.
  h.fillStyle = stops(
    h.createLinearGradient(35, 44, 350, 335),
    "#fff0",
    "#fff2",
    "#ffefd014",
    "#fff0",
    "#edd7bd22",
  );
  h.fillRect(0, 0, 400, 400);
  // Ink lives on the clear cover. The shader bends it with the film.
  h.save();
  h.textAlign = "center";
  h.fillStyle = "#fff6dbe8";
  h.shadowColor = "#7a3118a8";
  h.shadowOffsetY = 1;
  h.shadowBlur = 2;
  h.font = '900 26px "Songti SC",SimSun,serif';
  for (const [k, label] of [..."大闸蟹"].entries()) h.fillText(label, 164 + 31 * k, 235);
  h.font = "bold 7px Georgia,serif";
  h.fillText("C  R  A  B    R  O  E", 196, 247);
  h.translate(251, 222);
  h.rotate(-0.067);
  h.strokeStyle = "#fff6dbdc";
  h.lineWidth = 1;
  h.strokeRect(-8, -12, 16, 26);
  h.font = "bold 10px SimSun,serif";
  h.fillText("爆", 0, -1);
  h.fillText("浆", 0, 10);
  h.restore();
  h.strokeStyle = "#254532c4";
  h.lineWidth = 2;
  h.beginPath();
  h.moveTo(192, 21);
  h.lineTo(201, 25);
  h.lineTo(210, 21);
  h.stroke();
  h.restore();
  stroke(h, outline, "#fffcf1e0", 1.3);
}
function paintPouch(now) {
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, 400, 400);
  ctx.drawImage(back.canvas, 0, 0, 400, 400);
  ctx.save();
  ctx.clip(outline);
  renderCrab(now);
  ctx.drawImage(film.canvas, 0, 0, 400, 400);
  const touches = targets();
  for (const g of grips.length ? grips : releasedFilm) {
    const dx = g.shearX,
      dy = g.shearY;
    if (Math.hypot(dx, dy) < 0.03) continue;
    for (const k of [-1, 1])
      crease(
        ctx,
        g.x - 59 * dx - k * dy * 31,
        g.y - 59 * dy + k * dx * 31,
        g.x - k * dy * 14,
        g.y + k * dx * 14,
        5,
        0.44 * Math.hypot(dx, dy),
      );
  }
  for (const p of touches) {
    const x = p.x,
      y = p.y;
    for (const t of [0.4, 1.9, 3.45, 4.95]) {
      const dx = Math.cos(t),
        dy = Math.sin(t);
      crease(ctx, x + dx * 65, y + dy * 65, x + dx * 14, y + dy * 14, 6, 0.2);
    }
    const m = ctx.createRadialGradient(x + 3, y + 4, 0, x, y, 29);
    m.addColorStop(0, "#7c281628");
    m.addColorStop(0.6, "#53261329");
    m.addColorStop(0.71, "#fffeed50");
    m.addColorStop(1, "#fff0");
    ellipse(ctx, x, y, 29, 29, m);
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, tau);
    ctx.lineWidth = 1.45;
    ctx.strokeStyle = "#ffffefdf";
    ctx.stroke();
  }
  ctx.restore();
}
