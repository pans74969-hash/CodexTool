// Called once for each game.js launch, before SDK and game initialization.
function reportGameEntry(host, startedAt) {
  if (!host || typeof host.reportScene !== 'function') {
    console.warn('[dy] 宿主不支持启动通知');
    return;
  }
  function fail(error) { console.warn('[dy] 启动通知发送失败', error); }
  try {
    sendFirstSceneReady(host, Date.now() - startedAt, { fail });
    // Existing preview sites read this marker to identify the notification mode.
    console.info('[dy] 7001 readiness', 'explicit');
  } catch (error) { fail(error); }
}
