# 版本基线

日期：2026-11-09。项目根及工作区无Git仓库，Commit ID：不可用。
本地源码快照用FILE_MANIFEST.json逐文件SHA256固定；不代表已重新核验生产镜像一致性。

排除的运行二进制（恢复依赖时核对）：

- cfdata-linux-amd64: d6630cf750587cb70b9767d78a4392da4dc5a5ed3ae2fdc40659a003f66447de
- src/local/runtime/mihomo: 6de241191ca39f9ac1cd6e3194fc9303c19055d3549c8bdb4ff1349c89173819

ZIP不含data、私有tgz备份、源测试列表、研究下载、缓存、日志、node_modules和二进制构建产物。保留必需页面资源与规则数据。原目录不删除。

脱敏差异：仅ZIP副本的src/edge-admin.html中usage.json示例URL令牌替换为YOUR_TOKEN；原源码未修改。清单SHA256对应ZIP内容。
