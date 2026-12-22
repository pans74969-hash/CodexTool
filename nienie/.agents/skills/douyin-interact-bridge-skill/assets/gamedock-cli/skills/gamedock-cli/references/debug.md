# 运行调试与 GM

## 启动排查

1. 用原 scheme 启动，加 `--enable-modules dev-tool`。
2. 用 `gamedock-cli session state --sid <sid>` 查看目标进程、Inspector 和 GM 的连接状态，以及前 30 秒收到的错误。优先处理最早的启动异常。
3. GM 已连接但画面卡住时，用 `gamedock-cli minigame game-master snapshot --sid <sid> --logs` 查看业务状态和日志。状态为空时，核对 SDK 与业务入口的加载顺序，在首次异步加载前注册启动状态，记录当前加载步骤。

## 接入与场景注册

Godot 项目使用下方 [GDScript SDK](#godot-gdscript-sdk)，业务无需编写 JS 或桥接代码。下面的 JS 接入适用于 Cocos 等 JavaScript/TypeScript 项目。

需要 GM 控制或业务状态观测时，将本 skill 自带的 [game-sdk.js](../assets/game-sdk.js) 复制到包目录，命名为 `perf-game.js`。它是已打包的 IIFE 独立脚本，无需 npm 安装或编译 SDK。以 `game.js` 为入口时通过 `require("./perf-game.js")` 加载，Web 用 `<script src="perf-game.js"></script>` 在业务启动前加载。加载后通过全局 `GD_DEBUG` 调用，无需初始化。

将文件复制和入口加载写入项目的打包步骤，确保重新导出后，首次调用 `GD_DEBUG` 前已加载 SDK。TypeScript 项目可将 [game-sdk.d.ts](../assets/game-sdk.d.ts) 复制到参与编译的源码目录，提供全局 `GD_DEBUG` 类型，不需要运行时 import。

```js
GD_DEBUG.stage("home");
GD_DEBUG.registerStatesCapture("home", () => ({ ready: true }));
GD_DEBUG.registerCommands("home", (builder) => {
  builder.addCmd("start", () => startGame(), "开始战斗；参数示例：{}");
});
GD_DEBUG.event("home.ready");

// 进入战斗时注销不再适用的入口
GD_DEBUG.unregisterCommands("home");
GD_DEBUG.unregisterStatesCapture("home");
GD_DEBUG.stage("battle", { level: 1 });
GD_DEBUG.counter("wave", 1);
GD_DEBUG.event("wave.started", { wave: 1 });
```

stage 切换当前阶段；event 记录业务事件；counter 更新数值。日志通过日志流采集；task.begin/end 标记有起止的操作。业务数据保持简短、可 JSON 编码。

event 用于定位阶段内部的关键动作。在动作触发处上报，例如射击场景的 `shooting.started`（动作轮次）、`jump.requested`，或对比实验的 `render.config_changed`（实际参数）。这些是命名示例，按实际动作命名；一个合并的 `action.started` 无法区分其中的多个动作。stage 表示当前阶段，event 表示具体变化。

## GM 指令

registerCommands 只更新本地注册，不发送网络请求；相同 category 整批替换。CLI 使用 `category:cmd` 标识，list 实时查询当前可用指令。handler 接收已解析的 JSON，可同步或异步返回 JSON 数据，undefined 返回 null；异常通过 RPC 返回。非 JS 接入使用 registerCommandsRaw，handler 接收和返回 JSON 字符串。desc 提供用途和参数示例，不手写 schema。

```sh
gamedock-cli --json minigame game-master cmd list --sid <sid>
gamedock-cli --json minigame game-master cmd exec --sid <sid> --cmd home:start --data '{}'
```

`modules.game-master.state=ready` 只表示连接可用，不代表场景指令已注册。执行前通过 list 和 snapshot 确认业务条件；指令成功后，再观察场景状态是否达到目标。切换场景时移除不再适用的命令，避免 agent 调用过期入口。

## 状态观察与脚本编排

states capture 在每次 snapshot 时按需调用，注册仅保存本地回调。切换场景时注销旧 capture 和指令。

```sh
gamedock-cli --json minigame game-master snapshot --sid <sid>
gamedock-cli --json minigame game-master snapshot --sid <sid> --states home,battle --events home.ready,wave.started
gamedock-cli --json minigame game-master snapshot --sid <sid> --after '<cursor>' --recent 10s --logs --log-recent 10s --log-level warn,error
```

states 是本次向客户端查询的结果；stage、counters、events 是 Service 已收到的观察数据，不保证同一瞬间一致。capture 返回简短的关键状态，例如 ready、场景、波次、角色等级；回调用于读取状态，不改变场景状态。

snapshot 中的 event 返回名称和业务数据，不提供事件时间戳；cursor 是增量游标，不是时间。snapshot 用于状态判断，时间区间及耗时分析使用导出的 trace。

脚本通过定期 snapshot 判断何时调用 GM、何时开始录制。依据实际业务状态推进，轮询设置间隔和截止时间。相同 Session 的 cursor 可用于增量观察，显式 recent 与 after 取交集。返回数量受 limit/log-limit 限制，cursor 即使截断也会推进，因此不用于无损分页。筛选参数以 `gamedock-cli minigame game-master snapshot --help` 为准。

启用 DevTool 时，console 日志来自 V8/WebKit；关闭 DevTool 时，由已连接的 SDK 转发。快照中没有预期日志时，先用 `session state` 核对相应连接是否就绪，再复现操作并用 `--log-recent` 查询对应窗口。会话结束后用 `session fetch` 归档，按时间段用 `trace logs` 查询，完整日志见归档内的 `logs.ndjson`。

## Task slice

```js
GD_DEBUG.task.begin("wave.spawn", { wave: 6 });
try {
  spawnWave(6);
} finally {
  GD_DEBUG.task.end("wave.spawn");
}
```

task 使用独立于 stage 的 Tasks 轨道，同一时刻只允许一个活动任务，不支持嵌套、并发或 tag。end 的名称必须与 begin 一致；重复 begin 或不匹配的 end 会忽略并警告，未结束的任务不自动补齐。task 写入 timeline，snapshot 不返回 task 列表。

## Godot GDScript SDK

将本 skill 的 `assets/godot/pm_debug.gd`、`frame_metrics.gd`、`pm_debug_runtime.js` 复制到工程 `addons/pm_debug/`。第三个文件是打包生成的运行时，随发布的 skill 提供，无需阅读或修改。

在 `project.godot` 的 `[autoload]` 中添加并放在业务 Autoload 前：

```ini
PMDebug="*res://addons/pm_debug/pm_debug.gd"
```

将运行时 JS 复制到构建产物，在 Godot 启动前加载：抖音 `game.js` 使用 `require("./pm_debug_runtime.js")`，Web HTML 使用 `<script src="pm_debug_runtime.js"></script>`。把复制和加载步骤写入构建流程。GDScript 通过 `JavaScriptBridge.get_interface("PM_Godot")` 调用桥接对象。两个 `.gd` 文件需要进入启动包，不放进后续下载的业务 PCK。使用显式导出清单时，在每个启动包 preset 的 `include_filter` 中追加 `addons/pm_debug/*.gd`，保留原有过滤项；只加入 Autoload 主脚本会漏掉 preload 依赖。原生运行时调用为空操作。


业务直接使用 `PMDebug` 单例，参数和返回值为普通 GDScript 数据：

```gdscript
extends Node
var started := false

func _ready() -> void:
    PMDebug.stage("home")
    PMDebug.register_commands("home", {
        "start": {"handler": _start_game, "description": '开始战斗；参数示例：{"wave":1}'},
    })
    PMDebug.register_states_capture("game", func(): return {"started": started})
    PMDebug.event("home.ready")

func _start_game(data: Dictionary) -> Dictionary:
    # 在此调用场景的启动逻辑。
    started = true
    PMDebug.stage("battle", {"wave": data.get("wave", 1)})
    PMDebug.event("battle.ready")
    PMDebug.unregister_commands("home")
    return {"started": started}

func _exit_tree() -> void:
    PMDebug.unregister_commands("home")
    PMDebug.unregister_states_capture("game")
```

`register_commands` 按 category 整批替换，值包含 `handler: Callable` 和 `description: String`。handler 接收解码后的 JSON 参数，返回 JSON 可编码的值；状态 callback 无参数并返回 Dictionary。两类 callback 都同步执行，不使用 await；异步业务由指令启动，通过状态查询进度。SDK 管理 JS 回调引用及序列化，业务负责在所属节点退出时注销指令和状态。

标记对应 `PMDebug.stage(name, data)`、`event(name, data)`、`counter(name, value)`、`task_begin(name, data)`、`task_end(name)`；data 为可省略的 Dictionary。task 的限制与上文一致。

### 引擎主循环帧统计

接入后自动采集，无需再写 `_process` 统计或 HTTP 上报。通过以下命令查询：

```sh
gamedock-cli --json minigame game-master snapshot --sid <sid> --states godot
```

`godot` 是 SDK 保留的 states capture 名称，返回：

- `stage`：最近一次 `PMDebug.stage()` 的名称。
- `window`：最近完成的约 1 秒窗口，包含 frames、seconds、fps、mean_ms、p50_ms、p95_ms、p99_ms、max_ms、over50、over100；尚无样本时只有 frames=0、seconds=0。
- `stage_metrics`：当前阶段全部有效帧间隔的同类统计，snapshot 时计算；切换 stage 或调用 `PMDebug.reset_metrics()` 时重置。结束一个对照阶段前查询并保存结果，切换后不会保留前阶段样本。
- `monitors`：最近窗口结束时读取的 process_ms、physics_ms、draw_calls、render_objects、primitives、nodes，是当次引擎读数，不是窗口均值。

帧间隔取相邻 `_process` 的 `Time.get_ticks_usec()` 差值，首帧及跨阶段间隔不计。FPS=有效间隔数量/累计秒数；分位数按升序 nearest-rank 计算；over50/over100 分别是严格超过 50/100ms 的样本数。这是引擎主循环口径，不等同于屏幕呈现 FPS、系统 FrameTime，也不是纯 CPU 执行耗时。阶段分位数来自该阶段原始样本，不能平均每秒 p95 来代替。

每秒窗口经现有 profiler 通道上报为 `godot.frame.*` counters，引擎读数为 `godot.*` counters，进入 Session timeline 和 snapshot；不逐帧跨 JS 桥接、不另建网络通道。当前阶段的帧样本只保存在客户端，查询后返回统计而非完整数组；每次阶段切换释放旧样本。需要更小的实验区间时显式切换 stage 或重置统计。
