# 原生功能兼容性矩阵（阶段5）

“保留”仅表示源码/路由存在。实测列仅引用已有记录，本轮没有测试。以完整EdgeTunnel管理平台为目标，不能把Cloudflare数据平面等同于Node控制平面。

| 功能 | 保留依据 | 已实际验证 | 未验证/问题/开发需求 |
|---|---|---|---|
| 原管理页面 | edge-admin+banner+edge-server | 历史后台HTTP200及人工使用 | 上游逐功能等价、外部静态资源完整性未验证 |
| 节点配置读取 | native/source；admin/config.json注入原节点字段 | 用户已有节点套用使用记录 | 原始节点只保存单条；所有原生配置读写一致性待验收 |
| UUID/认证 | 原Worker逻辑仍在；本地env模拟与native身份 | 引擎默认UUID覆盖已静态核查 | 本地自动授权、native/login禁用认证；不能标原认证兼容通过；需独立安全初始化 |
| Worker接口 | official转发、模拟KV与request.cf | 既有管理和订阅路径有记录 | 非/admin/native等路径返回404；WebSocket/Cloudflare特有代理功能不提供本地等价实现，需明确产品支持边界 |
| 节点管理更新 | native状态原子保存；原平台配置模块 | 单节点当前工作流已使用 | 多节点资产/多用户管理未实现，不重复宣称已有 |
| 订阅生成 | /sub同步ADD到native/engine | 真实发布改变订阅、回退后完全相同 | /sub入口未校验外部凭据；需修复公开访问边界 |
| VLESS/VMess及其他协议 | importer/engine/原Worker | VMess自建流程已有实际记录 | native/source只接受VLESS/VMess WS+TLS；VLESS完整端到端及其他原协议矩阵未验收 |
| 客户端订阅格式 | engine、singbox及相关转换 | 历史使用报告及已有单元测试记录 | 各客户端/格式全量验收尚缺，不等于OpenClash生产配置已核验 |
| CFData结果导入 | scheduler→KV ADD.txt→syncPreferred | 实测2条结果写入，用户后续发布132条 | 源DNS可能失败；不等于套用节点全链路再次测速 |
| 自动发布 | scheduler publish及互斥 | 手动运行发布已验证 | 每日03:00启用；已有05:00触发但源DNS失败；长期自动成功闭环待验收 |
| 历史记录 | /data/cfdata/history.json、最近10轮 | 已读取实际成功/失败记录 | 重启、多实例/文件异常的完整恢复未验收 |
| 失败/结果回退 | 失败保留ADD、restore、rollback脚本 | DNS失败旧132条一致；结果回退精确恢复 | 整机回滚只做过静态检查；不要执行它当测试 |

## 当前结论
源码归档与局域网现有核心流程成立；“原有全部功能完整兼容、独立安装完成”尚不成立。后续先补依赖与安全边界，再隔离验收，不重新开发已存在的节点导入/转换/调度模块。

## 阶段6兼容性增量
- 原edge-worker.mjs与engine.mjs未修改；本地管理入口增加认证，不宣称Node实现Worker代理转发。
- 本地/admin/init变为POST+CSRF，桥接原页面；订阅URL使用实际origin。账号与订阅令牌管理为新增页面。
- 虚构VMess raw/Base64/Clash、匿名拒绝、令牌迁移/撤销、Node服务重启已测试；VLESS其他格式与所有UI尚未完整回归。
- 调度发布/回退5项隔离回归通过；实际新二进制联动、容器恢复与长期任务尚未验证。

## 阶段7增量（2026-11-15，覆盖上文待验收状态）
原管理页面、节点保存、配置和ADD读写、CFData页面、账户生命周期、订阅权限及令牌迁移已在Linux AMD64容器验收。隐式head认证桥接问题在6e1de30修复。VMess Raw/Base64/Clash与VLESS Raw/Clash/Sing-box通过；VMess Sing-box仍不支持。管理员、节点、令牌与CFData配置重启恢复通过。

CFData真实HTTP扫描/下载及Mihomo启动已执行；TLS调度预览→发布→回退仍未通过，不能据源码或历史回归标记该项通过。Worker数据平面、外部资源完整性、客户端实连和长期无人值守仍未验收。逐项结果见STAGE7_TEST_REPORT.md。

## 阶段7B更新

阶段7B增量：真实CFData TLS调度预览、native订阅发布、历史、失败不覆盖及回退逐字节恢复已通过；Mihomo加载该轮生成配置启动通过。范围为隔离模块集成，未重测完整HTTP认证路由、生产链路或长期任务。
