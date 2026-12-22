# Canvas 2D 参考工程

Feed 和详情均为竖屏。在 Feed 点按标记切换颜色，通过平台主按钮进入详情后可拖动标记。详情分包提供标记的起始位置。返回 Feed 再进入详情，同一实例保留最后位置。

Feed 和详情均按容器视口绘制背景和地形。安全区用于提示文字和标记的显示、命中及拖动范围。`view.js` 用视口和 DPR 设置画布位图尺寸，并把同一套逻辑坐标用于绘制和触控。

将整个模板复制到空项目目录，并把 `_gitignore` 重命名为 `.gitignore`。从 `douyin-interact-bridge-cli template <临时目录> --engine canvas --json` 生成的项目中取得 `douyin-interact-bridge-sdk.js` 和 `.dy/`，复制到项目根目录。

使用项目目录运行校验和打包。`skill_dir` 是已安装主 Skill 的绝对路径，`evidence_dir` 是工程外的截图目录。按下文的操作整理用例 JSON，把 `actions` 指向该文件，PNG 引用相对于用例文件。

```sh
douyin-interact-bridge-cli check . --json
douyin-interact-bridge-cli pack . --out ../canvas2d-reference.zip --json
bash "$skill_dir/scripts/web-preview.sh" selftest ../canvas2d-reference.zip \
  --actions "$actions" --evidence "$evidence_dir/feed"
bash "$skill_dir/scripts/web-preview.sh" selftest ../canvas2d-reference.zip \
  --scene detail --evidence "$evidence_dir/detail"
```

操作自检在 DPR 1、2 下覆盖 Feed 首屏、平台主按钮进入详情和返回 Feed。独立详情冷启动在 DPR 1 下单测。保存整容器截图，检查背景与地形延伸至边缘，文字和标记完整位于安全区并避开宿主热区。Feed 点按标记并核对颜色变化，详情把标记拖至活动范围边缘，确认标记完整可见，旁边的框架热区仍能操作。验收通过后用 `preview --no-open` 保留预览入口，用户明确要求查看时再打开浏览器。

`main.js` 从 HTML 取得上屏画布，管理生命周期、Ready 和场景切换。`stage.js` 提供共享布局和绘制，`view.js` 处理 DPR、坐标、背景缓存和局部恢复。`openplay.json` 声明 `scenes/detail.js` 为详情入口，详情场景挂载时才读取 `detail/assets/level.json`。

## 真机 API 能力自测套件（`cases.js`）

`cases.js` 内置 18 组 Canvas 2D 真机 API 能力自测用例（覆盖基础绘制、离屏脏矩形恢复、`Path2D`/`roundRect`/`reset` 兜底、超过 1 MiB 的 `putImageData` 自动条带提交、`measureText` 盒度量、空格 `rgb()` 与 8 位色值归一化、`TextDecoder('utf-8'/'ascii'/'latin1')`、`destination-in` 全尺寸遮罩、渐变透明度隔离、`createConicGradient` 探测、`dy.platform.createLayerCache`、安全区与云存档返回结构）。首屏 Ready 后自动异步执行并挂到 `window.__canvas2dSelftest`，维护者可通过 `skills/scripts/three-device/eval.py skills/scripts/three-device/canvas2d-selftest-read.js` 在抖音真机读取实测结果。

新建工程脚手架推荐直接用 `douyin-interact-bridge-cli template <空目录> --engine canvas`（已融合字体子集、云存档、`pointer-coordinates.js`、详情预加载与 `layer-cache.js` 离屏缓存）。
