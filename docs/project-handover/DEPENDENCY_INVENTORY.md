# 完整平台依赖清单（阶段5）

范围：基于0ef6361源码与已有部署记录定向静态核查，未联网核验新版本、未执行二进制或测试。当前分支承载EdgeTunnel管理平台+CFData，不是独立测速器。

| 依赖 | 当前版本/来源与下载定位 | 架构 | 分发状态 | 获取、校验与自动安装 |
|---|---|---|---|---|
| Node.js | Docker模板node:22-alpine；精确patch/digest未锁定；docker.io/library/node，https://nodejs.org/ | 当前x86_64；多架构镜像不等于所有依赖兼容 | 上游及镜像组件声明待收集，不作为整包许可通过 | 用户安装Docker后可由镜像提供，无需自行懂Node；需锁镜像digest，未实现 |
| Docker Engine/Compose | 历史主机29.6.1/5.1.4；新环境最低版本未验证；https://docs.docker.com/get-docker/ | 主机平台依赖 | 属外部安装工具，不随应用包打包；发行渠道条款待核对 | 用户安装官方软件；阶段6提供检查，不默认远程脚本自动安装 |
| CFData-WEB | v1.8.5；https://github.com/PoemMisty/CFData-WEB/releases/download/v1.8.5/cfdata-linux-amd64 | 已验证部署Linux amd64；ARM64未验收 | 随附CFDATA-LICENSE为GPLv3文本，具体源码/二进制对应及义务待确认 | 缺src/tools/cfdata；目前需提供二进制。可规划锁版本下载+SHA256校验，尚未实现 |
| Mihomo | 精确版本待确认；来源候选https://github.com/MetaCubeX/mihomo/releases，具体资产URL不能猜测 | 已用Linux amd64；其他未验收 | 随附MIHOMO-LICENSE.txt为GPLv3文本，对应源码待锁定 | 缺src/local/runtime/mihomo；需补版本、资产和SHA256锁，再做自动安装 |
| EdgeTunnel适配源码 | edge-worker版本常量2026-10-08 22:23:27；来源记录https://github.com/cmliu/edgetunnel，准确提交待确认 | Node适配层，非原Cloudflare运行时 | 根LICENSE为GPLv2文本；映射到具体继承代码与其他许可兼容待确认 | 已纳入src；按Git提交固定，不应安装时覆盖上游最新 |
| CFNEW衍生模块 | engine/server等既有适配；https://github.com/byJoey/cfnew-panel；准确提交待确认 | Node | CFNEW-LICENSE为2026-10-17自定义署名许可；不是MIT，含来源/改动声明要求 | 已纳入源码；不能单独凭文件存在判定整包可再分发 |
| HTML/JS/CSS及外部资源 | edge-admin、cfdata、bridge、domains、ips等已保留；原代码含edt-pages.github.io等外链 | 浏览器 | 第三方页面资源和字体等归属待盘点，不能保证离线完整 | 本地资源随源码；远端依赖需定向资源清单，阶段5未抓取网页 |
| 规则资源 | singbox-rules.json.gz；meta-rules-dat提交b0c55a3870624b237c85c8e9ea6656493f8d44b6 | 数据，与CPU无关 | 随附GPLv3及NOTICE | 已内置；更新工具需要Python/sing-box，但它们不是日常Node服务必需运行依赖 |
| 持久化 | /data/kv、native.json、cfdata配置/历史/日志；本地文件系统 | 无专门CPU要求 | 私有数据禁止分发 | 用户独立初始化；目录可写及非root权限需验证 |
| 调度 | Node内置Date/Intl、setInterval(15秒)；上海时区计算；无外部cron | 随Node | 随运行时 | 已编写并有历史时间计算验证；重启错过任务和长期运行仍需验收 |

已知SHA256（本地历史记录，不是本轮下载验证）：
- CFData Linux amd64：d6630cf750587cb70b9767d78a4392da4dc5a5ed3ae2fdc40659a003f66447de。
- 既有Mihomo文件：6de241191ca39f9ac1cd6e3194fc9303c19055d3549c8bdb4ff1349c89173819；仅有散列不足以确定来源/版本。

## 缺失依赖处理方案（未实施）
阶段6先创建版本/平台/资产URL/散列清单，再增加可审计的构建期下载校验或用户提供路径。失败必须停止，不能静默使用latest；先支持linux/amd64，其他架构明确拒绝或单独验收。镜像中保留许可和对应源码获取信息。Docker模板目前会因缺二进制而在chmod步骤失败，依赖问题没有解决。
当前已读入口主要使用Node内置模块和仓库相对模块；未发现需要新增npm安装才能满足这些入口的证据，但未逐文件扫描所有动态依赖，不宣称依赖闭包已经完全验收。
