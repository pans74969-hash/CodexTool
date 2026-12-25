# 宝石工坊抖音小站构建

在 PixelGems 目录中使用 PowerShell。需要抖音小站 CLI 和 Skill 1.3.0、Godot 4.5、Python 3.10+ 和 Node。将 GODOT_BIN 指向本机 Godot 控制台程序。每次使用新的输出目录。

```powershell
douyin-interact-bridge-cli auth status --require-access --json
douyin-interact-bridge-cli template ../gem-reference --engine canvas --json
$env:DOUYIN_SPLIT='1'
python -X utf8 douyin/build.py project ../gem-reference ../gem-mobile
douyin-interact-bridge-cli check ../gem-mobile-src --json
douyin-interact-bridge-cli check ../gem-mobile --json
node douyin/test.cjs ../gem-mobile
& $env:GODOT_BIN --headless --fixed-fps 60 --path ../gem-mobile-src --script "$PWD/douyin/test.gd" --quit-after 30
& $env:GODOT_BIN --headless --audio-driver Dummy --path ../gem-mobile-src --script "$PWD/douyin/test_levels.gd" --quit-after 2600
& $env:GODOT_BIN --headless --path ../gem-mobile-src --script "$PWD/douyin/bench_tray.gd" --quit-after 100
douyin-interact-bridge-cli pack ../gem-mobile --out ../PixelGems-douyin.zip --json
```

更新已有草稿时，在本地将 `$env:DOUYIN_APP_ID` 设为对应的应用 ID，构建后核对 `project.config.json`。未设置时沿用官方模板默认值。

## 全屏游玩

推荐流底部的「全屏游玩」是唯一的详情入口。构建时启用 `customDetailEntryButton`，在安全区域底部给按钮单独留出 36 个逻辑像素。点击时由 `GemHost.enterWorkshop()` 调用 `dy.enterDetail()`，收到宿主的详情场景事件后隐藏按钮，保留当前进度。调整布局后同步检查 `actions.json` 中首次进入和从详情返回后再次进入的点击位置。

## 音频、触感与首屏

打磨时用当前平面与原石、已切面的交面计算接触面积。圆腰按窄接触带估算，抛光使用接触顶点围成的面积。声音和震动共用同一份面积数据。换面时保留循环的播放位置，摩擦声静音，停止触发震动。无限模式根据马林巴乐句的播放进度推进切面，每组磨到位时触发短震。

抖音端仅使用 `dy.vibrateShort`。打磨与普通抛光按接触面积调整短震密度，抛光较轻，离开接触面后停止触发。无限模式在一键抛光开始时短震一次。左上角手机图标控制全局震动，设置随云档保存。旧存档默认开启，当局操作优先于稍后返回的云端偏好。

`test_levels.gd` 单独采集摩擦声，检查接触、抬起和再次接触的实际输出。`test.gd` 测试震动开关、频率及前后台切换。设备上的震感、音频延迟与底噪需要真机验证。

宿主播放的背景音乐和马林巴在 Godot 总线之后混入。Web 端将 Godot 音效的限幅上限设为 −6 dB，给两路声音叠加留出余量。替换音轨时分别检查 44.1 kHz 和 48 kHz 下解码后的峰值，并在真机上测试乐句中途切后台再恢复。仅测 Godot 总线无法覆盖宿主混音。

本地试玩和抖音版共用 `project/workshop/side_station.gd` 的透明磨盘、轮缘和阴影，以及 `project/gallery/gem.gdshader` 的接触面效果。移动端构建只预先生成磨盘和阴影贴图。修改后，在原工程和导出副本上分别运行 `project/workshop/check_rounds.gd` 检查透明度、轮缘和接触位置。

`DOUYIN_SPLIT=1` 仅把背景音乐放进 `detail/detail.bin`。推荐流保留全部 30 种宝石和完整玩法。首屏画好、可点按并发送 Ready 后，桥接脚本用 `dy.godot.loadPackageFile` 预取音乐。构建脚本核对分包中的原始 MP3 字节并记录范围。设备支持时由 `dy.getAudioContext()` 整段解码，按设备音频时钟循环。找不到完整音轨或解码失败时，回传分包给 Godot 播放。首次点按才开始播放，切页保持进度，进入后台或音频中断时暂停。未设置或设为 `0` 时构建单包，由 Godot 播放。

每个面首次接触时立即触发打磨短震。较长的接触按面积追加短震，最后 35 毫秒内停止追加，避免在换面时才感到震动。打磨结果只播放提示声。运行 `project/workshop/check_rounds.gd` 可检查四档倍速下每次接触的首帧触发和离开后的静默。

推荐流主包包含工坊短音效、两段循环摩擦声和整段 `assets/marimba.mp3`，排除旧钢琴切片。打磨盘和音效从首次凿石开始分帧准备，无限模式按需预取乐句。优先用宿主音频时钟驱动切面，解码未完成时由 Godot 播放，静音时按帧推进。替换录音时要重新测量起音并更新 `facet_wave.gd` 中的 `ATTACKS`。开启分包后只有背景音乐在详情分包，主包可以独立播放所有动作音效。

打包后可用 Godot 直接验证导出资源。将 `godot/main.bin` 和 `detail/detail.bin` 复制到产物外并分别命名为 `main.pck` 和 `detail.pck`，运行以下命令。测试单包时省略末尾的 `--` 和详情包路径。确认日志中有 `Pack playback resources OK` 并检查脚本错误。

```powershell
& $env:GODOT_BIN --headless --main-pack "$PWD/main.pck" --script "$PWD/douyin/test_pack.gd" --quit-after 20 -- "$PWD/detail.pck"
```

原工程保留 Web 入口。脚本在副本中使用 christmas.tscn 完整工坊，共享推荐流与详情页进度。game.js 使用 CLI 注入的 dy 和模板提供的安全区、云档辅助函数。导出脚本仅在内存中修正 1.3.0 单包模式 validation 未初始化的问题。升级后需复核模板和源码替换位置。

抖音构建会排除独立展示场景和未引用的旧音频，使用 Godot 预生成磨盘与投影，校验 PNG 解码后的 RGBA 完全一致。主宝石按着色器原有的 172×168 网格计算，用最近邻显示。文字和其他界面按设备分辨率绘制。验收时检查裂开首帧、抛光和入盒，防止离屏纹理晚一帧显示。

推荐流和详情共用一个工坊。30 种原矿按页展示，每页最多 6 块。成品展示 0.20 秒后每隔 0.14 秒准备一块，1.85 秒起显示预览。选矿界面稳定后，在玩家未按住时分次准备前后页的顶点，不创建相邻页的渲染窗口。翻页时复用当前窗口，切换矿石时保留独立的裂缝、切面和材质状态。

`bench_tray.gd` 测量结算、预览准备、恢复选矿与翻页的主线程耗时。需要对比画面时去掉 `--headless` 并在命令末尾加 `-- "$PWD/build/inspect.png"`，可同时获得五页选矿和收藏放大图。两次运行使用相同分辨率和渲染模式。恢复测试会复用本轮预览的模型，不能当作首次云档恢复耗时。

本地模拟测试不能验证宿主。上传草稿后请在 iOS 和 Android 上检查冷启动 WebGL2、中文、避让区、切页和后台恢复、声音及跨设备收藏。云档受 SDK 500 KB 限制。未加入上传或投稿命令。
