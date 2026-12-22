import { runCanvas2DSelftest } from './cases.js';
import { createFeed } from './scenes/feed.js';
import { createView } from './view.js';

const ready = dy.deferFeedReady();
const canvas = document.getElementById('game');
const view = createView(canvas, () => document.createElement('canvas'));
const progress = { selected: false, position: null };
const feed = createFeed(progress);

let visible = false;
let wanted = 'feed';
let active;
let detail;
let detailRequest;
let snapshot = dy.getSafeArea();
let layoutKey;
let frameId = null;
let readySent = false;

function requestFrame() {
  if (!visible || !active || layoutKey === undefined || frameId !== null) return;
  frameId = requestAnimationFrame(() => {
    frameId = null;
    if (!visible || !active) return;
    view.draw(active);
    if (!readySent && active.playable()) {
      readySent = true;
      ready();
      setTimeout(() => { void runCanvas2DSelftest(); }, 0);
    }
  });
}

function relayout() {
  if (!visible || !active) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (!(width > 0 && height > 0)) return;
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const next = JSON.stringify([width, height, dpr, snapshot?.safeArea, snapshot?.avoidAreas]);
  if (next === layoutKey) return;
  layoutKey = next;
  view.resize(width, height, dpr);
  active.layout(width, height, snapshot);
  requestFrame();
}

function mount(scene) {
  if (active !== scene) {
    active?.cancel();
    active = scene;
    layoutKey = undefined;
  }
  relayout();
}

function syncScene() {
  if (!visible) return;
  if (wanted === 'feed') {
    mount(feed);
    return;
  }
  if (detail) {
    mount(detail);
    return;
  }
  if (detailRequest) return;
  active?.cancel();
  active = undefined;
  detailRequest = import('./scenes/detail.js')
    .then(({ createDetail }) => createDetail(progress))
    .then(scene => {
      detail = scene;
      if (visible && wanted === 'detail') mount(detail);
    })
    .catch(error => console.error('Detail scene could not load', error))
    .finally(() => { detailRequest = undefined; });
}

for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  canvas.addEventListener(type, event => {
    if (visible && active?.pointer(type, view.point(event), event.pointerId)) requestFrame();
  });
}

window.addEventListener('resize', () => {
  snapshot = dy.getSafeArea();
  relayout();
});
dy.onSafeAreaChange(next => {
  snapshot = next;
  relayout();
});
dy.onLifecycleChange(state => {
  visible = state.visible;
  wanted = state.scene ?? 'feed';
  if (!visible) {
    active?.cancel();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    return;
  }
  snapshot = dy.getSafeArea();
  syncScene();
  requestFrame();
});
