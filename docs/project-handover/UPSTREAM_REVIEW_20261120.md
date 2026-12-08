# cmliu/edgetunnel 更新对比（2026-11-20）

## 核查范围与版本

- 本项目GitHub基准：61ce51bb13677e0d52d16bb24167d5ba3ff91c88。
- 本地适配worker版本常量：2026-10-08 22:23:27。该模块包含Node适配，不能直接覆盖为Cloudflare原脚本；准确继承提交仍不以版本号 alone 认定。
- 本次核实上游main：5b2aaf0daf7fa1b126170877f64dd8d2e34c2746（2026-11-12合并）；代码版本2026-11-10 23:26:46。
- 版本对应比较起点：a8ab11125ece9bc27983f609a6359be81b21050c（2026-10-09合并、包含10月8日版本）。比较此起点到上述main只有_worker.js和CHANGELOG变化，合计22行新增、1行删除。
- 这是指定上游仓库的比较；其外部托管EDT-Pages前端未在本次逐版本审计，不能据此宣称所有上游UI差异已覆盖。

[固定提交对比](https://github.com/cmliu/edgetunnel/compare/a8ab11125ece9bc27983f609a6359be81b21050c...5b2aaf0daf7fa1b126170877f64dd8d2e34c2746)

## 真实变化与采用意见

| 内容 | 代码证据 | 对当前平台的意义 | 决定 |
|---|---|---|---|
| XHTTP连接复用xmux | 获取传输协议配置在启用时将xmux写入XHTTP extra；配置读取增加默认值和旧配置补齐 | 当前native原节点入口是VMess/VLESS WS+TLS，不是XHTTP；不改善CFData测速 | 值得保留为后续Worker/XHTTP功能，需单独兼容测试后移植，不直接覆盖 |
| 连接参数 | maxConnections=4、maxConcurrency=0、cMaxReuseTimes=0、hMaxRequestTimes=0、hMaxReusableSecs=3600、hKeepAlivePeriod=0；开关默认false | 只应对相应协议显示，不能作为所有节点的通用加速按钮 | 将来采用保持默认关闭，不改变现有WS节点 |
| xPaddingKey格式修复 | 8c0da3f仅删除对象属性后的尾随逗号；本地已经无逗号 | 没有需要重复移植的差异，不是新鉴权/测速修复 | 不重复修改 |
| 版本号和日志 | 版本常量从10月8日更新到11月10日 | 当前本地页使用上游版本提示容易误导为Docker升级 | 自建Manager版本与组件版本分开，不仅改数字冒充升级 |

[上游变更日志](https://github.com/cmliu/edgetunnel/blob/5b2aaf0daf7fa1b126170877f64dd8d2e34c2746/CHANGELOG)
[xPaddingKey实际差异](https://github.com/cmliu/edgetunnel/commit/8c0da3ffd7e6f158769abb614ed49858f952adcc)

上游所述多任务下载改善是XHTTP功能目的，不是我们当前WS+TLS链路或公司宽带的实测结论。此次没有更新Worker、修改原版测速引擎或升级生产容器。

## 已发现本项目自己的问题

- src/edge-banner.html仍有家庭网关、固定并发和样本量文字，应按实际功能/配置显示。
- src/auth-bridge.js在免登录模式仍插入账户/退出相关入口；订阅Token仍实际使用，不能当作已废弃功能删除。
- 原版Worker/Pages下载更新入口不适用于Docker集成版本；需从本地页面隔离，但原Worker界面行为保留。
- src/release.mjs描述的是另一套内核发布信息，不能直接作为Manager OTA协议。

后续UI和OTA按GITHUB_VERSION_PLAN.md实施；本次仅完成上游核查和可追溯计划，没有宣称UI重做或OTA已实现。
