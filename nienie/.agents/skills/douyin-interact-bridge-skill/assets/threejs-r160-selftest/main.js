// Three.js r160 API 自检：按顺序跑 cases.js 里的用例，结果画在画面上，同时打日志。
// 日志：每条一行 [three-selftest] {"id","api","status","ms","detail"}，跑完一行 [three-selftest:done] {汇总}。
import * as THREE from 'three';
import { cases } from './cases.js';

const TEST_TIMEOUT = 5000;
const revision = THREE.REVISION;
const ready = dy.deferFeedReady();

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
const canvas = renderer.domElement;
if (!canvas.parentNode && document.body) document.body.appendChild(canvas);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);

// 结果画在一张 CanvasTexture 上，用正交相机盖满屏幕
const hudCanvas = document.createElement('canvas');
const hud = hudCanvas.getContext('2d');
const hudTexture = new THREE.CanvasTexture(hudCanvas);
hudTexture.generateMipmaps = false;
hudTexture.minFilter = THREE.LinearFilter;
const hudScene = new THREE.Scene();
const hudCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
hudCamera.position.z = 1;
hudScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: hudTexture, depthTest: false, depthWrite: false })));

const results = [];
// 结果挂在全局上，真机调试工具（Web Inspector）可以直接读
const state = { revision, total: cases.length, results, done: false, summary: null };
window.__threeSelftest = state;
try { if (typeof GameGlobal !== 'undefined') GameGlobal.__threeSelftest = state; } catch (e) {}

const COLORS = { pass: '#3ddc84', fail: '#ff5c5c', timeout: '#ff9f43', text: '#c9d1d9', dim: '#8a93a3' };

function drawHud(title) {
  const w = Math.max(1, Math.round(window.innerWidth * renderer.getPixelRatio()));
  const h = Math.max(1, Math.round(window.innerHeight * renderer.getPixelRatio()));
  if (hudCanvas.width !== w || hudCanvas.height !== h) { hudCanvas.width = w; hudCanvas.height = h; }
  const scale = w / 720, pad = 24 * scale;
  hud.fillStyle = '#0e1116';
  hud.fillRect(0, 0, w, h);
  hud.textBaseline = 'top';
  // 上下留出宿主标题栏和调试浮层的位置；结果按屏幕高度和用例数排成两列
  let y = Math.max(110 * scale, h * 0.2);
  hud.fillStyle = '#ffffff';
  hud.font = `bold ${Math.round(34 * scale)}px sans-serif`;
  hud.fillText(title, pad, y);
  y += 50 * scale;
  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.length - passed;
  hud.font = `${Math.round(26 * scale)}px sans-serif`;
  hud.fillStyle = state.done ? (failed ? COLORS.fail : COLORS.pass) : COLORS.text;
  hud.fillText(state.done ? (failed ? `${failed} 条没通过，通过 ${passed}/${cases.length}` : `全部通过 ${passed}/${cases.length}`) : `已跑 ${results.length}/${cases.length}，通过 ${passed}`, pad, y);
  y += 40 * scale;
  hud.font = `${Math.round(18 * scale)}px sans-serif`;
  hud.fillStyle = COLORS.dim;
  hud.fillText(`Three.js r${revision} · ${navigator.platform || ''} · ✓ 通过  ✗ 没通过`, pad, y);
  y += 34 * scale;
  const failures = results.filter((r) => r.status !== 'pass');
  const reserved = failures.length ? Math.min(failures.length, 5) * 26 * scale + 40 * scale : 0;
  const columns = 2, columnWidth = (w - pad * 2) / columns;
  const rows = Math.max(1, Math.ceil(cases.length / columns));
  const lineHeight = Math.max(12 * scale, Math.min(34 * scale, (h * 0.9 - y - reserved) / rows));
  hud.font = `${Math.round(lineHeight * 0.66)}px sans-serif`;
  results.forEach((r, i) => {
    hud.fillStyle = COLORS[r.status] || '#ffffff';
    hud.fillText(`${r.status === 'pass' ? '✓' : '✗'} ${r.id}`, pad + Math.floor(i / rows) * columnWidth, y + (i % rows) * lineHeight);
  });
  if (failures.length) {
    let fy = y + rows * lineHeight + 16 * scale;
    hud.font = `${Math.round(18 * scale)}px sans-serif`;
    for (const r of failures.slice(0, 5)) {
      hud.fillStyle = COLORS.fail;
      hud.fillText(`${r.id}：${r.detail}`.slice(0, 60), pad, fy);
      fy += 26 * scale;
    }
  }
  hudTexture.needsUpdate = true;
}

// 首屏就绪（7001）和 Three.js 模板一样：在帧回调里画完第一帧再报。
// 宿主在帧回调返回时才提交画面，在帧回调外面画完马上报，7001 会比首帧上屏还早
let readySent = false;
function frame() {
  renderer.setRenderTarget(null);
  renderer.render(hudScene, hudCamera);
  if (!readySent) {
    readySent = true;
    ready();
  }
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('超时 ' + ms + ' ms'), { timeout: true })), ms); })])
    .finally(() => clearTimeout(timer));
}

const context = {
  renderer, canvas,
  asset: (name) => 'assets/' + name,
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

// 跑用例期间把 Three.js 打的 console.error 记进当前用例的结果（画面和日志都看得到），不当成整个互动内容的启动报错
const consoleError = console.error;
let captured = null;

async function run() {
  console.error = (...args) => {
    if (!captured) return consoleError.apply(console, args);
    captured.push(args.map((a) => (a && a.message) || String(a)).join(' ').slice(0, 160));
  };
  for (const test of cases) {
    const at = performance.now();
    let status = 'pass', detail = '';
    captured = [];
    try {
      const out = await withTimeout(Promise.resolve().then(() => test.run(context)), test.timeout || TEST_TIMEOUT);
      if (typeof out === 'string') detail = out;
    } catch (error) {
      status = error && error.timeout ? 'timeout' : 'fail';
      detail = String(error && (error.message || error));
    }
    if (captured.length) detail = (detail ? detail + '｜' : '') + 'console.error：' + captured.join('；');
    const result = { id: test.id, api: test.api, status, ms: Math.round(performance.now() - at), detail: detail.slice(0, 300) };
    results.push(result);
    console.log('[three-selftest] ' + JSON.stringify(result));
    drawHud(`Three.js r${revision} API 自检中…`);
  }
  captured = null;
  console.error = consoleError;
  const summary = { revision, total: results.length, pass: results.filter((r) => r.status === 'pass').length };
  summary.fail = summary.total - summary.pass;
  state.summary = summary;
  state.done = true;
  console.log('[three-selftest:done] ' + JSON.stringify(summary));
  drawHud(`Three.js r${revision} API 自检完成`);
}

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  drawHud(`Three.js r${revision} API 自检${state.done ? '完成' : '中…'}`);
});

// 首帧在帧回调里画出来后报就绪（见 frame），用例在后面接着跑；渲染都在帧回调里同步做
drawHud(`Three.js r${revision} API 自检中…`);
renderer.setAnimationLoop(frame);
run().catch((error) => {
  console.error('[three-selftest:done] ' + JSON.stringify({ revision, error: String(error && error.message || error) }));
});
