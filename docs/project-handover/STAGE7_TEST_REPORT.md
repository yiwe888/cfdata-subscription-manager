# 阶段7：Linux AMD64隔离验收

记录日期：2026-11-15。基准76f792199e6fb83230236337635ee14f4493cf27；修复提交6e1de30。本报告只描述独立测试环境，未升级生产。PR #1保持Draft。

## 环境与构建
- 独立WSL2发行版EdgeTunnel-Stage7，Ubuntu 24.04.5 LTS，Linux AMD64；Docker 29.1.3、Compose 2.40.3。
- 固定Node v22.23.4、CFData v1.8.5、Mihomo v1.19.33；锁文件deployment/dependencies.lock.json中的下载及SHA256校验通过，无版本回退。
- 固定基础镜像：node:22.23.4-bookworm-slim@sha256:aaa4b5baf1ecff3b283486bb1f90405cdda225a3e6f79660d2c559fa510a7292。
- 基准及修复后Docker构建均成功；修复后本地镜像ID：sha256:a020bde1f8a5175f040f091e58fbb892be6b480d25d83b34b20ee2009acd57c5。
- 修复后平台manifest：sha256:3cae9dbe5c6dd0774d3073598576e42ecad97f118dd8cce5b8d42513f9bb8248。镜像未发布到registry，本地ID不冒充公开镜像digest。
- 独立Compose项目etm-stage7；仅127.0.0.1:33101；命名卷etm-stage7_manager-data。节点/凭据均为虚构测试数据。

## 验收矩阵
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

## 未解决项与下一阶段门槛
1. 本地TLS夹具未产生有效候选：原因尚未定位，不能认定是平台故障或原CFData缺陷，也不能用HTTP直测代替TLS调度验收。下次先核对夹具证书有效期、CFData探测行为及响应格式，再验证同一轮预览、发布、历史和回退。
2. CFData即使跳过地区检查仍尝试下载位置/更新等资料；隔离网络阻断时有警告。需要记录真实部署的外部依赖，不更改其测速机制。
3. 浏览器外部资源被隔离阻断；外部转换服务、所有客户端实际导入、Worker数据平面、生产迁移、长期自动成功闭环未通过本次验收。
4. 许可证、历史ZIP原示例来源、生产源码一致性仍待核查；未宣称历史秘密已清理。

可以进入剩余验收问题修复和许可证准备，不能标记阶段7全量通过，不能据此合并、公开或发行。

## 证据保存
工作区outputs/stage7-evidence保存构建完整日志、浏览器结果、33项重启后API断言、权限、Linux回归、二进制执行和TLS失败记录；证据清单及SHA256另存于该目录。WSL原始记录位于/opt/etm-stage7/evidence。临时测试密码、setup-key、私钥及测试数据不纳入Git或交接ZIP。
测试容器收尾停止，命名卷与日志保留；不执行down -v、prune或删除发行版。没有运行test-live.mjs、integrate.mjs，没有修改生产、OpenClash或Cloudflare。
