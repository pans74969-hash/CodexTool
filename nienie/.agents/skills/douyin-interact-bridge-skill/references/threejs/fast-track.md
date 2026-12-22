# Three.js 快速直通轨（推荐用于豆包 Auto / 快速模型与高效单轮转换）

**执行前置：** 已完成准入且用户已同意该游戏的转换。仅在该游戏从未确认过转换且尚无已完成 CLI 转换的依据时，才按[转换前确认](../../SKILL.md#转换前确认)询问一次并等待；已经确认过转换的同一游戏直接执行，无需再次确认。

> 本文件是 [Three.js 子 Skill](SKILL.md) 的精简可执行版。**不要一次性通读全部 30+ 篇参考文档，也不要花大量步数维护多份进度文档、快照或多余仪式**；按下面 5 步线性推进，仅在 `check` 或看图遇到具体报错时按需查 [threejs-r160.md](threejs-r160.md)、[threejs-recipes.md](threejs-recipes.md) 或 [threejs-badcases.md](threejs-badcases.md)。

## 5 步直通契约

> 严守主 Skill 规则 4 的**视觉保真底线与出图收口**：① 原版图只走 1 次 `scripts/intake-probe.py`，改后图统一走 `web-preview.sh selftest --evidence`（调试传 `--dpr 1`，最终 ZIP 跑 `--dpr both`），**严禁手写 Playwright 拍图脚本或 `nohup`+`sleep` 轮询**；② **视觉还原优先、绝不无证据提前降画质**：原版 3D 世界、着色器、PBR 材质、骨骼/武器子部件与实时 3D Feed 必须 1:1 原码直迁，**严禁**为“预防性优化”手写离线二进制烘焙器（如 `world.bin`）、批量将 PBR 降级为 `MeshPhongMaterial`、删第一人称手臂或把 3D Feed 退化成静态 2D 海报（详规见 [BC-14](threejs-badcases.md#bc-14)、[BC-17](threejs-badcases.md#bc-17)）。

### Step 1：原版基准取证（1 条命令）
1. 运行 `python3 <skill 绝对路径>/scripts/intake-probe.py <原版网址> --out <工程外目录>/intake --timeout 15`（准入已跑过则复用），**亲自读取 `orig.png`**，确认主体、贴图色彩、光影、操作与音频后再拉取源码与资产。

### Step 2：原源码与真实贴图 1:1 直迁（严禁预防性重写/烘焙改写/降级材质）
1. 锁定本地 **`three@0.160.1`**，禁止 CDN 外链；基于原源码、原始 `.glb`/贴图/关卡数据、程序化世界算法与自定义着色器（含 `ShaderMaterial`/`InstancedBufferAttribute`）直接移植（TS/Vite/ESM 可用 `esbuild` 编译后适配），**严禁**以“原工程版本高于 r160 / 有后处理 / 可能卡顿”为由重写简化版、删模型部件（如第一人称手臂/武器）、把 3D Feed 退化成静态海报，或手写离线二进制序列化器（如 `world.bin`）替换原程序化世界生成（不仅极易写错 `InstancedBufferAttribute`/量化编码导致全场景变色毁模，还会让包体暴涨数倍反拖慢真机冷启）。
2. **完整保留真实贴图与材质（绝不白模/黑屏/塑料感，且文字清晰）**：`.glb` 内嵌 `.webp` 必须离线转码为压缩 `.jpg`/`.png` 并保持 `baseColorTexture` 完整绑定（严禁剥离贴图变纯白模）；原版 `MeshStandardMaterial`/`MeshPhysicalMaterial`/自定义 `ShaderMaterial` 与光照原样保留，**严禁编写 `material-lite` 批量替换为 `MeshPhongMaterial` 或清除 `customDepthMaterial`**；只有单张贴图实测极大（如 `> 2048` 或导致包体超限）时才按需离线压缩，不无条件降分；UI 文字与 HUD 叠层始终保持清晰绘制。
3. **拆出 `scenes/feed.js`（竖屏、仅点按、立即可玩）与 `scenes/detail.js`（完整玩法）**，共享同一块主 WebGL 画布（严禁对主画布调用 `getContext('2d')`，否则报 `h5.canvas-context-conflict` / `perf.three-main-canvas-2d-mix` 锁死主画布），遵守 `safeArea`/`avoidAreas` 并使用平台侧主按钮，初始化严禁空 `try/catch` 吞错。
4. **操控与多点触控闭环硬约束（杜绝真机点不中/卡死）**：
   - 统一复用模板 `pointer-coordinates.js` 的 `pointerToCanvasUV(e, canvas)`；**按钮绘制与命中检测必须读取同一份布局矩形数组**，竖屏控件优先相对 `safeArea` 对齐。
   - **多点触控按 `pointerId` 独立映射**（摇杆、拖屏视角、油门/转向、开火/跳跃各自跟踪独立 `pointerId`）；清理 `requestPointerLock`；`pointerdown`/`pointerup` 与 `click` 严禁对同一按钮重复触发；核对方向键箭头朝向与逻辑一致（左 `<` / 右 `>`）。
5. **WebGL2 `CanvasTexture`、切页往返与防黑屏硬约束**：
   - **2D HUD 叠层（防冻结/防拉伸/防 `toDataURL` 卡顿）**：2D HUD 仅画在独立离屏 `document.createElement('canvas')` + `CanvasTexture`（优先固定像素尺寸如 `720×1560`，若动态改尺寸必先 `oldTex.dispose()` 再重建 `CanvasTexture`，且不要每帧大半径 `shadowBlur`）；**严禁使用 `hudCanvas.toDataURL()` → `Image.src` 上传 HUD**（触发 `perf.three-canvas-todataurl` 并致严重卡顿降画质）；HUD 叠层必须用 **`OrthographicCamera(-1, 1, 1, -1, 0.1, 10)` + `PlaneGeometry(2, 2)`**（严禁用 `PerspectiveCamera` 叠加 HUD 导致横向拉伸裁切）；建议规范 `material.name` 为纯字母/数字/下划线（适配层已内置 `SHADER_NAME` 清洗与 Android/iOS Krypton WebGL2 归一化）。
   - **切页往返不黑屏（`Detail → Feed → Detail` / 前后台恢复）**：`dy.onLifecycleChange(s)` 无论 `s.visible` 为真或假都先记录目标 `scene`；`s.visible` 从 `false` 回到 `true` 时**必须显式重启 `scheduleFrame()` / `requestAnimationFrame` 并立即绘制一帧**；隐藏态只暂停不销毁 `WebGLRenderer`，`pagehide` 须检查 `if (event && event.persisted) return;` 才释放；监听 `webglcontextlost` / `webglcontextrestored`。
   - **3D 相机防穿模/NaN 黑屏**：首帧渲染前先执行一次世界/角色 `update` 再摆相机；第三人称跟随相机保证最小水平安全距、限制地面与竞技场硬边界、遇 `NaN/Inf` 回退安全位姿。
6. **保留真实离线音频且必须池化（防 5 分钟内存泄漏）**：原工程有音频或合成器时离线转 44.1 kHz MP3，首次 `pointerdown` 解锁播放并接入前后台暂停/恢复；**每条音效轨必须用固定大小实例池（2–3 槽位复播 `currentTime = 0` / `seek(0)`），严禁每次触发 `new Audio()` / `createInnerAudioContext()`**（清零 `perf.audio-unpooled-new`）。

### Step 3：分层 GPU 预算与按实测调优（零画质损失优先，严禁误伤流畅场景；见 [BC-13](threejs-badcases.md#bc-13)～[BC-17](threejs-badcases.md#bc-17)）
1. **第一层：零画质损失的通用安全基线（所有项目必做）**：
   - 默认 **`renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))`**，严禁未封顶或 `≥ 2`；仅当实测持续 `< 30 FPS`（均帧 `> 33ms`）时温和单向降至不低于 `1.0`（不降到 `0.62×` 发糊，严禁反复抖动重建 RenderTarget）。
   - 关闭离屏 `WebGLRenderTarget` MSAA（`samples: 0`）；阴影贴图封顶 `≤ 1024`；切场显式 `dispose()` `depthTexture` 与旧缓冲；自定义 GLSL 阴影采样器声明 `highp`（`uniform highp sampler2DShadow`）且片段着色器声明 `precision highp float;`。
2. **第二层：仅当实测确实慢/卡时才做的最小侵入调优（无证据绝不提前砍画质）**：
   - **原版程序化世界/初始化若 `< 1.5s` 直接复用原逻辑**；仅当实测单帧构建 **`> 1.5s`** 时，在**原构建函数内部按阶段分帧 `yield`（每帧 ~6–8ms）**，先呈现首屏近景再在后台几帧内补全远景，**绝不自造离线二进制格式（`world.bin`）替换原生成算法**。
   - 仅当**实测真机/预览明显掉帧（`< 30 FPS`）或百万级三角面过载**时，按真机真实 GPU 瓶颈从低感知开销依次调优：① 先关闭大批量 `InstancedMesh` 冗余 `castShadow` 并将阴影改为 `shadowMap.autoUpdate = false` 每 `4–10` 帧更新；② 过密实时镜面/反射 Pass 降频或降分；③ 确实造成长阻塞/掉帧的同步 `PMREMGenerator.fromScene()`、`renderer.compile()`、重型多 Pass 后处理（`EffectComposer`/`UnrealBloomPass`/`SSAOPass`）或高步数体积光才延迟/轻量替代。**不卡的场景严禁无条件砍半植被、降贴图或删后处理/PBR 材质。**
3. **加载进度条门槛（按需展示，不遮挡秒开场景）**：仅当详情分包拉取、大资源解码或世界构建**真实耗时 `> 1.5s`** 且会出现黑屏等待时，切入后第 1 帧立即绘制非黑氛围背景 + 可见进度条（0%→100% + 失败可点「重试」）；本身 `< 1.5s` 秒开的场景不要在已出画的 3D 画面上强叠进度条。严禁 `await renderer.compileAsync()` 与 `HalfFloatType`/`DepthTexture` MSAA。

### Step 4：`check` 分级清零 + `--dpr 1` 快速看图对照原版
1. 运行 `douyin-interact-bridge-cli check <工程> --json` 直到 `errors == 0`（含 `h5.canvas-context-conflict`），并按以下两级处理告警：
   - **必须清零（硬故障/黑屏/泄漏类）**：`three.*`、`container.*`、`common.runtime-audio`、`compat.three-compile-async`，以及 `perf.three-uncapped-dpr`、`perf.three-main-canvas-2d-mix`、`perf.three-canvas-texture-resize`、`perf.three-canvas-todataurl`、`perf.three-msaa-render-target`、`perf.three-glsl-shadow-precision`、`perf.audio-unpooled-new`、`perf.three-lifecycle-pause-no-resume`、`perf.three-dispose-on-pagehide`。
   - **按实测取舍（性能提示类，严禁为清零而毁画质）**：`perf.three-postprocessing-chain`、`perf.three-sync-pmrem`、`perf.three-sync-compile`、`perf.three-large-shadow-map`、`perf.three-canvas-texture-mipmap` 等；流畅不阻塞的场景保留原版效果即可，**绝不要为了把这类提示告警压成 0 而删除原版光影/着色器或改写离线二进制**。
2. 编写贴合本作品真实交互的 `actions.json`（放在工程外如 `verification/actions.json`，覆盖「Feed 点按 → 切入详情 → 核心操控 `region_change` 校验 → 切回 Feed 恢复」），调试阶段用 `--dpr 1` 快速自检并输出截图证据（失败时直接读报错 JSON 的 `observed` 与失败截图校准热区，最多 3 轮）：
   ```bash
   bash <skill 绝对路径>/scripts/web-preview.sh selftest <工程> --scene feed --dpr 1 --actions <工程外目录>/actions.json --evidence <工程外目录>/feed-shots
   bash <skill 绝对路径>/scripts/web-preview.sh selftest <工程> --scene detail --dpr 1 --evidence <工程外目录>/detail-shots
   ```
3. **视觉保真硬门禁（亲自读取截图并与 `orig.png` 逐项比对）**：绝不盲信 JSON `ok: true`，必须亲自读取 Feed/Detail 截图并对照 `orig.png` 核对：**主色调与光影氛围一致、3D 建筑/地形/植被/骨骼人物与第一人称手部完整无缺失（非白模、无错色块、无塑料感）、文字不乱码、按钮不拉伸不遮挡、操控反馈符合预期**。若发现画面色彩或 3D 主体明显走样，必须立即定位并优先回退到原源码逻辑，**严禁残留调试着色器代码或带着走样画面强行打包**。

### Step 5：先出保底 ZIP + 双 DPR 同包终验
1. 确认临时脚本与截图均在打包目录外，执行 `douyin-interact-bridge-cli pack <工程> --out <目标ZIP> --json`。
2. **必跑终包双 DPR 终验（不可跳过）**：即便 Step 4 仅用 `--dpr 1` 已快速通过，对最终 ZIP 仍须执行至少 1 次完整双 DPR 终验：`web-preview.sh selftest <目标ZIP> --scene feed --dpr both --actions <工程外目录>/actions.json --evidence <工程外目录>/zip-feed` 与 `--scene detail --dpr 1 --evidence <工程外目录>/zip-detail`，确认 `dpr_layout_mismatch: false` 且终包截图清晰、与原版一致。
