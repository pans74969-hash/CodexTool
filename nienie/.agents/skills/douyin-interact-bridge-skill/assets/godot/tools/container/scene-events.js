// The exporter prepends the SDK reporting transport before either launcher starts.
reportGameEntry(tt, Date.now());
let detailCallback;
let scene = null;

function onSceneChange(payload) {
  const next = payload && payload.scene;
  if ((next !== 'feed' && next !== 'detail') || next === scene) return;
  scene = next;
  if (scene === 'detail' && detailCallback) detailCallback();
}

const loadingPage = createGodotLoadingPage();
globalThis.__douyinGodotSceneEvents = {
  loadLauncher(plugin) {
    const launcher = plugin ? requirePlugin("GodotPlugin/index.js") : require("./godot.launcher.js");
    return loadingPage.wrap(launcher);
  },
  attach(callback) {
    loadingPage.finish(); // The scene attaches after its first rendered frame.
    detailCallback = callback;
    if (scene === 'detail') callback();
  },
  detach() {
    detailCallback = undefined;
    scene = null;
    if (typeof tt.offGameContainerEvent === 'function') {
      tt.offGameContainerEvent('sceneChange', onSceneChange);
    }
  },
  // Existing Godot scenes call this hook after drawing. Entry already reported 7001.
  reportReady() { loadingPage.finish(); },
};
if (typeof tt.onGameContainerEvent === 'function') {
  try { tt.onGameContainerEvent('sceneChange', onSceneChange); }
  catch (error) { console.warn('[Godot] 场景监听注册失败', error); }
}
