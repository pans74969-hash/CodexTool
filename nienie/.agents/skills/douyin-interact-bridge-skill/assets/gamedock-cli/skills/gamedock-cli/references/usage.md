# CLI 能力与入口

按目标选择下面的入口，再查询该命令的 `--help` 获取参数。例如需要真机截图时，直接查 `gamedock-cli device screenshot --help`，无需逐级遍历帮助。这里介绍命令入口和能力边界。

## 设备操作

| 目标               | 命令入口                                                | 能力                                                       |
| ------------------ | ------------------------------------------------------- | ---------------------------------------------------------- |
| 找设备、查看占用   | `gamedock-cli devices` / `gamedock-cli devices --lease` | 查看本机、本人已租设备；加 --lease 查看整个设备池          |
| 租借、续租、归还   | `gamedock-cli device lease acquire / renew / release`   | 以 --device 指定设备，租借可跨多轮 Session                 |
| 查设备环境         | `gamedock-cli device info / apps / processes`           | 设备详情、已安装应用、当前进程                             |
| 保存真机画面       | `gamedock-cli device screenshot`                        | 截取当前设备屏幕，保存 PNG；不需要 Session 或 GD_DEBUG     |


## 启动、采集与控制

真机沿用 Workspace 配置的宿主。按已有入口选择一条命令，保存返回的 `sessionId`。

```sh
# 基础启动链接
gamedock-cli minigame open --workspace "$workspace" --device "$device" --scheme "$scheme"

# 已准备的启动链接和配套的 launchId
gamedock-cli minigame open --workspace "$workspace" --device "$device" --scheme-packed "$scheme_packed" --launch-id "$launch_id"
```


| 目标               | 命令入口                                            | 能力                                                                                                 |
| ------------------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 启动并采集     | `gamedock-cli minigame open`                        | 创建 Session；用 session state 查看采集模块 |
| 采集已运行的进程   | `gamedock-cli minigame attach`                      | 自动选择目标进程；有多个无法区分的目标时指定 --pid                                                   |
| 查连接与采集状态   | `gamedock-cli session state`                        | 返回生命周期及 modules 状态；业务就绪用 snapshot 判断                                                |
| 查当前业务现场     | `gamedock-cli minigame game-master snapshot`        | states、stage、counters、近期 events 和可选 console 日志，不返回图片                                 |
| 查询与执行指令     | `gamedock-cli minigame game-master cmd list / exec` | 按注册时定义的参数调用指令                                                                   |
| CPU 录制           | `gamedock-cli minigame dev-tool cpu start / stop`   | 统一使用 V8 / WebKit；启动时先启用 dev-tool                                                      |
| 截图并纳入录制附件 | `gamedock-cli minigame screenshot`                  | 保存当前画面，可指定输出路径                               |
| 关闭宿主           | `gamedock-cli minigame close`                       | 停止当前宿主；Session 随主控结束                                                                     |
| 只结束录制         | `gamedock-cli session close`                        | 结束采集，产物另行 fetch                                                 |

直接打开基础 scheme 时，可在 open 命令加 `--enable-modules dev-tool` 启用 CPU 与日志能力。各模块信息位于 `modules.process-profiler`、`modules.game-master`、`modules.dev-tool`；连接 ready 不等于目标场景已就绪。

每台设备同时只有一轮活跃 Session；再次 open 前先结束已有录制。同一 Service 只有一个活跃 Session 时可省略 --sid；多设备并行或查询已关闭录制时使用返回的 sid。close 返回 `state=closed`；自动关闭的录制用 session list 找到，再用 session state 查询。list 包含当前 Service 进程内的历史 Session、用户、IP 和时间；Session 查询与取回不按用户隔离。CLI 命令结束后，Service 仍可继续采集。


场景状态和 console 日志用 `minigame game-master snapshot --logs` 查看。按级别筛选用 `--log-level warn,error`，按文本用 `--log-grep`，时间窗口用 `--log-recent`。启动时没有日志，见[启动排查](debug.md#启动排查)。

### 预生成启动链接

需要提前准备或复用启动链接时，用目标平台和基础 scheme 调用 `prepare-scheme`。需要 DevTool 时，在这一步加 `--enable-modules dev-tool`。

```sh
gamedock-cli --json minigame prepare-scheme --workspace "$workspace" --platform ios --scheme "$scheme"
```

保存返回的 `schemePacked` 和 `launchId`，按上面的预生成链接方式打开。转为短链后仍使用同一个 `launchId`。

每次 open 创建新的 Session，系统采集开关在此时指定。关闭上一轮后可复用同一组启动参数。Service 重启后需重新执行 `prepare-scheme`。

## 诊断、导出与离线分析

| 目标              | 命令入口                                                    | 能力                                                           |
| ----------------- | ----------------------------------------------------------- | -------------------------------------------------------------- |
| 取回并归档会话    | `gamedock-cli session fetch --sid <sid> --workspace <目录>` | 下载已关闭 Session，在本机诊断并归档，返回 overview 路径       |
| 查看已有文件概况  | `gamedock-cli trace info`                                   | 读取 pftrace 的时间范围、CPU 录制和业务区间概况                |
| 自定义数据查询    | `gamedock-cli trace sql`                                    | 用 --query 或 --sql-file 执行 SQL，返回行列结果                |
| 查询录制日志 | `gamedock-cli trace logs --file <session.pftrace> --level warn,error --grep <文本>` | 可用 `--from`、`--to`、`--limit` 缩小结果，时间相对 Session 起点。|
| 找分析区间        | `gamedock-cli trace slices`                                 | 筛选 stage、task、diagnosis 区间；查询已有诊断，不运行诊断规则 |
| 查看 CPU 调用路径 | `gamedock-cli trace cpu top-down`                           | 在选定录制和区间内查看样本贡献、展开调用子树；不启动 CPU 录制  |

`trace` 命令以 `--file` 读取本地 pftrace，使用 Trace Processor；不需要设备或原 sid，Trace Processor 随 CLI 提供，执行时不连接 Service。已有录制直接分析，不为读取文件新建 Session。

## Workspace 管理

完整的 `session fetch` 会在 `session.pftrace` 旁生成 `logs.ndjson`，每行包含 `timeMs`、`source`、`level`、`message`。

Workspace 位于 CLI 所在电脑。先按 [Setup](setup.md#初始化-workspace-与-service) 初始化目录并配置 Service，再执行 `session fetch` 取回归档。

```sh
gamedock-cli session close --sid <service-sid>
gamedock-cli --json session fetch --sid <service-sid> --workspace ./gamedock-workspace
```

fetch 返回本地 `sessionId`、`directory` 和 `overview`。**后续报告、task 脚本、Workspace 操作使用 fetch 返回的归档 ID；设备控制使用 Service 返回的 Session ID。** 同一 Session 重复 fetch 到同一 Workspace 会复用已有归档。

采集中可单独取回已经完成的 CPU profile、heap snapshot 或截图，附件名来自对应命令返回的 artifacts：

```sh
gamedock-cli session fetch --sid <service-sid> --artifact <name> --output ./capture.cpuprofile
```

| 目标               | 命令入口                                                                | 能力                                                    |
| ------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------- |
| 初始化 Workspace   | `gamedock-cli workspace init --workspace <目录>`                        | 创建本机归档目录与配置                                  |
| 打开报告页面       | `gamedock-cli workspace serve --workspace <目录>`                       | 返回本机页面 URL；访问期间保持该命令运行，结束时 Ctrl+C |
| 查看归档和报告记录 | `gamedock-cli workspace list --workspace <目录>`                        | 查询本机清单                                            |
| 删除无效归档       | `gamedock-cli workspace discard --sid <归档ID> --workspace <目录>`      | 删除本机数据，不修改 Service 的暂存文件                 |
| 配置符号还原       | `gamedock-cli workspace config --workspace <目录> --symbols <符号目录>` | fetch 时使用本机符号文件，详见 [trace](trace.md)        |

保留 Workspace 目录及其清单、Session 数据和报告文件，以便后续查看与分析。

## Service

通过 `workspace init` 配置 Service；所有命令使用选定 Workspace 的 `.perf-env`。本地实例按需启动，远程模式仅连接。`service info` 检查连接，`service shutdown` 关闭实例。初始化和租借步骤见 [Setup](setup.md)。
