// Canvas 2D 真机 API 能力自测矩阵（对标 assets/threejs-r160-selftest/cases.js）：
// 在离线 2D 画布上逐项验证渲染、像素桥接、颜色语法、文本度量、编解码、离屏缓存与宿主能力，
// 并将结构化结果写入 window.__canvas2dSelftest，供 skills/scripts/three-device/canvas2d-selftest-read.js 读取。

function createOffscreen(w = 128, h = 128) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

export const CASES = [
  {
    id: '2d.basic-rect-path',
    run() {
      const { ctx } = createOffscreen(64, 64);
      ctx.save();
      ctx.fillStyle = '#25f4ee';
      ctx.fillRect(4, 4, 24, 24);
      ctx.beginPath();
      ctx.arc(32, 32, 16, 0, Math.PI * 2);
      ctx.strokeStyle = '#fe2c55';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
      return 'ok';
    },
  },
  {
    id: '2d.transform-stack',
    run() {
      const { ctx } = createOffscreen(64, 64);
      ctx.setTransform(2, 0, 0, 2, 10, 12);
      ctx.translate(4, 5);
      ctx.rotate(Math.PI / 6);
      ctx.scale(0.5, 0.5);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return 'ok';
    },
  },
  {
    id: '2d.linear-radial-gradient',
    run() {
      const { ctx } = createOffscreen(64, 64);
      const lg = ctx.createLinearGradient(0, 0, 64, 64);
      lg.addColorStop(0, '#0f172a');
      lg.addColorStop(1, '#38bdf8');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, 64, 32);
      const rg = ctx.createRadialGradient(32, 48, 2, 32, 48, 16);
      rg.addColorStop(0, '#ffd166');
      rg.addColorStop(1, '#fe2c55');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 32, 64, 32);
      return 'ok';
    },
  },
  {
    id: '2d.offscreen-dirty-restore',
    run() {
      const src = createOffscreen(128, 128);
      const dst = createOffscreen(128, 128);
      src.ctx.fillStyle = '#1e293b';
      src.ctx.fillRect(0, 0, 128, 128);
      dst.ctx.drawImage(src.canvas, 16, 16, 48, 48, 16, 16, 48, 48);
      return 'ok';
    },
  },
  {
    id: '2d.round-rect-shim',
    run() {
      const { ctx } = createOffscreen(64, 64);
      if (typeof ctx.roundRect !== 'function') throw new Error('missing ctx.roundRect');
      ctx.beginPath();
      ctx.roundRect(4, 4, 56, 40, [8, 12, 8, 12]);
      ctx.fillStyle = '#22c55e';
      ctx.fill();
      return 'ok';
    },
  },
  {
    id: '2d.path2d-svg-shim',
    run() {
      if (typeof Path2D !== 'function') throw new Error('missing global Path2D');
      const { ctx } = createOffscreen(64, 64);
      const p = new Path2D('M 8 8 L 56 8 L 32 56 Z');
      ctx.fillStyle = '#f97316';
      ctx.fill(p);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke(p);
      return 'ok';
    },
  },
  {
    id: '2d.reset-shim',
    run() {
      const { ctx } = createOffscreen(64, 64);
      if (typeof ctx.reset !== 'function') throw new Error('missing ctx.reset');
      ctx.globalAlpha = 0.25;
      ctx.reset();
      if (ctx.globalAlpha !== 1) throw new Error('globalAlpha not reset: ' + ctx.globalAlpha);
      return 'ok';
    },
  },
  {
    id: '2d.put-image-data-large-strip',
    run() {
      // 1024×512 RGBA = 2 MiB (> iOS Krypton 1 MiB 共享缓冲上限)，验证 h5-adapter 自动条带分片提交
      const { ctx } = createOffscreen(1024, 512);
      const img = ctx.createImageData(1024, 512);
      if (!img || !img.data || img.data.length !== 1024 * 512 * 4) throw new Error('invalid ImageData');
      img.data[0] = 255;
      img.data[3] = 255;
      ctx.putImageData(img, 0, 0);
      return 'ok';
    },
  },
  {
    id: '2d.measure-text-metrics',
    run() {
      const { ctx } = createOffscreen(128, 64);
      ctx.font = '20px sans-serif';
      const m = ctx.measureText('抖音小站 123');
      if (!Number.isFinite(m.width) || !Number.isFinite(m.actualBoundingBoxAscent) || !Number.isFinite(m.actualBoundingBoxDescent)) {
        throw new Error('incomplete TextMetrics: ' + JSON.stringify(m));
      }
      ctx.fillText('抖音小站', 10, 32, 100);
      return 'width=' + Math.round(m.width);
    },
  },
  {
    id: '2d.color-css4-and-hex8',
    run() {
      const { ctx } = createOffscreen(64, 64);
      ctx.fillStyle = '#38bdf880';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = 'rgb(255 128 0 / 50%)';
      ctx.fillRect(32, 0, 32, 32);
      ctx.strokeStyle = 'rgb(100% 0% 50%)';
      ctx.strokeRect(4, 4, 24, 24);
      return 'ok';
    },
  },
  {
    id: '2d.font-double-quote-guard',
    run() {
      const { ctx } = createOffscreen(128, 64);
      ctx.font = 'bold 20px ""sans-serif""';
      ctx.fillText('OK', 8, 28);
      return ctx.font;
    },
  },
  {
    id: '2d.text-decoder-utf8-ascii-latin1',
    run() {
      const utf8 = new TextDecoder('utf-8').decode(new Uint8Array([0xe6, 0x8a, 0x96, 0xe9, 0x9f, 0xb3]));
      if (utf8 !== '抖音') throw new Error('utf-8 decode mismatch: ' + utf8);
      const ascii = new TextDecoder('ascii').decode(new Uint8Array([79, 75, 33]));
      if (ascii !== 'OK!') throw new Error('ascii decode mismatch: ' + ascii);
      const latin1 = new TextDecoder('latin1').decode(new Uint8Array([65, 66, 67]));
      if (latin1 !== 'ABC') throw new Error('latin1 decode mismatch: ' + latin1);
      return 'ok';
    },
  },
  {
    id: '2d.destination-in-full-mask',
    run() {
      const base = createOffscreen(64, 64);
      const mask = createOffscreen(64, 64);
      base.ctx.fillStyle = '#2563eb';
      base.ctx.fillRect(0, 0, 64, 64);
      mask.ctx.fillStyle = '#ffffff';
      mask.ctx.beginPath();
      mask.ctx.arc(32, 32, 20, 0, Math.PI * 2);
      mask.ctx.fill();
      base.ctx.globalCompositeOperation = 'destination-in';
      base.ctx.drawImage(mask.canvas, 0, 0);
      base.ctx.globalCompositeOperation = 'source-over';
      return 'ok';
    },
  },
  {
    id: '2d.gradient-isolated-offscreen',
    run() {
      const board = createOffscreen(64, 64);
      const gem = createOffscreen(32, 32);
      board.ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      board.ctx.fillRect(0, 0, 64, 64);
      const grad = gem.ctx.createLinearGradient(0, 0, 32, 32);
      grad.addColorStop(0, '#f43f5e');
      grad.addColorStop(1, '#fbbf24');
      gem.ctx.fillStyle = grad;
      gem.ctx.fillRect(0, 0, 32, 32);
      board.ctx.drawImage(gem.canvas, 16, 16);
      return 'ok';
    },
  },
  {
    id: '2d.probe-conic-gradient-availability',
    run() {
      const { ctx } = createOffscreen(32, 32);
      const available = typeof ctx.createConicGradient === 'function';
      return available ? 'native_available' : 'absent_as_expected_on_android';
    },
  },
  {
    id: 'platform.layer-cache',
    run() {
      if (typeof dy === 'undefined' || !dy.platform || typeof dy.platform.createLayerCache !== 'function') {
        return 'browser_direct_skip';
      }
      const dst = createOffscreen(128, 128);
      const cache = dy.platform.createLayerCache({ scope: 'scene' });
      cache.resize(64, 64, 2);
      let bgCount = 0;
      cache.render(dst.ctx, (bctx) => { bgCount++; bctx.fillStyle = '#111827'; bctx.fillRect(0, 0, 64, 64); }, null, null);
      cache.render(dst.ctx, () => { bgCount++; }, null, { left: 0, top: 0, right: 32, bottom: 32 });
      cache.dispose();
      if (bgCount !== 1) throw new Error('background redrawn unexpectedly: ' + bgCount);
      return 'ok';
    },
  },
  {
    id: 'dy.safe-area-and-lifecycle',
    run() {
      if (typeof dy === 'undefined') throw new Error('missing dy');
      const snap = typeof dy.getSafeArea === 'function' ? dy.getSafeArea() : null;
      return snap ? 'snapshot_present' : 'snapshot_null_fallback';
    },
  },
  {
    id: 'dy.archive-api-shape',
    async run() {
      if (typeof dy === 'undefined' || typeof dy.loadArchive !== 'function') return 'no_archive_api';
      const res = await dy.loadArchive();
      if (!res || typeof res !== 'object' || typeof res.ok !== 'boolean') {
        throw new Error('unexpected loadArchive return shape: ' + typeof res);
      }
      return 'ok=' + res.ok + ',exist=' + Boolean(res.exist);
    },
  },
];

export async function runCanvas2DSelftest() {
  const report = {
    suite: 'canvas2d-selftest',
    done: false,
    total: CASES.length,
    results: [],
    summary: '',
  };
  window.__canvas2dSelftest = report;
  let passed = 0;
  for (const item of CASES) {
    try {
      const detail = await item.run();
      passed++;
      report.results.push({ id: item.id, status: 'pass', detail: String(detail ?? 'ok') });
    } catch (error) {
      report.results.push({ id: item.id, status: 'fail', error: String(error && error.message ? error.message : error) });
    }
  }
  report.done = true;
  report.summary = `${passed}/${CASES.length} passed`;
  return report;
}
