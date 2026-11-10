# 安全及部署环境审计（阶段5）

仅静态分析已有文件和历史记录；未连接生产、未攻击验证、未运行测试。风险按未来通用/公开部署评估，不认定已经发生入侵。

## 安全发现
| 级别 | 位置 | 已确认行为与风险 | 后续处理 |
|---|---|---|---|
| 高（网络可达时） | edge-server official、native/source、native/login | official自动构造原Worker授权Cookie；native登录声明authentication disabled，原节点读取/更新路由无身份认证。原始授权被本地可信网络设计替代 | 增加统一管理认证/会话和初始化；管理与订阅读权限分离 |
| 高（网络可达时） | edge-server /sub、/local/download、/admin/config.json | /sub直接构造带有效内部token的native订阅路径，没有校验调用者token；配置接口可返回原节点信息 | 外部订阅必须校验独立凭据；下载/配置仅管理权限。当前不应公网暴露 |
| 中高 | 同源写检查及sourceURL下载 | 无Origin请求可进入；同源检查不是认证。候选源HTTP/HTTPS与重定向未限制私有/本机地址，可能成为服务端请求入口 | 认证后仍需URL/重定向目的地策略；不破坏合法候选源需求 |
| 中 | /local/cfdata/status、CLI stdout/stderr日志 | status返回配置，managementProxy允许含凭据URL；原样收集CLI输出，可能带地址/错误中的敏感参数。未发现已泄露事实 | 脱敏配置与日志，控制读取权限，避免持久化输出凭据 |
| 阻塞公开审查 | 历史ZIP/U3 | 当前HTML示例已脱敏，但原ZIP及Git历史含原值；来源及有效性未确认 | 不宣称真实凭据或已清理；公开前核实并另行授权处理历史，不自行重写 |

没有发现本轮新增真实节点数据；Docker模板仅COPY src和许可证，未COPY私有data。缺.dockerignore仍会让不必要文件进入构建上下文，应增加精确排除。现有固定占位标识不应当成新用户独立凭据使用。

## 通用部署环境
| 项目 | 静态结果 | 状态 |
|---|---|---|
| 旧3100地址 | importSource在无节点时尝试10.10.10.141:3100/native/source | 需取消默认跨环境导入或明确可选迁移 |
| 私有IP/固定域名 | 模板/文档与源码含旧环境位置；上游静态站和默认BestCF属于外部服务依赖，不能统一视作秘密删除 | 定向参数化与来源分类待开发 |
| 私人配置 | native初次创建空节点及随机订阅token；数据未归档 | 不依赖真实节点即可初始化，但迁移逻辑存在隐式旧环境依赖 |
| Compose路径 | 文件在deployment；context: .、./data按项目目录解析；默认从该文件启动可能无法找到src及嵌套Dockerfile | 必须统一根目录用法或修正模板相对路径；未构建验收 |
| 非root/持久化 | 镜像USER node，/data chown；bind mount会遮蔽镜像目录，宿主目录权限仍需初始化 | UID/GID/目录创建方案待验证 |
| 重启恢复 | native/config/history从磁盘读取；进程任务不会随历史恢复；下次计划重新计算 | 数据恢复逻辑存在，尚未验收完整重启流程/漏跑策略 |
| LAN访问 | Node默认127.0.0.1；Docker ENV 0.0.0.0，模板宿主仅127.0.0.1映射 | 默认限制外部访问；用户需显式LAN绑定并设置认证，不等于容器内无暴露 |
| 健康检查 | compose/Dockerfile无HEALTHCHECK；旧server有/health不证明edge-server入口提供同一路由 | 统一就绪/依赖诊断尚缺 |
| 首次安装 | 空数据可初始化代码存在；二进制缺失、权限、认证引导未闭环 | 尚非通用独立安装包 |

## 阶段6建议改动位置（未执行）
- deployment模板及新增依赖锁/构建脚本、.dockerignore：路径、架构、校验、非root目录。
- src/edge-server.mjs、native.mjs及管理桥接：管理鉴权、订阅权限、移除隐式3100迁移、健康检查。
- cfdata-scheduler.mjs及cfdata.html：状态脱敏、日志脱敏、源失败延迟补试和未测速状态（独立明确需求）。
- 文档：默认配置与生产配置彻底分离，原功能兼容矩阵与明确支持边界。
不可因通用部署工作直接重写原Worker或拆散已有集成。
