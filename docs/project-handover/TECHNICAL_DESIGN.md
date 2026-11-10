# 技术设计

## 数据流
用户候选URL → IPv4下载与重试 → 原版CFData CLI → CSV阈值过滤/去重/排序 → KV `ADD.txt` → 自建节点套用 → 现有固定订阅。
保留原测速机制是因为用户已验证其在家庭网络有效；调度放服务端以免依赖浏览器和Windows开机。

## 文件索引（相对项目根）
- `src/edge-server.mjs`：Node HTTP入口、KV原子写入、调度API；存在旧环境迁移地址，迁移到别处前需定向审查。
- `src/cfdata-scheduler.mjs`：配置验证、上海时区调度、CLI进程、CSV筛选、发布/回退。
- `src/cfdata.html`：配置、日志、任务历史及操作。
- `src/edge-banner.html`：原管理后台新增入口。
- `src/edge-worker.mjs`、`src/edge-admin.html`：原平台适配代码与页面。
- `src/native.mjs`、`src/native-bridge.js`：自建节点状态与订阅适配。
- `src/local/app/`：原节点导入、转换与检测模块；仍是平台依赖，不等于保留已删除的独立入口工坊服务。
- `src/domains/`、`src/ips/`：原优选界面与资源；`src/test/`：原测试。
- `test-cfdata.mjs`：新增单元测试；`test-live.mjs`：有写入操作的测试实例验收脚本。
- `deployment/compose.example.yaml`、`deployment/Dockerfile.example`：配置模板。
- `rollback.sh`：指定部署主机整体回退脚本，依赖主机上的私有备份和旧镜像。

## 运行与依赖
Node22 Alpine；主机 `/opt/edgetunnel-local/data` 挂载容器 `/data`。私有节点、KV、调度配置/历史均在data，不在ZIP。
CFData配置/历史位于 `/data/cfdata/`。API前缀 `/local/cfdata`，包含status/config/start/stop/publish/restore。
默认资源384MiB、0.75CPU；扫描30并发，测速1并发，限制可调。最多保留500个。
下载源可选资料代理，原测速直接连接；上游透明路由仍会影响真实路径。

CFData依赖路径 `src/tools/cfdata`，原版v1.8.5 linux-amd64，SHA256：`d6630cf750587cb70b9767d78a4392da4dc5a5ed3ae2fdc40659a003f66447de`。
来源记录：https://github.com/PoemMisty/CFData-WEB/releases/tag/v1.8.5；对应源码目录combined_refactor。本轮未联网。
Mihomo依赖路径 `src/local/runtime/mihomo`；版本待确认，已记录本地二进制散列。两者均按排除构建产物要求不入ZIP。`src/singbox-rules.json.gz`是运行数据资源，保留。
第三方LICENSE/NOTICE应保留；开源前审查CFNEW自定义许可和GPL源码提供义务，不可宣称全项目MIT。

## 回退
主机备份 `/opt/integration-backups/edgetunnel-pre-cutover-20261108.tgz`，旧镜像 `edgetunnel-local-rollback:20261108`。
主机执行 `sh /opt/integration-backups/rollback.sh` 会停服务、备份当前状态、恢复旧代码和数据。不是无副作用检查命令。

## 归档澄清
本仓库含CFData CLI整合模块与许可证，不含CFData-WEB v1.8.5完整上游源码。运行二进制仍需按已记录版本补齐。当前生产计划03:00已启用；200ms/10MB/s，保留100、测速并发5。生产源码一致性和模板可复现部署待确认。本轮未修改架构。

## 产品定位与完整系统边界（本次修正）
暂定名：EdgeTunnel Manager — Integrated Edition。EdgeTunnel是基础平台，CFData为自动化优选模块，Node/Docker是统一运行环境。

`edge-server.mjs`加载原管理页面和`edge-worker.mjs`，模拟KV及request.cf环境，通过`official()`转发原接口；原页面附加本地入口。`native.mjs`/`engine.mjs`负责自建节点配置与订阅适配。CFData调度器发布到同一KV的ADD.txt；/sub读取该列表同步到native配置，再生成订阅。因此不是两个独立测速服务。

配置分层：原平台KV配置、native.json自建节点/订阅状态、cfdata目录调度状态。原始节点身份、内部适配UUID、订阅访问凭证不可混为一谈；当前本地适配使用内部固定标识与生成的管理环境值，不能推断原Worker认证完全原样运行。

Docker CMD启动edge-server.mjs，复制整个src并挂载/data，设计上承载完整系统。Node适配不等于Cloudflare运行时；原Worker数据转发等云端特性是否在本地完整可用未验证。当前native入口明确仅接受一条VLESS/VMess WS+TLS原始节点，尚非多用户/多节点资产管理产品。
