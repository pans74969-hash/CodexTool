# 海蓝星 · 像素宝石

## 凿开原石与切削

双击 `strike.html` 即可离线操作。点击画面或主按钮，依次完成 4 次敲击、5 刀粗切和 1 次旋转精切抛光。可点「从切削开始」跳至晶坯，也可点「自动演示」播放余下的步骤。左右两个图标用于重置和静音。

- `shatter.gif` 是从敲石到成品的动画，`cutting.gif` 从切削开始。
- `basalt.png`、`basalt-clear.png` 和 `rough.png` 分别为原石、透明背景原石和粗晶坯。

岩体用凸多面体与 23 个三维 Voronoi 单元相交生成。岩壳与晶坯通过近似深度遮挡合成。每刀沿同一平面的两个半空间分别计算余下的晶体与脱落边料，再随旋转逐组加入其余切面。`Faceting.cs` 负责晶体几何，`Program.cs` 追踪光线，`cut.mjs` 绘制切轮、切缝和碎屑并导出动画。切削路线固定，浏览器播放内嵌图集并实时合成声音。

先按下文生成 120 帧宝石，再在本目录执行以下命令。交互逻辑在 `strike-template.html`，只修改交互时仅需重新运行最后一行。

```powershell
dotnet run -c Release --no-restore -- cut
node basalt.mjs
node cut.mjs
```

## 宝石预览

`aquamarine.gif` 为 576 × 576 的循环预览，时长 4.8 秒。静帧 `aquamarine.png` 和透明静帧 `aquamarine-clear.png` 均为 768 × 768。

## 序列帧

`aquamarine-sheet.png` 只含宝石与星芒。图集尺寸为 2304 × 1920，12 列、10 行。按从左到右、从上到下的顺序读取，每格 192 × 192，无间距。固定中心锚点，以每秒 25 帧循环播放全部 120 帧。建议使用最近邻采样，关闭 mipmap 和自动裁边。

## 重新生成

在本目录用 .NET 10 SDK 和 Node.js 24 运行以下命令。无需下载第三方依赖。

```powershell
dotnet restore --configfile work-nuget.config
dotnet run -c Release --no-restore -- 120
node render.mjs 120
```

`Program.cs` 负责三维切面、光线追踪和色阶。宝石具有八重旋转对称性，每个周期绕自身转过 90°，伴随俯仰与侧倾。`render.mjs` 根据切面顶点位置添加星芒，绘制背景和地面光斑，导出预览与图集。
