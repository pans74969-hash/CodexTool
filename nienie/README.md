# 脆皮爆浆蟹 · V3

直接打开 index.html 即可离线试玩。点一下破壳，按住局部拉开，双指对拉或沿原路揉回。松手后只部分回弹。当前只做一只大闸蟹。

## 换电脑继续开发

在 nienie 目录打开终端。安装 Node.js 20 或更高版本后，修改 src 里的文件，运行 node build.cjs 并刷新页面。构建不依赖 npm 包。index.html 是内嵌图片的生成文件，避免直接改它。提交改动时同时提交源码和重建后的 index.html。

- src/page.html、src/style.css 控制页面布局与木盘外观。
- assets/crab.png 是透明蟹图。src/game.js 中 smash 处理裂纹与碎片，fluid 绘制蟹黄，pull 和 renderWarp 负责局部拉伸与回弹，fx 控制声音与震动。
- 可选自动测试依次运行 npm ci、npx playwright-core install chromium、npm test。已安装 Edge 的 Windows 电脑可跳过下载浏览器，在 PowerShell 中先执行 $env:BROWSER_CHANNEL='msedge' 再运行 npm test。测试截图写入 test-results。

## 参考与待验证事项

- [原视频](references/crab-demo.mp4) 开头 0–4 秒展示点破蟹盖、双指对拉、把壳和浆揉回去。[抖音来源](https://www.douyin.com/video/7721174949884833393)
- [造型截图](references/crab-style.jpg) 以左上角的橙色珠光蟹和圆木盘为准。参考资料仅供内部比对，不参与构建，公开仓库前请确认分享权限。
- 当前为本地 HTML 原型，尚未提交抖音。后续优先在 iPhone 真机验证拖拽延迟、连续揉捏和震动。普通网页无法保证触发 iPhone 震动。

## 抖音小站 Skill

本项目随附 [douyin-interact-bridge-skill 1.2.0](.agents/skills/douyin-interact-bridge-skill/SKILL.md)，包含配套脚本、参考资料及调试工具。换电脑后用 Codex 打开 nienie 目录。如果未自动识别，可要求 Codex 直接读取上面的 SKILL.md。

本地试玩和构建无需安装抖音工具。要在新设备上校验、预览或投稿，请按照[抖音官方安装指南](https://creator.douyin.com/doubridge/interact_bridge_cli/install.md)安装 CLI、登录并核验资格。仓库里的 Skill 是固定版本，更新全局安装不会同步更新此目录。