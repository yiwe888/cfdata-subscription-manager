# CFData 定时优选整合 — 项目记录

## 用户确认范围
- 部署在 10.10.10.141 的 Docker；管理入口继续为 3101/admin。
- OpenClash 的配置、订阅计划、代理规则均不修改。
- 使用原版 PoemMisty/CFData-WEB v1.8.5，保留原扫描、测速机制。
- 用户维护候选 URL；每轮获取最新名单。筛选延迟和下载速度，不降低门槛凑数。
- 系统负责定时运行、结果写入现有 ADD.txt、历史和回退。现有订阅令牌保持不变。
- 后续考虑 GitHub 开源，本次不发布代码到外部。

## 环境与备份
- iStoreOS x86_64，1 核、约 1 GB 内存；现有 Node 22 Alpine 容器。
- 正式目录 /opt/edgetunnel-local；数据 /opt/edgetunnel-local/data。
- 完整部署前备份 /opt/integration-backups/edgetunnel-before-cfdata-20261108.tgz。
- 备份亦已下载至本目录，包含私人数据，禁止入 Git。
- 旧镜像 edgetunnel-local-rollback:20261108。不得删除或 prune。
- 还原脚本 /opt/integration-backups/rollback.sh；先停新容器、另存现状，再恢复旧程序数据和镜像。
- 还原执行：sh /opt/integration-backups/rollback.sh

## 代码设计
- src/cfdata-scheduler.mjs：配置、北京时间每日调度、进程管理、CSV 筛选、历史。
- src/cfdata.html：后台配置及任务状态。
- edge-server.mjs：集成 API；通过现有 KV 原子写入 ADD.txt。
- edge-banner.html：现有后台新增入口。
- 同一时间仅一个任务，和旧平台检测互斥；失败保留已发布结果。
- 候选源 IPv4 下载最多重试 3 次，每次 45 秒、最多 5 MB；可选原版资料下载代理。
- 资料下载代理仅作用于 CFData 管理面，原版扫描和测速仍直接连接；不能绕过上游路由的透明代理，须检查部署路径。
- 新版本默认定时关闭，03:00 是待选时间；用户可保存参数后启用。
- 最多保留 500 个，扫描并发 1–100，测速并发 1–5；初始 30/1。
- 最高延迟 200ms、最低速度 10 MB/s 是根据用户当前截图的起始配置。
- 没有新增完整自建节点二次测速，遵循用户保留 CFData 测速机制的要求。
- sourceURL/config/历史只保存在私有 data 目录，不打包到开源模板。

## 第三方与将来开源
- 原版二进制 SHA256 d6630cf750587cb70b9767d78a4392da4dc5a5ed3ae2fdc40659a003f66447de。
- 来源 https://github.com/PoemMisty/CFData-WEB/releases/tag/v1.8.5。
- 对应源码 combined_refactor/，不是仓库根目录中的旧 cfdata.go。
- 保留 CFDATA-LICENSE，原平台 LICENSE、CFNEW-LICENSE、Mihomo 声明。
- 发布前应逐项核对 GPL 及现有 CFNEW 自定义许可的兼容性、源码提供义务；不能直接宣称整个仓库是 MIT。
- 禁止上传 data、*.tgz 私有备份、节点链接、管理员凭据、订阅令牌及含这些内容的日志。
- 后续整理干净的 Docker 构建和配置示例；本次基于私有回滚镜像的部署 Dockerfile 不能直接充当公开安装包。

## 2026-11-09 部署验收
- 正式入口：http://10.10.10.141:3101/local/cfdata；原 admin 和订阅地址继续使用。
- 正式容器连续运行约 20 小时；页面和订阅 HTTP 200；订阅 SHA256 与切换前一致。
- 真实测试达到 163ms / 14.29MB/s 和 161ms / 12.99MB/s；测试实例完成发布及恢复，恢复后订阅完全一致。
- 每日任务暂未启用；界面默认北京时间 03:00，可修改后启用并保存。当前默认 200ms、10MB/s、保留200个、扫描并发30、测速并发1。
- 每次执行重新下载源；下载失败或合格数量不足保留旧结果。可先“仅测试”再发布，也可直接执行并发布。
- 源下载增加 IPv4 重试；CFData 原版测速机制未修改。
- 临时测试容器已移除；未修改 OpenClash。
- 部署前完整备份：/opt/integration-backups/edgetunnel-pre-cutover-20261108.tgz。
- 需要整体还原时在 10.10.10.141 SSH 执行：sh /opt/integration-backups/rollback.sh。该操作恢复升级前代码和数据，并先备份还原前状态。脚本语法检查通过；未在正式容器执行整机回退。
