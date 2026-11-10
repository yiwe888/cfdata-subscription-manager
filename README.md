# EdgeTunnel Manager — Integrated Edition

产品定位：EdgeTunnel + CFData 自建节点管理与自动优选订阅平台。EdgeTunnel是基础管理与订阅平台；CFData是新增自动优选模块；Node本地服务及Docker承担统一入口、调度和持久化。保留并扩展EdgeTunnel能力，不用CFData取代原平台。

## 当前状态
Docker集成及手动测速、发布、结果回退已完成。北京时间每日03:00任务已启用，仍需无人值守长期验收；生产环境与本地源码一致性待确认。
本仓库现已展开源码，原始 `cfdata-project-handover-20261109.zip` 保留为历史备份。尚不是通用安装发行版，许可证审查未完成，仓库保持私有。

## 现有服务使用
内网管理：`http://10.10.10.141:3101/admin`；优选：`http://10.10.10.141:3101/local/cfdata`。
设置候选源和质量阈值，可仅测试后发布，也可执行并发布。失败保留旧列表。OpenClash由用户管理。
当前记录：200ms、10MB/s、保留100个、扫描并发30、测速并发5；仅是已知部署状态，不代表新部署默认配置。

## 目录
- `src/`：本地平台、管理界面、调度、节点与订阅适配。
- `src/test/`、`test-cfdata.mjs`：现有测试。
- `test-live.mjs`：会写入指定环境的验收脚本，禁止随意运行。
- `deployment/`：Docker配置模板，尚未干净环境构建验收。
- `docs/project-handover/`：状态、技术设计、历史、下一步和快照清单。
- `rollback.sh`：依赖原部署备份/旧镜像的恢复脚本，不是通用安装脚本。

## 接手与部署边界
先读 `AGENTS.md`，再读 [项目状态](docs/project-handover/PROJECT_STATUS.md) 和 [下一步](docs/project-handover/NEXT_STEPS.md)。
依赖Node22、CFData-WEB v1.8.5及Mihomo。未包含运行二进制、CFData完整上游源码或私有data；版本/路径见 [技术设计](docs/project-handover/TECHNICAL_DESIGN.md)。不能仅克隆仓库就宣称可直接部署。

## 历史
2026-11-10首次提交为ZIP与交接文档归档；本次通过独立分支展开，保留原ZIP和历史记录，不修改生产服务。

**安全阻塞：本次源码展开有缺项**，硬编码UUID来源待确认的文件暂未提交，详见 `docs/project-handover/SECURITY_REVIEW.md`。优先核实这些值再补齐；当前不可视为完整可构建源码。原ZIP保留不等于完成安全审计。

第二阶段更新：engine.mjs与7个测试文件已完成定向静态核查并补齐；当前只暂缓src/edge-admin.html。上文多文件缺项为前阶段历史状态。原ZIP仍含U3，不宣称全库已脱敏。

第三阶段更新：edge-admin.html静态示例已改用example.invalid和无效UUID占位符，前述暂缓源码现已补齐；原ZIP及历史仍含原示例，其来源/有效性未确认，不宣称历史已清理。后续公开前优先核查历史归档。未进行生产部署或运行测试。

## 完整平台部署目标
其他设备部署应包含原管理页面、节点配置、订阅与转换、CFData优选、定时发布、历史回退和持久化。现有架构保持不变；单服务下已有/admin和/local/cfdata两个页面。统一产品导航和原生功能完整兼容尚需验收，不能宣称已经完成。详见 [完整平台部署评估](docs/project-handover/DEPLOYMENT_PLAN.md)。仓库名称暂不改，产品名为暂定名称。

## 阶段6开发版本
新增管理员首次初始化、会话/CSRF、独立订阅令牌和固定依赖Docker模板。详见[安全实现](docs/project-handover/SECURITY_IMPLEMENTATION.md)、[依赖锁](docs/project-handover/DEPENDENCY_LOCK.md)、[部署基础](docs/project-handover/DOCKER_DEPLOYMENT.md)、[测试记录](docs/project-handover/STAGE6_TEST_REPORT.md)。
这是尚未Docker验收的开发分支，未升级现有服务；生产旧订阅不能未经迁移确认直接切换。上文早期源码缺项已在阶段3补齐，历史记录保留。
