# EdgeTunnel Manager — Docker Edition：技术设计

## 保留的集成架构
EdgeTunnel提供基础管理/配置/订阅适配，CFData负责自动优选，Node与Docker统一管理入口、调度、存储与历史。不是两个独立测速服务，也不替代用户的代理节点服务端。

候选URL/文件/官方来源 → CFData原版CLI → CSV阈值过滤/去重/排序 → 按原IP/端口套用自建节点 → 独立Mihomo真实代理连通性校验 → 通过项写入KV ADD.txt → native订阅输出。预览也执行代理校验，手动发布预览时重新验证；失败或通过数量不足保留旧列表。回退是显式恢复历史发布前列表，不伪称重新验证。最多保留500地址。测速结果只代表执行机器的网络路径，CFData吞吐量不等于原始节点的代理吞吐量。

## 模块索引（相对根目录）
| 路径 | 职责 |
|---|---|
| src/edge-server.mjs | HTTP入口、权限门禁、KV、原平台接口适配、调度API；已移除旧3100隐式导入 |
| src/auth.mjs | 首次初始化、密码哈希、会话、CSRF及管理页面桥接 |
| src/edge-worker.mjs、src/edge-admin.html | 保留原平台源码和页面；Node并不实现Cloudflare数据平面 |
| src/native.mjs、src/native-bridge.js、src/engine.mjs | 原节点配置、优选地址套用、订阅格式与独立令牌 |
| src/cfdata-scheduler.mjs、src/cfdata.html | 参数、上海时区计划、CLI、预览/发布/历史/回退 |
| src/candidate-proxy-check.mjs | 候选逐一套用原节点、保持端口、独立Mihomo验证、通过项与脱敏结果汇总 |
| src/local/app/ | 导入、转换及检测依赖模块，不是已退役的独立入口工坊服务 |
| Dockerfile、docker-compose.yml、.env.example | 标准构建、运行、配置入口 |
| deployment/dependencies.lock.json | 固定依赖来源、版本、架构与散列 |
| deployment/tests/stage7b-tls-fixture.mjs | 显式隔离TLS模块闭环夹具，不能在生产直接运行 |

## 数据与信任边界
/data命名卷存放管理员状态、native.json、KV和cfdata配置/历史；不进入源码包。会话只在内存，重启后重新登录。管理员、内部适配身份与订阅令牌分离；订阅URL允许客户端获取节点信息，但不授予管理权限。

服务以非root运行，默认仅宿主localhost可访问；先完成管理员初始化才允许显式开放LAN。容器根只读，/tmp临时，/data持久化。下载源及资料可配置管理代理；不能据此推断测速未经过上游透明代理。

Node v22.23.4（Debian bookworm-slim固定镜像）、CFData v1.8.5、Mihomo v1.19.33仅Linux AMD64。构建下载并校验SHA256；二进制不纳入源码Git，许可证/NOTICE与再分发义务仍需审查。默认资源限制见Compose，不视作已验收的最低硬件要求。

## 验证边界
阶段7/7B验证的是隔离Docker及真实模块闭环。完整HTTP自动发布、真实节点连接、所有上游功能及长期任务尚未全面验证。native入口当前仅一条VLESS/VMess WS+TLS原节点。升级/备份/恢复见DOCKER_DEPLOYMENT.md；旧rollback.sh依赖私人部署，不能用作通用恢复工具。

## 2026-11-20 当前iStoreOS部署层

以docs/ISTOREOS.md为当前设备操作入口：host网络、每项目独立命名卷和端口、默认认证/明确免登录、多Origin白名单。CFData仍使用原引擎，来源分支映射official/nsb参数，speedURL保持原版路径。上传保存后清理旧文件，发布/回退仍操作现有订阅列表。增加ARM锁与Dockerfile仅服务现有ARM设备，不宣称所有ARM发行版支持。
