# dy 分包与本地验证

## 选择构建入口

- 普通 H5 互动内容用 `douyin-interact-bridge-cli check <源码目录>` 在 `.douyin-interact-bridge-cli/build/` 生成互动内容产物。启用详情分包时，在 `openplay.json` 声明动态导入的 `detailEntry`，详情专属素材放在 `detail/assets/`。Canvas 模板已配置。验收时检查包内文件和 `game.json`。
- H5 详情内还可以按需加载并列分包。在 `openplay.json` 保留 `detailEntry`，在 `subPackages` 里声明 `{"name":"later","entry":"scenes/later.js"}`。分包名对应产物根目录，包内素材放 `later/assets/`，从详情用 `import('./later.js')` 触发加载。Feed 启动素材留在主包目录，额外分包的素材在对应分包加载完成后读取。详情首屏可操作后再预取，玩家进入后续区域时再挂载，捕获加载失败后允许重试。每个分包入口用字面量动态导入，共用依赖留主包。
- 已有原生互动内容工程可以在源码中声明 `game.json` 的 `subPackages`，将详情专属代码与资源放入 `detail/`。CLI 对原生互动内容保留现有包路径，注入 `dy` 并屏蔽互动内容模块的 `tt`。需要分包加载等宿主能力时，核对入口是否已提供对应能力。
- 自定义分包产物通过 CLI 入口安装一次 SDK。画布、字体、触摸、音频和首屏就绪使用 `dy`。云存档用 `dy.loadArchive()`、`dy.saveArchive()`，首次成功读档后再启用保存，单份最多 500KB。切后台、回前台和切页用 `dy.onLifecycleChange`；分包加载、同步本地存储和窗口信息可由启动层按需转接。使用详情分包时检查首屏依赖和详情入口的实际归属。

## 首帧和详情时序

1. 同步调用 `dy.deferFeedReady()` 取得回调。Feed 首屏画好、点按可用时调用。Canvas 2D 和 Three.js 模板调用回调后预加载详情分包。详情冷启动直接加载分包，详情画好且可操作后再上报首屏。
2. 用 `dy.onLifecycleChange(fn)` 回调里的 `scene` 处理 Feed 和详情。当前场景为详情且分包资源已加载时挂载玩法。退出时用 `dy.offLifecycleChange(fn)` 取消。统一由平台主按钮进入详情；固定外观与展示时机按[两组主入口规则](container.md#32-按钮与主入口)执行。见[容器事件](container.md#容器事件)。
3. 同时触发的加载请求复用同一个分包加载任务。加载失败可重试，重复的就绪通知只挂载一次。切换时复用画布和进度，清理上一场景的输入状态。如果需求包含返回 Feed，另测回切和进度保留。

## 本地验收和交付

- 检查最终目录的 `game.json`、`subPackages`、详情文件以及主包是否含详情专属代码。分包目录应有实际入口，详情玩法在宿主就绪后挂载。
- 按[规则 4](../SKILL.md#4-每写完一版就校验跑模拟器)取得产物，再运行 [Feed 和详情冷启动无头自检](preview-selftest.md)。仓库内的本地 Web 模拟器用 `npm ci` 安装依赖，再执行 `npm run build -w douyin-interact-bridge-simulator`。默认构建目录为 `simulator/web/dist/`，CLI 本地站点监听 `127.0.0.1:8784`。
- 对已内置自定义启动层的最终产物，无头自检直接使用产物目录或 ZIP。
- 按[首屏就绪验收](container.md#首屏就绪验收)核对自检报告，用无头操作用例确认画布切到详情、接续进度并能操作。模拟测试还应覆盖资源先到、事件先到、重复事件和失败重试。用户明确要求看效果时按[可见预览](preview-selftest.md#可见预览)复用标签页。
- 在抖音 IDE 导入含 `game.js`、`game.json` 和 `project.config.json` 的整包根目录。用户明确要求打开 IDE 时，可用 `douyinide open-project-window -c Codex --path "<产物绝对目录>" --type microgame` 打开。普通的抖音开发者工具可能缺少互动内容宿主事件，分别记录 IDE 编译与 Feed 显示、Web 宿主切页和真机结果。真机使用有权限的实际 AppID。

## swab-logic 验证记录

仓库的 `examples/swab-logic` 用 CLI 的 H5 `check` 生成单包。此前的 `dy` 2.0 分包工作副本用当时的仓库 SDK 和入口代码，在启动层根据宿主详情就绪事件挂载详情。Web 模拟已确认首屏显式就绪一次，随后预加载分包，并可从 Feed 进入详情。Feed 移动一根棉签后，详情继承棋盘，拖动两根通关并进入第 2 关。抖音 IDE 已验证编译和 Feed 显示，真机详情、音效和振动待验。

本机保留该工作副本时，可从仓库根目录运行 `node dist/swab-logic-dy-conversion/build.mjs` 重建。导入目录为 `dist/swab-logic-dy-conversion/swab-logic-dy-split/`，静态包体和浏览器报告位于 `dist/swab-logic-dy-conversion/validation/`。这是独立的本地构建记录。
