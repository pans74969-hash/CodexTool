const VIEW_SCALE = 1.077;
// Coordinates in every intermediate texture run from the top left. Only
// the final pass flips Y for presentation. No per-frame CPU pixel transfers.
function createRenderer(target) {
  const gl = target.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;
  function compile(type, code) {
    const s = gl.createShader(type);
    gl.shaderSource(s, code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  function pipeline(v, f) {
    const p = gl.createProgram();
    for (const s of [
      compile(gl.VERTEX_SHADER, v),
      compile(gl.FRAGMENT_SHADER, f),
    ]) {
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(p));
    const names = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name;
      names[name] = gl.getUniformLocation(p, name);
    }
    return { p, ...names };
  }
  const deposit = pipeline(depositVS, depositFS),
    fillingPass = pipeline(quadVS, fillingFS),
    mesh = pipeline(meshVS, meshFS);
  const smooth = pipeline(quadVS, reliefFS),
    sheet = pipeline(quadVS, surfaceFS);
  function texture(source, size) {
    const tex = gl.createTexture(),
      t = gl.TEXTURE_2D;
    gl.bindTexture(t, tex);
    for (const v of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(t, v, gl.LINEAR);
    for (const v of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(t, v, gl.CLAMP_TO_EDGE);
    if (source) gl.texImage2D(t, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else
      gl.texImage2D(
        t,
        0,
        gl.RGBA8,
        size,
        size,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
    return tex;
  }
  function buffer(size, depth = false, floating = false) {
    const fb = gl.createFramebuffer(),
      tex = texture(null, size);
    if (floating)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA16F,
        size,
        size,
        0,
        gl.RGBA,
        gl.HALF_FLOAT,
        null,
      );
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0,
    );
    if (depth) {
      const rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size);
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.RENDERBUFFER,
        rb,
      );
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error("Missing render target");
    return { fb, tex, size };
  }
  const table = texture(back.canvas),
    filmTex = texture(film.canvas),
    crackTex = texture(cracks.canvas);
  const powder = buffer(
      400,
      false,
      !!gl.getExtension("EXT_color_buffer_float"),
    ),
    juiceField = buffer(
      400,
      false,
      !!gl.getExtension("EXT_color_buffer_float"),
    ),
    surface = buffer(800),
    rigid = buffer(800, true),
    blur = buffer(180);
  const atlas = layer(2048);
  atlas.drawImage(body.canvas, 0, 0);
  atlas.drawImage(body.canvas, 800, 0);
  const legs = legSprites.map((v, i) => {
    const u = 2 + 400 * (i % 5),
      v0 = 804 + 400 * ((i / 5) | 0);
    atlas.drawImage(v.texture, u, v0);
    return [u + 190, v0 + 190];
  });
  // Two scales of coverage give each joint a rounded normal profile.
  const curvature = layer(1024);
  curvature.filter = "blur(7px)";
  curvature.drawImage(atlas.canvas, 0, 0, 1024, 1024);
  curvature.globalAlpha = 0.24;
  curvature.filter = "blur(2px)";
  curvature.drawImage(atlas.canvas, 0, 0, 1024, 1024);
  const bone = texture(curvature.canvas);
  const skin = texture(atlas.canvas);
  atlas.canvas.width = 1;
  const noise = layer(512);
  const n = noise.createImageData(512, 512);
  for (let y = 0, i = 0; y < 512; y++)
    for (let x = 0; x < 512; x++, i += 4) {
      const a = Math.sin(
        0.124 * y + 0.021 * x + 0.9 * Math.sin(x * 0.045) + Math.sin(0.063 * y),
      );
      const b = Math.sin(0.139 * x + 0.012 * y + 0.53 * Math.cos(y * 0.021));
      n.data[i] = artRange(45, 211) + a * 39;
      n.data[i + 1] = artRange(45, 211) + b * 38;
      n.data[i + 2] = 128 + 88 * a + 30 * b;
      n.data[i + 3] = 130 + 90 * b - 22 * a;
    }
  noise.putImageData(n, 0, 0);
  const grains = texture(noise.canvas);
  let savedCracks = -1;
  function use(pass, dest, inputs) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dest?.fb || null);
    const size = dest?.size || 800;
    gl.viewport(0, 0, size, size);
    gl.useProgram(pass.p);
    let i = 0;
    for (const [name, texture] of Object.entries(inputs)) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(pass[name], i++);
    }
  }
  function stream(capacity, layout) {
    const buffer = gl.createBuffer(),
      vao = gl.createVertexArray();
    const stride = layout.reduce((a, b) => a + b);
    const data = new Float32Array(stride * capacity);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    let offset = 0;
    layout.forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 4 * stride, offset * 4);
      offset += size;
    });
    gl.bindVertexArray(null);
    return {
      data,
      submit(len, mode = gl.TRIANGLES) {
        if (len > data.length) throw Error("Geometry capacity exceeded");
        if (!len) return;
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, len);
        gl.drawArrays(mode, 0, len / stride);
        gl.bindVertexArray(null);
      },
    };
  }
  const points = stream(4096, [2, 4, 1]),
    triangles = stream(49152, [3, 2, 2]);
  let vi;
  function drawFilling() {
    use(deposit, powder, {});
    gl.disable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const out = points.data;
    let j = 0;
    depositDough((x, y, mass, height, tint, dent, radius = 19) => {
      out[j++] = x;
      out[j++] = y;
      out[j++] = mass;
      out[j++] = height;
      out[j++] = tint;
      out[j++] = dent;
      out[j++] = radius;
    });
    points.submit(j, gl.POINTS);
    use(deposit, juiceField, {});
    gl.clear(gl.COLOR_BUFFER_BIT);
    j = 0;
    depositRoe((x, y, r, mass, blend, oil) => {
      out[j++] = x;
      out[j++] = y;
      out[j++] = mass / 0.054;
      out[j++] = blend;
      out[j++] = oil;
      out[j++] = 0;
      out[j++] = r;
    });
    points.submit(j, gl.POINTS);
    gl.disable(gl.BLEND);
    use(fillingPass, surface, { mass: powder.tex });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function vertex(x, y, z, u, v, kind, shade) {
    const a = triangles.data;
    a[vi++] = x;
    a[vi++] = y;
    a[vi++] = z;
    a[vi++] = u;
    a[vi++] = v;
    a[vi++] = kind;
    a[vi++] = shade;
  }
  const signs = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
  function sprite(x, y, z, w, h, angle, u, v, tw, th, kind, shade) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (let k = 0; k < 12; k += 2) {
      const a = signs[k],
        b = signs[k + 1];
      vertex(
        x + a * w * c - b * h * s,
        y + a * w * s + b * h * c,
        z,
        u + a * tw,
        v + b * th,
        kind,
        shade,
      );
    }
  }

  // Extrude every clipped cell. Project the tilted lid and its thickness
  // separately so a rolling piece exposes the cut, even when nearly edge-on.
  function tile3D(a) {
    const c = Math.cos(a.angle),
      s = Math.sin(a.angle),
      cos = Math.cos(a.tilt),
      sin = Math.sin(a.tilt);
    const x = a.x,
      y = a.y - (a.z || 0) * 0.73;
    const z = a.dead ? 26 - a.sink * 21 + (a.z || 0) : 23;
    const wall = a.dead ? 2.06 : 0.16;
    const dx = -wall * sin * s,
      dy = wall * (sin * c + 0.43);
    const shade = a.dead ? 0.84 + 0.15 * cos - 0.25 * sin * c : 1;
    const points = a.vertices;
    let u = 0,
      v = 0;
    for (const p of points) {
      u += p[0];
      v += p[1];
    }
    u /= points.length;
    v /= points.length;
    // Use the actual clipped centroid for the triangle fan on the outer rim.
    function projectPoint(px, py) {
      const du = (px - a.ox) * a.scale,
        dv = (py - a.oy) * a.scale;
      return [
        x + c * du - s * cos * dv,
        y + s * du + c * cos * dv,
        z + sin * dv * 0.41,
        800 + px * 2,
        py * 2,
      ];
    }
    const hub = projectPoint(u, v),
      mat = a.dead ? (a.flip ? 3 : 2) : 1;
    let p = projectPoint(...points[points.length - 1]);
    for (const point of points) {
      const q = projectPoint(...point);
      vertex(...hub, mat, shade);
      vertex(...p, mat, shade);
      vertex(...q, mat, shade);
      if (a.dead) {
        const k =
          0.66 +
          0.26 * Math.sin(a.angle + Math.atan2(q[1] - p[1], q[0] - p[0]));
        vertex(p[0], p[1], p[2], 0, 1, 4, k);
        vertex(q[0], q[1], q[2], 1, 1, 4, k);
        vertex(p[0] + dx, p[1] + dy, p[2] - wall, 0, 0, 4, k);
        vertex(q[0], q[1], q[2], 1, 1, 4, k);
        vertex(q[0] + dx, q[1] + dy, q[2] - wall, 1, 0, 4, k);
        vertex(p[0] + dx, p[1] + dy, p[2] - wall, 0, 0, 4, k);
      }
      p = q;
    }
  }
  function solids() {
    for (let i = 0; i < limbs.length; i++) {
      const a = limbs[i],
        c = Math.cos(a.angle),
        s = Math.sin(a.angle);
      const [u, v] = legs[a.index];
      const shard = a.kind === "legShard",
        z = a.z || 0;
      for (const p of a.mesh) {
        const dx = (p[0] - a.pivotX) * (a.crush ?? 1),
          dy = (p[1] - a.pivotY) * (a.crush ?? 1);
        const X = a.x + c * dx - s * dy,
          Y = a.y + s * dx + c * dy - z * 0.73;
        const depth = shard
          ? 17 + a.spin * 3 + z - 12 * ((a.sink ?? 0.32) - 0.32)
          : 10 + a.index * 0.04;
        vertex(X, Y, depth, p[2] + u, p[3] + v, 9, a.angle);
      }
    }
    if (brokenAt === null)
      sprite(200, 200, 21, 200, 200, 0, 400, 400, 400, 400, 0, 1);
    if (brokenAt !== null || legVertices.length) {
      if (brokenAt !== null) for (const a of cells) tile3D(a);
      for (const p of chips) {
        const z = p.z || 0;
        sprite(
          p.x,
          p.y - z,
          13 + p.tint * 11 + z,
          p.r * 0.85,
          p.r * 0.52,
          p.angle + p.spin * 3.14,
          0.5,
          0.5,
          0.5,
          0.5,
          5,
          0.91,
        );
      }
    }
    for (const p of solidVertices)
      if (p.eye) {
        const x = brokenAt === null ? (p.ox < cx ? 175 : 222) : p.x,
          y = brokenAt === null ? 111 : p.y;
        sprite(x, y, 31, 5, 5, 0, 0, 0, 1, 1, 6, 0.79);
      }
  }
  function paint(now) {
    const touches = targets();
    const [a, b] = touches;
    const touch = [a?.x ?? -500, a?.y ?? -500, b?.x ?? -500, b?.y ?? -500];
    const screen = touch.map((v, i) => {
      const k = i % 2 ? 196 : 200;
      return (v - k) / VIEW_SCALE + k;
    });
    if (crackVersion !== savedCracks) {
      savedCracks = crackVersion;
      gl.bindTexture(gl.TEXTURE_2D, crackTex);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        cracks.canvas,
      );
    }
    drawFilling();
    vi = 0;
    gl.enable(gl.DEPTH_TEST);
    use(mesh, rigid, { atlas: skin, bone, cracks: crackTex });
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4fv(mesh.touch, touch);
    gl.uniform1f(
      mesh.press,
      a && brokenAt === null && hands.values().next().value?.lid
        ? clamp((now - hands.values().next().value.time) / 570)
        : 0,
    );
    solids();
    triangles.submit(vi);
    gl.disable(gl.DEPTH_TEST);
    const layers = { solid: rigid.tex, field: surface.tex };
    use(smooth, blur, layers);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    use(sheet, null, {
      ...layers,
      roeTex: juiceField.tex,
      relief: blur.tex,
      bottom: table,
      cover: filmTex,
      noiseTex: grains,
    });
    gl.uniform4fv(sheet.touch, screen);
    const [left, right] = grips.length ? grips : releasedFilm;
    gl.uniform4f(
      sheet.shear,
      left?.shearX || 0,
      left?.shearY || 0,
      right?.shearX || 0,
      right?.shearY || 0,
    );
    gl.uniform4f(
      sheet.rubAt,
      200 + ((left?.x ?? 200) - 200) / VIEW_SCALE,
      196 + ((left?.y ?? 196) - 196) / VIEW_SCALE,
      200 + ((right?.x ?? 200) - 200) / VIEW_SCALE,
      196 + ((right?.y ?? 196) - 196) / VIEW_SCALE,
    );
    gl.uniform1f(sheet.viewScale, VIEW_SCALE);
    const t = now - brokenAt;
    gl.uniform1f(
      sheet.shake,
      brokenAt === null ? 0 : Math.sin(t * 0.082) * clamp(1 - t / 125) * 1.2,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    dirty = false;
  }
  return { paint, gl, surface, rigid };
}
