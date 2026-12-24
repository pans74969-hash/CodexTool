# 五宝石试玩站

先运行上层目录的「导出审核网页.cmd」，再从此目录运行：

    node build.cjs
    node server.cjs

打开 http://127.0.0.1:18974/ 。构建会读取同一仓库的 nienie/index.html。标准审核包与此试玩站分开保留。

probe.cjs、watch.ps1 和 watch.vbs 仅供原 Windows 主机维护。迁移前需核对域名、程序路径、端口和隧道名称，勿在第二台电脑直接启用巡检。本机 Cloudflare 配置、凭据、任务注册和日志不入库。
