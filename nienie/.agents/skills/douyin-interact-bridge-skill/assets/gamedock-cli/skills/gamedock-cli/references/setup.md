# 环境配置与测前准备

## 初始化 Workspace 与 Service

CLI 通过 `--workspace <目录>` 选择工作目录，省略时使用当前目录。普通命令需要该目录已初始化；初始化、卸载、帮助和版本查询可直接使用。

本地部署：

```sh
gamedock-cli --workspace /path/to/workspace workspace init --service local --host-ip 192.168.1.10
```

将 host-ip 换成手机可访问的电脑 IPv4 地址；不传时由 Service 自动选择。init 下载与 CLI 同版本的统一 Service 包并启动该 Workspace 的独立实例；HTTP 端口自动分配，也可用 `--port` 指定。`--idle-timeout-ms` 默认 1800000，设为 0 时保持运行；活跃 Session 或租约期间不退出。后续需要 Service 的命令会按需启动本地实例。

连接已有远程服务：

```sh
gamedock-cli --workspace /path/to/workspace workspace init --service remote --service-url http://service-host:49631
gamedock-cli --workspace /path/to/workspace service info
```

init 检查 Service 与 CLI 版本一致。再次 init 时沿用已有配置，可通过参数修改。`.perf-env` 保存部署配置，`.service.pid` 记录本地 PID，`.sessions.json` 与 `.config.json` 由 CLI 管理。

```sh
gamedock-cli --workspace /path/to/workspace workspace uninit
```

uninit 停止本 Workspace 的本地 Service、删除 `.perf-env` 与 PID 文件，保留已归档的采集数据、配置和报告；远程模式不会关闭中心 Service。

## 真机环境准备

在实际连接手机的电脑上操作。先解锁手机，用支持数据传输的 USB 线连接。根据设备选择一节。

### Android

安装 Android SDK Platform-Tools。macOS 使用 Homebrew 时可运行 `brew install --cask android-platform-tools`。将 `adb` 加入 PATH，或在 Service／Proxy 启动环境设置 `PERF_ADB_PATH` 为可执行文件的绝对路径。

手机开启开发者选项和 USB 调试，运行 `adb devices -l`（自定义路径时使用该路径）。显示 `unauthorized` 时，在手机上确认调试授权。状态为 `device` 后，用 `gamedock-cli devices` 确认。

### iPhone

镜像挂载支持 iOS 17.4 及以上。手机确认“信任此电脑”，在「设置 → 隐私与安全性 → 开发者模式」开启开关，重启解锁并确认。首次配对后仍看不到开关时，独立安装的 go-ios 提供 `ios devmode reveal`。

Windows x64 首次配置先运行 `gamedock-cli setup ios pc`。在 macOS 或 Windows 上连接 USB 后检查镜像：

```sh
gamedock-cli setup ios phone --device <UDID> --check --json
```

先读取检查结果的 `ready` 和各步骤状态，再用 `gamedock-cli device processes --device <UDID>` 确认设备可访问；就绪后直接沿用该设备进行调试。需要补齐信任、开发者模式或镜像时，再启动[设备向导](#无线调试)，已知设备使用 `--device <UDID> --platform ios --background` 带入目标，页面自动检测并回到未完成步骤。向导完成信任、开发者模式和镜像准备，验证数据线连接后结束，不要求无线配对或拔线。已有连接可直接核验复用。缺少镜像时也可使用向导准备。向导按设备返回的 `imageTypes` 顺序下载、挂载，并读取设备进程确认可用。iOS 26.4 起且设备提供 cryptexd 时优先使用 Cryptex，失败后尝试 Personalized。向导显示每次失败的原因，可点击「重新检测」复用已下载的文件。

也可以用[下载脚本](../scripts/download_ios_ddi.py)按返回的镜像类型下载到本地目录，或直接提供已有的镜像目录。首次签名需要访问 `gs.apple.com`。若该请求出现超时、证书或发送失败，向导会提示检查网络、VPN 或代理；按提示调整后点击「重新检测」，复用已下载的镜像。

```sh
python3 "<下载脚本路径>" --type cryptex ./ddi/cryptex
gamedock-cli setup ios phone --device <UDID> --image ./ddi/cryptex
```

## 无线调试

在运行设备 Proxy 的电脑上操作。先确认手机与这台电脑的局域网地址能互访。远程 Service 场景也在设备侧电脑显示二维码。

从本 skill 目录打开设备侧向导，选择 **iPhone** 或 **Android**：

```sh
uv run scripts/wireless/wizard.py --workspace "<Workspace 目录>" --background
```

后台启动会在服务启动后返回真实地址、PID、日志路径和停止命令。向导脱离终端会话持续运行，不设置一小时退出时限；等待手机操作时不要把它作为前台长命令挂在宿主中。刷新或继续任务时复用已有地址，服务不可达才重新启动。使用结束后执行返回的停止命令。日志位于 Workspace 的 `.device-wizard/wizard.log`；不带 `--background` 可前台排障。

页面刷新后会自动重新检测 iPhone 状态，也可点击「重新检测」。检测期间撤销旧的通过结果；失败时返回连接、信任、开发者模式或镜像对应步骤，只读检测不自动重新配对或挂载镜像。

### Android 无线调试

1. 在手机「开发者选项 → 无线调试」开启开关。支持无线配对的 CLI 可运行 `gamedock-cli device wireless pair android --qr`，在手机的**无线调试设置**里选择「使用二维码配对设备」。
2. 也可以选「使用配对码配对设备」，运行 `gamedock-cli device wireless pair android --address <手机IP:配对端口>`，按提示输入配对码。使用 Platform-Tools 时可直接运行 `adb pair <手机IP:配对端口>`。配对成功后运行 `adb devices -l`。若列表尚无无线设备，用无线调试**主页面**显示的连接地址执行 `adb connect <手机IP:连接端口>`。配对端口与连接端口用途不同。
3. 拔线后用 `gamedock-cli devices` 确认设备可用，后续把列表中的设备 ID 传给 `--device`。需要断开无线连接时运行 `adb disconnect <手机IP:连接端口>`。设置过 `PERF_ADB_PATH` 时用对应的 adb。

### iPhone 无线调试

向导显示镜像下载进度。已有镜像可用 `uv run scripts/wireless/wizard.py --workspace "<Workspace 目录>" --image ./ddi` 指定目录。

Windows 先在向导中点击「初始化 Windows 电脑」，按提示完成 Apple 组件、服务和证书准备。随后连接并解锁 iPhone（iOS 17.4 及以上），按页面完成信任、开发者模式、镜像挂载和 USB 登记。

保持数据线连接，用系统相机扫码并打开网页，或输入手机 Wi-Fi 设置中的 IPv4。无线身份核对成功后再拔线验证。连接失败时保留 USB，页面可验证有线调试，并显示实际错误及电脑出口子网。跨子网时可将电脑移到手机所在子网复测。电脑有多张网卡时，用 `--host-ip <电脑的局域网 IPv4>` 指定二维码入口。

## 设备租借

```sh
gamedock-cli devices
gamedock-cli devices --lease
gamedock-cli workspace init --lease-name my-test
gamedock-cli device lease acquire --device <device-id> --duration 3600
```

`devices` 显示本机设备和本人已租设备；`--lease` 还显示池内设备、租借者、可租状态和故障原因。租借身份由 `.perf-env` 中的 `lease.name` 与 Service 观察到的客户端 IP 组成，名字默认使用系统用户名；同一轮操作保持身份一致。每个设备单独租借，租期最多 3600 秒。

租借跨 Session 保留。活跃 Session 每分钟将剩余租期延长至至少 3 分钟，不缩短较长的原租期；轮次之间需继续占用设备时显式续租。任务完成后归还：

```sh
gamedock-cli device lease renew --device <device-id> --duration 600
gamedock-cli device lease release --device <device-id>
```

采集中归还会清理相关任务并结束 Session；测试应用也会关闭。清理失败的设备显示故障标记，查看原因后处理，不继续分配测试。

## 打包与文件位置

所有业务命令共用 `--workspace <目录>`，省略时使用当前目录。初始化时用 `--host-adapter <douyin|gamedock-shell|game-container>` 选择宿主；已有 Workspace 用 `workspace config` 修改。


手机需能访问 Service 的客户端连接地址；本地地址通过 workspace init 的 `--host-ip` 配置，远程地址由 Service 部署者配置。

Session 文件暂存在 Service。关闭后用 `session fetch --sid <sid> --workspace <本机目录>` 取回、诊断并归档；运行中的已完成附件可单独 fetch。Service 的 Session 历史仅保留在当前进程，重启前取回需要的数据。具体流程见 [Usage](usage.md)。

## 测前准备

根据用户描述及已有业务流程，选择要观察的场景、操作和结束条件。检查现有标记，补齐缺失部分，让诊断区间能够对应到具体业务。

需要接入或补充业务标记、状态观测和 GM 指令时，查阅 [Debug 接入说明](debug.md)，其中包含 GD_DEBUG 接口及 Godot Autoload SDK 与引擎主循环帧统计。

| 准备项         | 重要程度                       | 作用                                                                 |
| -------------- | ------------------------------ | -------------------------------------------------------------------- |
| stage          | 必做                           | 标记加载、首页、战斗等阶段，区分不同业务负载。阶段切换时上报。       |
| 关键 event     | 必做                           | 标记资源就绪、波次开始等关键变化，解释性能变化并判断下一步操作时机。 |
| task slice     | 需要分析有起止的操作时补充     | 圈定有起止的业务操作区间。当前只支持一个活动任务，不嵌套。           |
| counter        | 按需                           | 记录敌人数、对象数等数值，判断性能变化是否伴随负载变化。             |
| states capture | 按需                           | 暴露场景、波次等当前状态，供 snapshot 查询和脚本判断。               |
| GM 指令        | 按需                           | 快速进入目标场景、改变负载或开关具体业务逻辑，支持控制变量分析。     |
| 符号文件       | CPU 调用栈需要还原函数名时准备 | 使用与测试包体匹配的符号文件，导出时传入。                           |

关键 event 除阶段切换外，还应覆盖与本次问题相关的业务动作：操作触发、内容首次显示、批量对象生成或实验配置切换。在实际动作发生的位置上报，携带轮次、数量或配置等简短数据；不通过轮询发现后补报，不逐帧或逐对象密集上报。

标记围绕业务边界，不逐帧上报 event。stage 用于连续阶段，task 用于阶段内的独立操作；两者共同帮助切分时间轴。事件数据只带定位所需的信息。

GM 指令说明写清用途和参数示例；场景退出时移除该场景的指令和 states capture。
