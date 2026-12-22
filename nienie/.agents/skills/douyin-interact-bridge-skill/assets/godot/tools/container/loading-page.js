// Draw on the launcher's screen canvas. Scissored clears don't count as Godot draw calls.
function createGodotLoadingPage() {
  let finished = false;
  let progress = 0;
  let gl;

  function finish() {
    finished = true;
    gl = undefined;
  }

  function paint() {
    if (!gl || gl.isContextLost() || gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)) return false;
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;
    const box = gl.getParameter(gl.SCISSOR_BOX);
    const scissor = gl.isEnabled(gl.SCISSOR_TEST);
    const color = gl.getParameter(gl.COLOR_CLEAR_VALUE);
    const mask = gl.getParameter(gl.COLOR_WRITEMASK);
    function fill(x, y, w, h, r, g, b) {
      gl.scissor(x, y, w, h);
      gl.clearColor(r, g, b, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    try {
      gl.enable(gl.SCISSOR_TEST);
      gl.colorMask(true, true, true, true);
      fill(0, 0, width, height, 0.075, 0.09, 0.12);
      const w = Math.round(Math.min(width * 0.64, height * 0.8));
      const h = Math.max(3, Math.round(Math.min(width, height) * 0.012));
      const x = Math.floor((width - w) / 2);
      const y = Math.floor((height - h) / 2);
      fill(x, y, w, h, 0.25, 0.29, 0.35);
      fill(x, y, Math.round(w * progress), h, 0.36, 0.82, 0.78);
      gl.flush();
      return true;
    } finally {
      gl.clearColor(...color);
      gl.colorMask(...mask);
      gl.scissor(...box);
      if (!scissor) gl.disable(gl.SCISSOR_TEST);
    }
  }

  function wrap(launcher, prepare) {
    const adapter = Object.create(launcher);
    Object.defineProperty(adapter, 'start', { value(args, ...rest) {
      prepare?.(args);
      if (finished) return launcher.start(args, ...rest);
      // A custom launcher may supply its own canvas or lack WebGL2. Keep its normal startup.
      let visible = false;
      try {
        gl = args.canvas?.getContext?.('webgl2');
        visible = paint();
      } catch (error) {
        finish();
        console.warn('[Godot] 无法绘制加载进度页', error);
      }
      if (!visible) return launcher.start(args, ...rest);
      const options = { ...args.options };
      const onProgress = options.onLoadProgress;
      options.disableLoadingPage = true;
      options.onLoadProgress = function (fraction, task, ...extra) {
        if (task === 'finished') finish();
        else if (!finished && Number.isFinite(fraction)) {
          progress = Math.max(progress, Math.min(1, fraction));
          paint();
        }
        return onProgress?.call(this, fraction, task, ...extra);
      };
      return launcher.start({ ...args, options }, ...rest);
    } });
    return adapter;
  }
  return { wrap, finish };
}
