# 宝石工坊抖音小站构建

在 PixelGems 目录中使用 PowerShell。需要抖音小站 CLI 和 Skill 1.3.0、Godot 4.5、Python 3.10+ 和 Node。将 GODOT_BIN 指向本机 Godot 控制台程序。每次使用新的输出目录。

```powershell
douyin-interact-bridge-cli auth status --require-access --json
douyin-interact-bridge-cli template ../gem-reference --engine canvas --json
python -X utf8 douyin/build.py project ../gem-reference ../gem-mobile
douyin-interact-bridge-cli check ../gem-mobile-src --json
douyin-interact-bridge-cli check ../gem-mobile --json
node douyin/test.cjs ../gem-mobile
& $env:GODOT_BIN --headless --path ../gem-mobile-src --script "$PWD/douyin/test.gd" --quit-after 30
douyin-interact-bridge-cli pack ../gem-mobile --out ../PixelGems-douyin.zip --json
```

原工程保留 Web 入口。脚本在副本中使用 christmas.tscn 完整工坊，共享推荐流与详情页进度。game.js 使用 CLI 注入的 dy 和模板提供的安全区、云档辅助函数。导出脚本仅在内存中修正 1.3.0 单包模式 validation 未初始化的问题。升级后需复核模板和源码替换位置。

本地模拟测试不能验证宿主。上传草稿后请在 iOS 和 Android 上检查冷启动 WebGL2、中文、避让区、切页和后台恢复、声音及跨设备收藏。云档受 SDK 500 KB 限制。未加入上传或投稿命令。
