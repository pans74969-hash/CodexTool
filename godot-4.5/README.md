# Godot 4.5 便携工程模板

在 Windows 10 / 11 x64 上把仓库拉取到可写的本地文件夹。以下入口都可以直接双击。首次启动从仓库内的 ZIP 校验并解压标准版编辑器，后续复用同一份。编辑和运行示例都可以离线完成。

| 想做什么 | 双击哪个文件 |
| --- | --- |
| 创建新项目 | `新建空白工程.cmd`，自动选择未使用的 `Project-1`、`Project-2` 等目录并打开编辑器 |
| 继续编辑 | 对应项目文件夹里的 `打开编辑器.cmd`，在编辑器里按 F5 运行 |
| 看示例效果 | `模板/运行项目.cmd`，点击水面让纸船移动 |
| 改示例 | `模板/打开编辑器.cmd`，打开 `main.tscn`，选中 PaperTide 节点调整航行速度 |

<img src="preview.png" width="180" alt="纸船示例的竖屏运行画面">

## 用两台电脑接着做

1. 在第一台电脑上保存并关闭项目。新建的项目和 `engine`、`模板` 同级。可以重命名项目文件夹，在 Godot 的「项目设置 → 应用 → 配置」中修改项目名称。
2. 将整个新项目文件夹提交到 Git 并推送。保留场景、脚本、素材以及 `.uid` 和 `.import` 文件。编辑器解压目录、偏好设置、导入缓存和本地运行日志已由 `.gitignore` 排除。
3. 在另一台电脑上克隆仓库或更新同一分支。双击原项目文件夹里的 `打开编辑器.cmd` 即可接着编辑。再次点击「新建空白工程」会创建另一个项目。

请保留 `godot-4.5` 下的目录层级。双击 `project.godot` 可能会启动系统关联的其他版本。自带启动器固定使用本目录的 4.5。

## 工程设置

- 空白工程只包含一个 `Node2D` 主场景和图标。示例的代码与美术独立放在 `模板/project/demo`。
- 默认使用 Compatibility 渲染、竖屏设计尺寸 720 × 1560、桌面预览 324 × 702、`canvas_items` 和 `expand` 拉伸。横屏项目可在「项目设置 → 显示 → 窗口」修改尺寸和方向。
- 仓库包含编辑、导入和本地运行所需的 Godot 标准版。Web、桌面等平台导出时需另备对应的导出模板。抖音小站的插件、场景适配和发布授权按具体项目配置。
- 如需检查本机环境，在项目文件夹中打开 PowerShell，运行 `..\engine\launch.cmd check`。它会执行无界面导入并试跑主场景 8 帧。

## 编辑器来源与恢复

[Godot 4.5-stable 官方发行版](https://github.com/godotengine/godot-builds/releases/tag/4.5-stable) 的 Windows x86_64 标准版 ZIP 随普通 Git 保存，无需 Git LFS。启动器使用 Windows 自带的 PowerShell 和 .NET。首次解压前核对 SHA-256。

```text
Godot_v4.5-stable_win64.exe.zip
303206071cb8be502cfa5b1e2b37b848c280347c03f78dcc2eb8a630857f7d10
```

遇到校验错误时，从 Git 恢复该 ZIP。若本机解压版损坏，先关闭本模板的编辑器，将 `engine/local/4.5-stable` 重命名为备份，再次启动即可重新解压。该目录中的 `_sc_` 开启[便携模式](https://docs.godotengine.org/en/4.5/tutorials/io/data_paths.html#self-contained-mode)，编辑器偏好和导出模板保存在旁边的 `editor_data`，每台电脑单独管理。

编辑器由 Godot Engine contributors 提供，随包保留 [MIT 许可](engine/LICENSE.txt) 和 [第三方声明](engine/COPYRIGHT.txt)。
