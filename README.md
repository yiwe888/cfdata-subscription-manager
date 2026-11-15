# EdgeTunnel Manager — Docker Edition

以EdgeTunnel管理与订阅平台为基础，整合CFData自动优选、测速、发布、历史及回退。作为个人长期项目备份和部署经验库，同时准备未来公开发行。仓库目前保持私有，PR #1为Draft，尚无正式发行版。

## 当前功能与边界
- 本地管理页面、管理员初始化/登录、独立订阅令牌、VLESS/VMess WS+TLS原始节点导入。
- CFData候选源下载、阈值筛选、排序、定时任务、预览、发布、失败保留旧结果和回退。
- Docker数据持久化、非root服务、只读根文件系统、健康检查和localhost默认访问。
- 当前native入口一次管理一条原始节点；不是多用户节点资产平台。Node服务不是Cloudflare Worker代理数据平面，原代理服务端由用户自行提供。

功能基线：`8dc165c2044c9151c8da51e3211dba9dc57f572d`。阶段7/7B已完成Linux AMD64隔离构建、管理认证、订阅、重启恢复及TLS模块闭环验收；真实节点链路、全部客户端及长期无人值守尚未全面验收。生产环境与该基线是否一致仍待确认。

## 部署
请按[Docker部署说明](docs/project-handover/DOCKER_DEPLOYMENT.md)操作：获取开发分支→准备Docker/Compose→复制配置模板→构建启动→管理员初始化→配置自己的节点和候选源→获取订阅。

| 环境 | 当前支持状态 |
|---|---|
| Linux AMD64 Docker | 已在WSL2 Ubuntu 24.04.5、Docker 29.1.3、Compose 2.40.3隔离验收；其他发行版未逐一验收 |
| iStoreOS / 支持Docker的OpenWrt | 目标环境；已有个人旧部署使用记录，新基线通用安装未实机验收，需AMD64与Compose及足够资源 |
| ARM64 | 暂不支持 |
| Linux原生、IPK、Windows/macOS独立版 | 当前不开发；WSL测试不等于Windows独立安装版 |

Node v22.23.4、CFData v1.8.5、Mihomo v1.19.33在Docker构建时按固定来源与散列获取，不要求用户单独安装Node；访问下载源失败会停止。没有已发布Docker镜像或一键安装脚本。

## 目录与接手
- `src/`：平台、管理页面、节点/订阅适配、CFData调度。
- 根`Dockerfile`、`docker-compose.yml`、`.env.example`：标准Docker入口。
- `deployment/dependencies.lock.json`：依赖锁；`deployment/tests/`：显式隔离夹具。
- `docs/project-handover/`：状态、架构、验收和发行阻塞。
- 原始ZIP仅作历史备份，不作推荐部署源；`rollback.sh`依赖旧私有环境，不是通用恢复命令。

先读[AGENTS.md](AGENTS.md)、[项目状态](docs/project-handover/PROJECT_STATUS.md)和[最小下一步](docs/project-handover/NEXT_STEPS.md)。禁止随意运行`test-live.mjs`、`integrate.mjs`。

公开前必须完成[发行阻塞清单](docs/project-handover/OPEN_SOURCE_CHECKLIST.md)：许可证、历史ZIP/U3来源、生产配置隔离与版本对应等尚未解决，不宣称整个仓库已脱敏或可直接公开。
