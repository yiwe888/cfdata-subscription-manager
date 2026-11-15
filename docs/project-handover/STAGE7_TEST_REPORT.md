# EdgeTunnel Manager — Docker Edition：阶段7/7B隔离验收

当前结论：阶段7B已解除TLS夹具阻塞；保留下列真实历史记录，不将旧失败解释为当前未修复。完整HTTP自动发布、真实节点链路、长期任务等未测边界仍有效。

记录日期：2026-11-15。基准76f792199e6fb83230236337635ee14f4493cf27；修复提交6e1de30。本报告只描述独立测试环境，未升级生产。PR #1保持Draft。

## 环境与构建
- 独立WSL2发行版EdgeTunnel-Stage7，Ubuntu 24.04.5 LTS，Linux AMD64；Docker 29.1.3、Compose 2.40.3。
- 固定Node v22.23.4、CFData v1.8.5、Mihomo v1.19.33；锁文件deployment/dependencies.lock.json中的下载及SHA256校验通过，无版本回退。
- 固定基础镜像：node:22.23.4-bookworm-slim@sha256:aaa4b5baf1ecff3b283486bb1f90405cdda225a3e6f79660d2c559fa510a7292。
- 基准及修复后Docker构建均成功；修复后本地镜像ID：sha256:a020bde1f8a5175f040f091e58fbb892be6b480d25d83b34b20ee2009acd57c5。
- 修复后平台manifest：sha256:3cae9dbe5c6dd0774d3073598576e42ecad97f118dd8cce5b8d42513f9bb8248。镜像未发布到registry，本地ID不冒充公开镜像digest。
- 独立Compose项目etm-stage7；仅127.0.0.1:33101；命名卷etm-stage7_manager-data。节点/凭据均为虚构测试数据。

## 阶段7原始验收矩阵（TLS项已由下方7B更新）
| 范围 | 结果 | 证据及边界 |
|---|---|---|
| 7A构建/依赖 | 通过 | 两次构建日志、镜像架构及锁定依赖检查 |
| 空卷启动、setup-key、首次初始化 | 通过 | 实际Chrome初始化；成功后一次性文件移除 |
| 密码存储 | 通过 | 独立盐和密码哈希，认证文件0600，不含明文密码字段 |
| 登录/失败限制/退出 | 通过 | 实际浏览器与API；失败429，退出旧会话401 |
| CSRF/来源校验 | 通过 | 缺少CSRF或错误Origin拒绝403 |
| 匿名管理访问 | 通过 | admin、native/source、native/login、admin/config.json、local/download、local/cfdata/status均401 |
| 默认localhost/LAN初始化门槛 | 通过 | 绑定127.0.0.1；未初始化LAN测试容器退出1 |
| 非root及自定义UID/GID | 通过 | 服务1000:1000；独立空卷12001:12002启动通过 |
| 文件系统 | 通过 | 根目录只读、data/tmp可写；未授权权限未放宽 |
| 重启/命名卷恢复 | 通过 | 管理员登录、节点、订阅令牌、CFData设置保留；旧会话失效 |
| 原管理页面/配置读写 | 通过（限定范围） | 浏览器节点保存、API配置及ADD.txt保存；不代表全部上游页面功能 |
| CFData页面 | 修复后通过 | 浏览器配置保存、无页面脚本错误 |
| CFData真实二进制 | 通过（限定范围） | v1.8.5；network none容器中本地HTTP候选扫描/下载导出1条CSV，TLS=false |
| Mihomo真实二进制 | 通过 | v1.19.33配置检查、真实启动、控制接口版本响应；Clash导出通过其配置校验 |
| VMess订阅 | 通过 | Raw三条、Base64一致、Clash可解析；未连接代理节点 |
| VLESS订阅 | 通过 | 导入、Raw、Clash、Sing-box输出；未连接代理节点 |
| VMess Sing-box | 支持边界 | 返回422，当前已有不支持路径；不宣称兼容 |
| 订阅权限隔离 | 通过 | 无token拒绝，订阅token不能管理；输出不含本次内部会话/管理员凭据 |
| 撤销/轮换/旧链接迁移 | 通过 | 显式旧token兼容，撤销后当前和旧别名失效，新token生效 |
| Worker适配 | 范围未扩大 | 原Worker未改；Node不是Cloudflare代理数据平面，未部署Worker |
| 真实调度TLS→发布→回退 | 未通过补充验收 | TLS本地候选未发现有效IP，count=0；无发布/回退成功证据 |
| 调度失败保护 | 通过该失败路径 | 无合格结果时保留原订阅；历史阶段的5项隔离调度回归仍仅代表该范围 |
| 长期定时/真实节点链路 | 未执行 | 不连接生产节点，不改变生产03:00任务 |

## 发现及修复
CFData HTML使用隐式head；旧edge-server仅向显式head插入认证桥接，导致页面保存缺少CSRF而失败。6e1de30增加auth.mjs的injectManagementBridge，edge-server统一调用，security-local.test.mjs增加隐式head页面回归。未削弱CSRF、未修改原Worker。Windows定向测试2/2及容器Node22.23.4测试2/2通过；修复后浏览器CFData保存通过。

文档读取setup-key命令改为显式数据所属用户。容器权限保持不变。

## 阶段7当时的未解决项（第1项已由7B关闭）
1. 本地TLS夹具未产生有效候选：原因尚未定位，不能认定是平台故障或原CFData缺陷，也不能用HTTP直测代替TLS调度验收。下次先核对夹具证书有效期、CFData探测行为及响应格式，再验证同一轮预览、发布、历史和回退。
2. CFData即使跳过地区检查仍尝试下载位置/更新等资料；隔离网络阻断时有警告。需要记录真实部署的外部依赖，不更改其测速机制。
3. 浏览器外部资源被隔离阻断；外部转换服务、所有客户端实际导入、Worker数据平面、生产迁移、长期自动成功闭环未通过本次验收。
4. 许可证、历史ZIP原示例来源、生产源码一致性仍待核查；未宣称历史秘密已清理。

可以进入剩余验收问题修复和许可证准备，不能标记阶段7全量通过，不能据此合并、公开或发行。

## 证据保存
工作区outputs/stage7-evidence保存构建完整日志、浏览器结果、33项重启后API断言、权限、Linux回归、二进制执行和TLS失败记录；证据清单及SHA256另存于该目录。WSL原始记录位于/opt/etm-stage7/evidence。临时测试密码、setup-key、私钥及测试数据不纳入Git或交接ZIP。
测试容器收尾停止，命名卷与日志保留；不执行down -v、prune或删除发行版。没有运行test-live.mjs、integrate.mjs，没有修改生产、OpenClash或Cloudflare。

## 阶段7B：TLS夹具定位及闭环验收（2026-11-15）
基准769ad2803cccc6c0e6f10ac7b50fc8934d6c3873，复用修复后镜像；本次仅新增隔离测试夹具与文档，无生产业务代码改动。下列结果覆盖上文TLS闭环未通过状态，历史失败记录保留。

### 根因与修复
- 核对CFData v1.8.5官方源码combined_refactor/tasks_nsb.go和ca.go：非标TLS扫描连接候选IP，但证书ServerName固定speed.cloudflare.com；使用系统CA池验证。Trace要求2xx且响应有colo字段。下载测速另按自定义测速URL的hostname验证。
- 旧证书SAN只有127.0.0.1和localhost，无法匹配扫描SNI；旧HTTPS处理器所有路径均返回下载数据，缺少Trace字段。这两项使旧夹具不能通过真实扫描，不是已确认的CFData缺陷。
- 旧证书有效期2026-11-11 17:00:57 UTC至11-12 17:00:57 UTC，恢复任务时已过期；过期不能解释11月11日原失败，但也必须修复才能复测。
- 新30天自签测试信任锚含speed.cloudflare.com/localhost/127.0.0.1 SAN；openssl链及hostname校验通过。仅通过测试容器SSL_CERT_FILE信任，系统/生产信任库不变；没有关闭TLS验证。该夹具没有中间CA，自签证书自身为本地信任锚，不宣称公网可信。
- HTTPS /cdn-cgi/trace返回ip/colo/loc等文本，下载路径返回1MiB数据。实际观察到扫描SNI=speed.cloudflare.com。
- 首次修正后TLS已产生1条结果，但19443端口使订阅导出400；改用平台已允许的8443。未放宽端口规则。

### 实测结果
| 检查 | 结果 |
|---|---|
| 真实CFData v1.8.5 TLS扫描和下载 | 通过：1条，记录0ms（本机显示精度）、247.23MB/s；阈值200ms、10MB/s |
| 预览 | 通过：产生合格结果且原订阅完全未变 |
| 发布与订阅 | 通过：真实native模块的VMess订阅解码为127.0.0.1:8443，与旧192.0.2.10:443不同 |
| 历史持久化 | 通过：history.json记录已发布、count=1、publishedAt |
| Mihomo v1.19.33 | 通过：加载本轮生成Clash配置并启动，版本接口确认；MATCH,REJECT禁止代理流量 |
| 下一轮失败 | 通过：候选改为无监听端口，真实扫描count=0、失败历史保存，自动发布不覆盖订阅 |
| 回退 | 通过：恢复为发布前订阅，逐字节相同 |
| 测试进程 | 退出0；7项明确断言通过 |

测试位于独立etm-stage7b-data命名卷、network none、非root、只读根文件系统容器。使用真实scheduler及native订阅模块，由夹具回调连接发布；没有mock CFData执行或订阅生成。本次没有重复认证/HTTP路由测试，也没有宣称测试了edge-server完整HTTP端到端链路。Mihomo加载生成配置但不连接虚构代理节点。

复现夹具：deployment/tests/stage7b-tls-fixture.mjs。仅显式在隔离容器执行，需要/app镜像源码/固定二进制、独立/data、只读/test-key.pem和/test-cert.pem、SSL_CERT_FILE=/test-cert.pem；不得在生产或普通测试发现流程中直接执行。每次复测用新独立卷，保留旧证据。凭据、证书私钥及运行节点数据不提交。

证据：工作区outputs/stage7-evidence/7b中的result.json、success.log、failure.log、mihomo.log、certificate-info.txt。原始失败日志保留于WSL evidence/7b-loop.log和scheduler-tls.json。未重复阶段7已通过测试。

结论：阶段7B指定模块级真实TLS→预览→发布→历史→失败保护→回退闭环通过。数值是环回测试，不代表家庭宽带性能；真实节点连通、长期无人值守、全部客户端/Worker数据平面未测试。允许进入下一阶段评估，但许可证、历史ZIP审查等发行门槛仍在；PR保持Draft，不合并、不发布。
