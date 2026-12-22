// SDK transport shared by the two CLIs and the standalone exporter.
function sendFirstSceneReady(host, costTime, callbacks) {
  return host.reportScene({ sceneId: 7001, costTime, dimension: {}, metric: {}, ...callbacks });
}
