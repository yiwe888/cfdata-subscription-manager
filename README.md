# EdgeTunnel Manager — Docker Edition

私人固定部署候选版 **v0.1.0-rc1**：[新服务器安装说明与验证边界](docs/INSTALL_RC1.md)。不代表公开发行；按固定标签安装，不跟随开发分支自动升级。

以 EdgeTunnel 为基础，整合 CFData 原版优选、测速、节点套用、订阅、定时发布和回退。当前专注 **iStoreOS 软路由上的 Docker**，覆盖现有家庭分机与公司 OpenClash 同机环境，不扩展其他安装形态。

**开始部署：[iStoreOS 安装与维护](docs/ISTOREOS.md)**。从当前开发分支获取源码，复制配置模板，运行 `sh deployment/istoreos.sh`。构建会下载并校验固定依赖；不需要作者的节点、配置、旧镜像或备份。不包含已发布镜像，私有仓库仍需访问权限。

**当前是可试装的开发版：** AMD64空白安装、初始化及重启恢复已验证；ARM干净安装、UI视觉验收和真正的一键OTA尚未完成。后台的“检查更新”仅验证签名清单，不执行升级。见[最新安装验收记录](docs/project-handover/INSTALL_READINESS_20261121.md)。

近期飞牛部署与全量扫描补丁归档见 [现场记录](docs/project-handover/FNOS_REVIEW_20261207.md)。该补丁尚未纳入默认构建，晚间速度稳定性仍待新旧环境对照验证。

## 已整合

- EdgeTunnel原管理页面、VLESS/VMess WS+TLS节点、独立订阅Token；原Worker模块保留。
- CFData官方优选、网络URL、TXT/CSV文件；识别IP:端口#备注，上传仅保留最后成功的一份。
- 原版测速源：自动、Cloudflare、CM提供、移动专属及自定义。保留原版测速机制和用户阈值。
- 发布前真实代理校验：测速达标地址保留原端口，套用自建节点后由独立Mihomo检测；通过才发布，数量不足保留旧订阅。参见[两层校验说明](docs/project-handover/PROXY_VALIDATION.md)。
- 预览、发布、历史回退、北京时间定时、失败保留旧订阅。
- DDNSTO精确域名白名单；默认管理员认证，可明确启用免登录模式（可访问者即有管理权）。
- 多实例独立端口和数据卷；需要手动错开测速，不修改OpenClash。

## 支持与限制

| 环境/能力 | 证据 |
|---|---|
| 家庭iStoreOS x86、公司iStoreOS ARM64 | 已有现场运行与功能更新记录；用户反馈公司指定原版测速源后效果改善，仍待长期验证 |
| 干净源码AMD64构建与新模板首次启动 | 本次在独立WSL Docker通过；默认初始化、显式免登录LAN、新实例独立卷通过 |
| ARM64新构建模板 | 已加入当前设备依赖锁、架构与SHA校验；全新ARM构建尚未验证，不等于其他ARM设备均可用 |
| OpenClash同机直连 | 需要核对实际防火墙/DNS/路由；host网络和PGID不能自动保证直连 |
| Node管理服务 | 不是Cloudflare Worker代理服务器，需用户提供自己的节点；一次一条原节点，更多地区用独立实例 |

仓库保持私有，PR #1保持Draft，不自动合并、不发Release。历史ZIP、许可证与再分发审查尚未完成，不能宣称已经可公开发行。

## 文档

- [安装、首次初始化、DDNSTO、多实例、升级恢复](docs/ISTOREOS.md)
- [这几天的现场问题与解决记录](docs/project-handover/ISTOREOS_FIELD_NOTES.md)
- [本次验证与未验证事项](docs/project-handover/ISTOREOS_VALIDATION.md)
- [当前状态](docs/project-handover/PROJECT_STATUS.md) / [下一步](docs/project-handover/NEXT_STEPS.md)
- [历史AMD64部署说明](docs/project-handover/DOCKER_DEPLOYMENT.md) / [历史阶段7验收](docs/project-handover/STAGE7_TEST_REPORT.md)

Node v22.23.4、CFData v1.8.5、Mihomo v1.19.33固定，不使用latest回退。个人数据、节点UUID、订阅Token、环境文件及私有镜像不入库。不要运行旧`test-live.mjs`、`integrate.mjs`或依赖私有目录的旧回滚脚本来安装新实例。
