# Godot 存量工程：产物标准、导出和改写要点

> 仅在用户明确强行要求使用 Godot 或主动提供已有 Godot 工程时参考本文。从 0 到 1 新建互动内容请使用 Canvas 2D 或 Three.js，非用户明确要求不要主动提起 Godot。

对已有 Godot 4 工程，使用随 skill 提供的导出工具生成互动内容产物，再用抖音小站CLI检查导出目录。导出、Feed/详情分包、包体分析和拆包命令见 [Godot 打包与拆包](godot-package.md)。

## 流程

1. `check <工程> --json`：静态检查工程设置和脚本里的坑。它会带一条 `godot.export-pending` 提醒，说明没生成产物，这是正常的；`preview`、`upload`、`pack` 对 Godot 工程本身返回退出码 3。
2. 按下面的「改写要点」和 [container.md](container.md) 改工程。改的是场景和脚本文本，改完 `check` 一遍。
3. 本机有 Godot 4.5 时（`command -v godot`，macOS 上也可能在 `/Applications/Godot.app/Contents/MacOS/Godot`），先跑一遍看脚本有没有错：`godot --headless --path <工程> --quit-after 120`，输出里的 `SCRIPT ERROR`、`Parse Error` 照下方[导出和运行报错](#导出和运行报错)改。
4. 用打包工具执行 `prepare` 和 `export`。导出配置使用这个互动内容的 `app_id`。
   - 这个互动内容上传过：填它的 `app_id`（导出目录的 `status --json` 里 `task.app_id`，或 `list --json` 能查到）。
   - 第一次上传：还没有 `app_id`。`upload` 会建任务、拿到 `app_id`，并写进产物的 `project.config.json`；之后用这个 id 重新导出一次再 `upload`，保证包里各处的 app_id 和平台一致。不要编，也不要用别的互动内容的。
5. 对导出目录按 [规则 4](../SKILL.md#4-每写完一版就校验跑模拟器) 运行 `check --json` 和无头自检。`check` 会给产物接上 CLI 的入口：装好 `dy`、屏蔽宿主的 `tt`、通知宿主首屏就绪（见[首屏就绪](#首屏就绪)）。用无头截图和操作结果验证画面与点按。用户明确要求看效果时按规则 4 复用可见预览标签页；上传时同样等待平台处理成功。之后每改一次工程，都要重新导出再跑。

## 产物标准

| 项目 | 要求 | check 不满足时 |
|---|---|---|
| 工程 | 根目录有 `project.godot`，Godot 4（导出用 4.5） | 不是 4.x 时错误 `godot.version` |
| 主场景 | `application/run/main_scene` 已设置，文件在工程里 | 错误 `godot.main-scene` |
| 脚本 | 只用 GDScript；没有 C#、GDExtension | C# 错误 `godot.csharp`，GDExtension 提醒 |
| 渲染 | Compatibility（`gl_compatibility`） | 提醒 `godot.renderer` |
| 画面 | 竖屏，`window/stretch/mode="canvas_items"`、`aspect="expand"` | 没设拉伸时提醒 `godot.stretch` |
| 留边 | 按宿主快照设置最外层容器边距，缺快照时采用保守留边 | 不查，自己确认 |
| 场景 | Feed 场景和详情页场景是两个 `.tscn`（各带自己的脚本），主场景只做切换 | 不查，自己确认 |
| 操作 | Feed 里只用点按：`Button`、`InputEventScreenTouch` | 只找到键盘操作时提醒 `common.keyboard-only` |
| 首屏就绪 | 同步启动入口取得 Ready 回调，在首个场景可以点按时调用 | 对导出目录跑无头自检，未收到 Ready 则不通过 |
| 文字 | 工程里带中文字体，主题默认用它 | 没有字体文件时提醒 `common.font` |
| 存档 | 用 `await Dy.load_archive()`、`await Dy.save_archive(text)` 读写云存档 | 提醒 `godot.write-res` |
| 大小 | 工程不超过 1 GB；导出的产物解压后不超过 256 MiB，ZIP 小于 50 MiB | 错误 `common.size`、`package.zip-expanded-limit`、`common.zip-size` |
| SDK | 用 dy 的 Godot 插件：`addons/dy`，自动加载登记为 `Dy`（`Dy.available()`、`Dy.api()`、`Dy.vibrate_short()`）。不用宿主的 `tt`、也不用旧的 `OpenPlay` | 脚本里用了 `tt` 提醒 `godot.tt-api`；用了 `Dy` 没登记提醒 `godot.sdk-autoload` |

产物入口会屏蔽宿主的 `tt`，互动内容脚本通过 `Dy` 访问宿主。用 `Dy.watch_safe_area()` 订阅安全区，用 `Dy.on_lifecycle_change()` 读取初值并监听切页、切后台和回前台，云存档使用 `await Dy.load_archive()`、`await Dy.save_archive(text)`，详见[互动内容接入](dy.md)。原来用了旧插件 `addons/openplay`（单例 `OpenPlay`）的，换成 `addons/dy`。插件在 douyin-interact-bridge-sdk 的安装包里，CLI 不安装它；用户手上没有时问用户。

## 改写要点

### 两个场景文件

Feed 场景和详情页场景必须是两个场景文件（[container.md](container.md)「两个场景文件」）。原工程的玩法都在一个场景里时这样拆：

```
main.tscn            主场景（run/main_scene 指向它）：只按宿主场景切换，脚本 main.gd
scenes/feed.tscn     Feed 场景：只用点按，脚本 scenes/feed.gd
scenes/detail.tscn   详情页场景：完整玩法，安全区里可以拖动，脚本 scenes/detail.gd
game_state.gd        自动加载单例 GameState：两个场景共用的进度、分数、关卡
```

`main.gd` 在订阅时同步收到当前场景。宿主在节点就绪前已经打开详情时，首次渲染就能显示详情页。

```gdscript
extends Node

const SCENES := {"feed": "res://scenes/feed.tscn", "detail": "res://scenes/detail.tscn"}
var _current: Node
var _current_name := ""

func _ready() -> void:
	Dy.on_lifecycle_change(_on_lifecycle)

func _exit_tree() -> void:
	Dy.off_lifecycle_change(_on_lifecycle)

func _on_lifecycle(state: Dictionary) -> void:
	if state.type == "init" or state.type == "scene":
		_show(state.scene)

func _show(scene: Variant) -> void:
	var name: String = "feed" if scene == null else scene
	if name == _current_name or not SCENES.has(name):
		return
	if _current != null:
		_current.queue_free()      # 场景里进行中的拖动、计时随节点一起清掉；进度在 GameState 里
	_current = load(SCENES[name]).instantiate()
	_current_name = name
	add_child(_current)
```

两个场景都从 `GameState` 读写进度，所以来回切换不丢；从详情页直接打开时 `GameState` 是初始值，详情页场景要能从开局玩起。Feed 场景里别 `preload` 详情页场景。

### 竖屏和拉伸

`project.godot` 里这几项要对（原工程横屏的，先问用户怎么改成竖屏构图，Feed 必须竖屏）：

```
[display]

window/size/viewport_width=720
window/size/viewport_height=1560
window/stretch/mode="canvas_items"
window/stretch/aspect="expand"
window/handheld/orientation=1

[rendering]

renderer/rendering_method="gl_compatibility"
renderer/rendering_method.mobile="gl_compatibility"
```

拉伸方式是 expand，长屏手机上高度会大于 1560：用 `get_viewport_rect().size` 取屏幕大小，别写死。

### 安全区

最外层用一个铺满全屏的 `MarginContainer`（下面叫 `Safe`，设 `unique_name_in_owner = true`）。通过 `Dy.api()` 订阅 `onSafeAreaChange` 并读 `getSafeArea()`，换算宿主逻辑坐标后更新边距和控件。无快照时按 [container.md](container.md) 的保守留边设置：

```gdscript
func _apply_margins() -> void:
	# 设计尺寸 720×1560 下：左 56、上 196、右五分之一、下四分之一；按视口大小等比换算
	var view := get_viewport_rect().size
	%Safe.add_theme_constant_override("margin_left", int(view.x * 56.0 / 720.0))
	%Safe.add_theme_constant_override("margin_top", int(view.y * 196.0 / 1560.0))
	%Safe.add_theme_constant_override("margin_right", int(view.x * 0.2))
	%Safe.add_theme_constant_override("margin_bottom", int(view.y * 0.25))
```

在 `_ready` 里调一次，尺寸变了（下面的 `NOTIFICATION_WM_SIZE_CHANGED`）再调。背景铺满全屏，按钮和要看清的字放在 `Safe` 里。

### 点按

- Feed 里只用点按：`Button`，或 `_input` 里的 `InputEventScreenTouch`。拖动、滑动、长按只写在详情页场景的脚本里，切回 Feed 时这个场景整个被换掉，点按规则自然恢复。
- `Button` 默认抬起才算点击；要按下就响应设 `action_mode = BaseButton.ACTION_MODE_BUTTON_PRESS`。
- 能点的东西不小于 88×88。
- 盖在上面的装饰节点（背景、光效、文字）和纯排版的容器设 `mouse_filter = 2`，否则会挡住下面的点击。
- 没有弹窗：`AcceptDialog`、`Popup` 这类业务弹窗改成界面里的一层，用 `visible` 切换；结果和提示放在 `Label` 上。

### 首屏就绪

Godot 会异步加载。支持接入时，在引擎导出启动脚本的同步部分调用 `dy.deferFeedReady()`，把回调留到首场景已绘制且可点按时再执行。仅从场景 `_ready` 里取回调可能晚于兼容上报。原来直接调用 `reportScene` 的代码统一迁到 Ready 回调。

- 主场景要轻：首个场景只放能马上画出来的东西，不在 `_ready` 里 `await` 网络、大资源或任何 SDK 调用；大资源等首个场景出来以后再加载。
- 导出后对产物跑[无头自检](preview-selftest.md)，用截图和操作用例验证画面与点按；投稿后在抖音里出现黑屏或者卡片被删，检查报告模式和首帧就绪时机。

### 文字

手机上没有系统字体。工程里要带中文字体，并设成主题的默认字体，所有 `Label`、`Button` 自动用它。工程里没有中文字体时，可以用 `douyin-interact-bridge-cli template <临时目录>` 生成参考模板，拷它的 `fonts/NotoSansSC-Subset.ttf`（SIL OFL 1.1，约 101 KB，许可证文件一起拷）。字号：正文不小于 28，按钮和标题 36 以上。

### 存档

互动内容进度统一保存到当前账号、当前作品的云档，不用创建客户端。后台调用 `var result = await Dy.load_archive()`，检查 `result.ok` 和 `result.exist`；读档失败时保持本局内存进度，先不保存。已有存档先解析和校验，再与本局进度合并；确认无档才按首次游玩处理。

读档成功且进度变化后，调用 `await Dy.save_archive(JSON.stringify(progress))`，检查结果的 `ok` 再确认保存。连续更新、失败重试和限频见 [互动内容接入](dy.md)。

### 切到后台和声音

切后台、回前台和切页走主节点注册的同一个 `Dy.on_lifecycle_change` 回调：`state.type` 为 `"hide"` 时暂停计时，为 `"show"` 时恢复；需要抖音唤起参数时读 `state.showOptions` 里的 `query` 和入口场景值 `scene`。[生命周期](sdk.md#生命周期)

按引擎焦点或暂停状态停计时、停音乐时，可使用 Godot 通知：

```gdscript
func _notification(what: int) -> void:
	match what:
		NOTIFICATION_APPLICATION_FOCUS_OUT, NOTIFICATION_APPLICATION_PAUSED:
			paused = true          # 停计时、停背景音乐
		NOTIFICATION_APPLICATION_FOCUS_IN, NOTIFICATION_APPLICATION_RESUMED:
			paused = false
		NOTIFICATION_WM_SIZE_CHANGED:
			if is_node_ready():
				_apply_margins()   # 尺寸变了，按新的视口大小重算留边
```

`_process` 开头 `delta = minf(delta, 0.05)`：切回前台时第一帧的 `delta` 可能很大。声音在玩家第一次点按之后才能播：背景音乐在玩家点「开始」时播，不要在 `_ready` 里播。点中、得分时可以 `Dy.vibrate_short()` 振动一下（没有这个能力时它什么都不做）。

### 改场景文件（.tscn）

改已有场景时直接改文本：

- 第一个 `[node]` 是根节点，没有 `parent`；它的直接子节点写 `parent="."`，再往下写从根算起的路径，如 `parent="Safe/Box"`。
- 新加的 `ext_resource` 只写 `type`、`path`、`id`，不要写 `uid`：手写的对不上会报错。`load_steps` 等于 `ext_resource` 和 `sub_resource` 的总数加一，写错不影响加载。
- `unique_name_in_owner = true` 的节点，脚本里用 `%名字` 取。
- 铺满全屏：`anchors_preset = 15`、`anchor_right = 1.0`、`anchor_bottom = 1.0`。
- 属性值是 Godot 的写法：`Vector2(0, 112)`、`Color(1, 0.8, 0.2, 1)`；GDScript 缩进只用 Tab。

## 用不了的东西

| 不能用 | 原因 | 换成 |
|---|---|---|
| C#、GDExtension（`godot.csharp`、`godot.gdextension`） | 互动内容容器里不能运行 | GDScript |
| `Thread`（`godot.thread`） | 单线程运行 | `await`，或者分帧处理 |
| `OS.execute`、`OS.shell_open`（`godot.os-exec`） | 没有外部程序和系统浏览器 | 不做 |
| Forward+ / Mobile 渲染方式（`godot.renderer`） | 只有 Compatibility 可用 | 改成 Compatibility；不用依赖它们的效果（如体积雾、SDFGI） |
| 键盘、鼠标悬停、右键 | 手机上没有 | 点按 |
| 读写本机绝对路径（`godot.abs-path`） | 手机上不存在 | 资源用 `res://`，互动内容进度用 `Dy.save_archive()` 存进云存档。分包 PCK 使用内置 Godot Web 模板的 [/tmp 内存文件系统](godot-package.md#挂载分包资源) |
| `AcceptDialog`、`Popup` 当业务弹窗 | 容器规范不允许弹窗 | 界面里的一层，用 `visible` 切换 |

## 导出和运行报错

CLI 不导出 Godot（对 Godot 工程本身运行 `preview`、`upload`、`pack` 会退出码 3），GDScript 的错误要在用户导出或运行时才看得到。用户把报错发给你时：

| 报错里有 | 原因 | 处理 |
|---|---|---|
| `Parse Error: Identifier "x" not declared` | 用了没声明的变量、函数或节点名 | 改拼写；`%名字` 引用的节点要设 `unique_name_in_owner = true` |
| `Parse Error: Unexpected …`、`Expected …` | 语法错，多半是缩进混用了空格和 Tab | GDScript 统一用 Tab 缩进 |
| `Cannot infer the type` | `:=` 右边推不出类型 | 写明类型：`var x: int = …` |
| `Failed to load script` | 同一个文件里前面有语法错 | 先改前面那条 |
| `Failed loading resource`、`Cannot open file` | 场景引用的文件不存在 | 核对 `ext_resource` 的 `path`，区分大小写 |
| `Invalid UID`、`Unrecognized UID` | 手写的 `uid` 对不上 | 删掉 `ext_resource` 里的 `uid="…"`，只留 `path` |
| `Node not found: "…"` | 节点路径和场景对不上 | 核对节点名和层级 |
| 导出时要 app_id | 抖音的 Godot 导出插件要这个互动内容的 app_id | 见上方「流程」第 4 步，不要编 |
