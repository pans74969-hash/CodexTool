# Trace 离线分析

`gamedock-cli trace` 读取导出的 `session.pftrace`，提供区间筛选和 CPU 调用树分析。无需设备在线，使用 CLI 内置的 Trace Processor，不修改文件。先读诊断结果和 `overview.json` 确定关注场景，再通过这些命令查看具体区间。

当前提供 `info`、`slices`、`cpu top-down` 和 `sql`，用于文件概况、区间筛选、CPU 调用路径和自定义查询。

## 环境与输入

Trace Processor 内置在 CLI 中，无需安装外部可执行文件。每次命令独立加载文件，没有跨命令缓存。

所有命令必填 `--file`。默认输出文本，脚本消费使用全局 `--json`。时间参数带单位，例如 `500ms`、`12s`、`1m`；也支持 `ns`、`us`。使用 trace 时间轴上的时间，不填设备时钟或现实时间。文本时间显示到毫秒，JSON 的 `*Ns` 字段保留纳秒数值；精确选择已有区间时优先使用 slice ID。

通过 `gamedock-cli workspace init --workspace <目录> --symbols <符号目录>` 配置符号搜索路径；已有 Workspace 用 `gamedock-cli workspace config --workspace <目录> --symbols <符号目录>` 修改，可重复传入多个路径。session fetch 在本机归档时读取当前配置，匹配符号并还原函数名。修改配置不重新处理已归档数据。

## 1. info：确认 CPU 数据覆盖

```sh
gamedock-cli trace info --file ./capture/session.pftrace
```

返回文件时间范围、CPU 录制列表、三类业务区间数量和符号记录数量。以下是 TPS 文件的录制列表片段：

```text
ID  Source             Samples  Start     End
0   V8 CPU Profile     69388    1.943s    101.709s
1   V8 CPU Profile #2  10171    114.673s  129.133s
2   V8 CPU Profile #3  9582     138.571s  152.379s
```

- `ID` 用于 `cpu top-down --recording`。同一 Session 可以有多段 CPU 录制。
- `Start/End` 是实际保留样本的首末时间，不是 start/stop 命令执行时间，也不保证其间每个时刻都有样本。
- `Samples` 是样本数量，不是函数调用次数。
- 符号记录数量表示关联了符号记录的 frame 数量，不等于函数名称可读率；原始采样名称也可能已经可读。

先确认关注区间是否有 CPU 数据。所选区间只命中一段录制时，top-down 自动选中；命中多段时要求 `--recording`，不会自动混合。录制来源没有匹配样本时，命令提示数据缺失。

## 2. slices：选定业务或诊断区间

```sh
gamedock-cli trace slices --file ./capture/session.pftrace
gamedock-cli trace slices --file ./capture/session.pftrace --category diagnosis.low_fps --details
gamedock-cli trace slices --file ./capture/session.pftrace --category game.task --name wave.spawn
gamedock-cli trace slices --file ./capture/session.pftrace --from 12s --to 18s --min-duration 100ms
```

默认返回 slice 和瞬时事件，可按 category、track、名称和时间范围筛选。以下为格式示意，ID 和时间不属于上面的 TPS 文件：

```text
ID  Name        Category           Track                  Start    Duration
42  battle      game.stage         Stage (ID: 3)          12.000s  18.000s
45  wave.spawn  game.task          wave.spawn (ID: 4)     14.200s   0.650s
48  帧率不足     diagnosis.low_fps  帧率不足 (ID: 5)        14.300s   4.300s
53  wave.spawn  game.task          wave.spawn (ID: 4)     22.100s   0.600s
```

每行是一个区间实例，同名 stage/task 不合并。ID 来自当前文件的 `slice.id`，可直接传给 `top-down --slice`；overview 不提供区间 ID。

筛选规则：

| 条件             | 行为                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `--category`     | 精确匹配分类，如 game.stage、game.task、game.event、diagnosis.low_fps。                        |
| `--name`         | 名称子串匹配，区分大小写。                                                                     |
| `--from/--to`    | 返回与 `[from,to)` 相交的区间；保留该 slice 的完整起止时间，不裁剪它。零时长区间按时间点筛选。 |
| `--min-duration` | 只保留达到指定时长的已闭合区间。                                                               |
| `--details`      | 表格后附加各区间的参数；用于查看诊断依据和业务附加数据。                                       |

条件组合取交集。结果按开始时间、ID 排序，不按行数截断。未闭合区间的 Duration 显示“未结束”，不会通过最小时长筛选。

例如先筛选 `12s–18s`，得到一个 `10s–20s` 的 stage，再用它的 `--slice` 查询 CPU，实际查询的是完整 `10s–20s`。只想分析 `12s–18s` 时直接使用 top-down 的时间参数。

## 3. top-down：查看热点调用路径

### 选择区间和录制

```sh
# 使用 slices 返回的区间 ID
gamedock-cli trace cpu top-down --file ./capture/session.pftrace --slice <slice-id>

# 手动选择时间范围；不可与 --slice 同用
gamedock-cli trace cpu top-down --file ./capture/session.pftrace --from 12s --to 18s

# 区间覆盖多段录制时，使用 info 返回的录制 ID
gamedock-cli trace cpu top-down --file ./capture/session.pftrace \
  --slice <slice-id> --recording <recording-id>
```

不指定范围时使用整个 trace；CPU 样本只来自选中的录制。时间范围按 `[开始,结束)` 筛选，未闭合 slice 截至 trace 末尾。没有样本时检查录制与区间覆盖。

### 选点：Self Top N 与 Total Top N

命令先构造所选片段的完整调用树，再选出目标节点，显示从根到目标的路径。未选中的分支保持折叠，样本仍计入父节点 Total。

- **Self Top N**：找采样直接落在哪些函数，适合定位自身开销。
- **Total Top N**：找包含子调用在内贡献较大的路径，适合观察业务分支。父子节点均参与排名，同一条高贡献路径可能占据多个名次。
- 两项可以同时使用，选点取并集；并列保留，实际目标数可能超过 N。N 是目标节点数，不是输出行数；祖先路径也会显示。
- 两项都不指定时，默认 Self Top 10；只指定其中一项时，另一项不启用。

```sh
gamedock-cli trace cpu top-down --file ./capture/session.pftrace --slice <slice-id> --top-self 10
gamedock-cli trace cpu top-down --file ./capture/session.pftrace --slice <slice-id> --top-total 10
gamedock-cli trace cpu top-down --file ./capture/session.pftrace \
  --slice <slice-id> --top-self 10 --top-total 5
```

### 如何读树

`[ID]` 是当前文件的 `stack_profile_callsite.id`，用于 `--node`。它标识具体调用路径上的位置，同名函数在不同路径上有不同 ID。名称优先使用符号还原结果。

- **Self**：直接落在该节点的样本占比。
- **Total**：该节点自身及全部子调用的样本占比。祖先与后代的 Total 重叠，不能相加。
- **`▼ ... [ID]`**：该节点已局部展开，还有未显示的直接子节点；`...` 属于这个节点，不是额外节点或连续调用链。
- **`▼ [ID]`**：全部直接子节点已显示，后代仍可能折叠。
- **`▶ [ID]`**：有子节点，但当前收起。
- **`· [ID]`**：本次采样树中的叶子节点，没有采到子调用。

高 Total、低 Self 的节点，主要开销在子调用；沿路径查看具体贡献。Self 已解释主要贡献的叶子节点，再下钻不会增加信息，此时结合调用方、源码和对比实验确定原因。采样中的函数名需要结合路径解释，不能只凭叶子名字判断业务。

### 下钻与百分比基数

保持**同一文件、时间范围和录制选择**，用输出中的节点 ID 下钻。命令在该子树中重新选 Top N，并展开到目标，不是只展开一层。

```sh
gamedock-cli trace cpu top-down --file ./capture/session.pftrace \
  --slice <slice-id> --recording <recording-id> --node <callsite-id> \
  --top-self 10 --top-total 5
```

展示根不是完整树根时，每行给出两组占比，组内都是 **Self / Total**：

- **局部**：除以当前展示根的 Total。
- **全局**：除以选中录制在所选时间片段内的总样本数；不是整个 session 的全部样本。

以下摘自 iOS TPS 录制，省略函数签名和后续分支：

```text
样本：局部 6680 / 全局 9932
调用节点  局部 Self / Total  全局 Self / Total
└─ ▼ ... [59] RenderingServerDefault::_draw  局部 0.03% / 100.00%  全局 0.02% / 67.26%
   └─ ▼ [60] RendererViewport::_draw_viewport  局部 0.06% / 96.41%  全局 0.04% / 64.84%
      ├─ ▼ [61] RendererViewport::_draw_3d  局部 0.01% / 67.25%  全局 0.01% / 45.23%
```

`_draw` 的局部 Total 为 100%，在全局中占 67.26%。同一行的 Self/Total 使用相同分母；下钻只改变局部基数，保留文件、区间和录制时全局基数不变。

需要查看折叠的小分支时，对其父节点下钻，或增大 `--top-self` / `--top-total`。所有 ID 只适用于当前文件的解析结果，换文件或重新导出后重新查询。

样本占比不等于 CPU 使用率、调用次数或精确耗时；两次录制的百分比变化也不直接表示优化收益。调用树解释开销分布，收益结合相同业务过程的帧率、帧耗时等指标判断。

## JSON 与脚本消费

默认文本用于阅读；需要脚本处理时保存 JSON，只输出所需结果。

```sh
gamedock-cli --json trace cpu top-down --file ./capture/session.pftrace \
  --slice <slice-id> --top-self 10 --top-total 5 > ./cpu-tree.json
```

返回 `file`、`scope`、`recording`、`selection`、`displayTree`、`nodes`：

- `selection.self`、`selection.total` 是两组 Top N 节点 ID；`selection.nodes` 是并集。
- `displayTree.roots` 是初始展示树。每行包含 `id`、`state`、`highlighted` 和嵌套的 `children`；`state` 为 `leaf`、`collapsed`、`partial` 或 `expanded`。
- `nodes` 是展示节点的名称、`parentId`、原始 `selfSamples`、`totalSamples` 和完整直接子节点 ID。通过 `id` 与展示树关联。
- `displayTree.samples` 是局部基数，`displayTree.rangeSamples` 是全局基数。占比用样本数除以对应基数计算。

CLI JSON 不输出完整调用树：`nodes` 中的子节点 ID 可能指向未显示的节点，不能假定都能在当前 JSON 中找到；继续查询使用 `--node`。折叠不把隐藏节点的 Self 累加到可见节点，因此可见行的 Self 合计不一定是 100%。

## 导出概览

`overview.json` 与 pftrace 位于同一归档目录，用于检查数据和选择分析方向：

| 字段       | 用途                                                            |
| ---------- | --------------------------------------------------------------- |
| `session`  | 会话、设备、应用、开始时间和时长。                              |
| `data`     | 可用系统指标、是否有 CPU 样本、诊断警告与未评估原因。           |
| `metrics`  | FPS 均值、最大帧间隔、Jank Rate 均值、内存峰值；缺失值为 null。 |
| `problems` | 各类问题数量和去重覆盖时长。                                    |
| `stages`   | 阶段范围、阶段指标和问题汇总；同名阶段按实例列出。              |

时间范围和覆盖时长单位为秒。具体诊断区间通过 `trace slices` 查询，概览不推荐代表区间。FPS、Jank Rate 均值按有效采样值计算；FPS=0 参与统计，最大帧间隔=0 不参与耗时统计，缺失数据不补零。最大帧间隔不是 FPS 的倒数。

## 补充：数据结构与 SQL

用于现有 trace 命令无法表达的自定义指标比较、业务附加数据提取或跨来源关联。输入为本地 `session.pftrace`，需要可用的 Trace Processor；区间筛选和 CPU 调用树无需重新编写 SQL。

### 数据表与时间范围

| 数据                               | 查询入口                                                                                                         |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 系统指标、运行时指标、业务 counter | `counter` 通过 `track_id` 关联 `counter_track`；按轨道 ID 区分同名指标。                                         |
| stage、task、event                 | `slice.category` 分别为 `game.stage`、`game.task`、`game.event`。                                                |
| 诊断区间                           | `slice.category GLOB 'diagnosis.*'`；依据保存在关联的 `args` 中。                                                |
| CPU 样本                           | `stack_sample`，通过 `callsite_id` 关联 `stack_profile_callsite`，再通过 `frame_id` 关联 `stack_profile_frame`。 |
| 符号与源码位置                     | `stack_profile_frame.symbol_set_id` 关联 `stack_profile_symbol`。                                                |
| 录制和诊断说明                     | `slice.category` 中的 `metadata.*`。                                                                             |

Console Log 只通过 `minigame game-master snapshot` 查询，不写入 pftrace。

`ts/dur` 单位为纳秒，除以 1e9 得到 trace 相对秒数。`dur=-1` 表示区间尚未闭合；瞬时事件按时间点筛选。跨来源关联应考虑时间对齐误差，WebKit 部分样本时间为估算值，不用于逐帧精确归因。

CPU 表中的 `session_id` 标识一次 CPU 录制，不是 CLI 的 `--sid`。`source` 常见为 `V8 CPU Profile`、`WebKit CPU Profile`，多段录制可能带后缀，以 `trace info` 或实际表值为准。符号还原需要与包体匹配的文件；SQL 连接多条内联符号记录时，不要将同一样本重复计数。

通过 CLI 内置的 Trace Processor 执行 SQL：

```sh
gamedock-cli --json trace sql --file ./capture/session.pftrace --sql-file ./analysis.sql
gamedock-cli trace sql --file ./capture/session.pftrace --query 'SELECT id, name FROM counter_track'
```

`--query` 与 `--sql-file` 二选一。支持多条语句，返回最后一条语句的结果；每次调用独立加载文件，临时表只在同一次调用内有效。默认输出表格，`--json` 返回 `columns` 和按列顺序排列的 `rows`，保留重复列名与空字符串。NULL 为 null，超出安全整数范围的整数为十进制字符串，BLOB 为 `{ "base64": "..." }`。查询结果范围由 SQL 的 WHERE、LIMIT 控制。

以下示例的轨道、slice ID 和时间仅为占位值，替换为当前文件的查询结果。

### 查询与比较指标

先枚举轨道，再按实际 ID 查询，避免混合不同进程或来源的同名指标：

```sql
SELECT id, parent_id, name, unit FROM counter_track ORDER BY id;

SELECT ts / 1e9 AS time_s, value
FROM counter
WHERE track_id = 123 AND ts >= 47000000000 AND ts < 53000000000
ORDER BY ts;
```

需要比较两个具体阶段时，使用 `trace slices` 返回的 ID。以下例子比较轨道 123 在阶段 63、69 内的观测：

```sql
WITH selected_periods(label, id) AS (VALUES ('before', 63), ('after', 69)),
periods AS (
  SELECT p.label, s.ts, s.dur
  FROM selected_periods p JOIN slice s ON s.id = p.id
  WHERE s.dur > 0
)
SELECT p.label, t.name AS metric, t.unit,
       COUNT(*) AS observations,
       AVG(c.value) AS sample_mean,
       MIN(c.value) AS minimum, MAX(c.value) AS maximum
FROM periods p JOIN counter c ON c.ts >= p.ts AND c.ts < p.ts + p.dur
JOIN counter_track t ON t.id = c.track_id
WHERE c.track_id = 123
  AND (t.name NOT IN ('Frame Time', 'Max Frame Time') OR c.value > 0)
GROUP BY p.label, t.id, t.name, t.unit
ORDER BY p.label;
```

结果保留轨道原始单位。没有观测的阶段不会生成统计行，不能视为零。通过相同阶段的 `cpu top-down --slice` 继续比较业务调用路径。

### 查询诊断附近的业务现场

先用 `trace slices --category diagnosis.low_fps --details` 取得区间及依据；下面将诊断 slice 123 前后各扩展 2 秒，查询相交的 stage、task 和 event：

```sql
WITH bounds AS (
  SELECT MAX(0, ts - 2000000000) AS lo,
         ts + dur + 2000000000 AS hi
  FROM slice WHERE id = 123 AND dur >= 0
)
SELECT s.id, s.category, s.name,
       s.ts / 1e9 AS start_s,
       CASE WHEN s.dur >= 0 THEN s.dur / 1e9 END AS duration_s,
       EXTRACT_ARG(s.arg_set_id, 'debug.data') AS data_json
FROM slice s, bounds b
WHERE s.category IN ('game.stage', 'game.task', 'game.event')
  AND s.ts < b.hi
  AND (s.dur = -1 OR (s.dur > 0 AND s.ts + s.dur > b.lo)
       OR (s.dur = 0 AND s.ts >= b.lo))
ORDER BY s.ts, s.id;
```

此查询包含问题发生前已开始、但仍与窗口相交的任务。业务附加数据在 `debug.data` JSON 中，可用 `json_extract(EXTRACT_ARG(s.arg_set_id, 'debug.data'), '$.level')` 提取项目字段；缺失字段返回 NULL。阶段和事件名称可重复，保留 slice ID 与时间范围区分实例。

需要检查诊断采用的配置或告警时：

```sql
SELECT EXTRACT_ARG(arg_set_id, 'debug.rule_version') AS rule_version,
       EXTRACT_ARG(arg_set_id, 'debug.config') AS config_json,
       EXTRACT_ARG(arg_set_id, 'debug.results') AS results_json,
       EXTRACT_ARG(arg_set_id, 'debug.warnings') AS warnings_json
FROM slice
WHERE category = 'metadata.diagnosis';
```
