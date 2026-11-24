# EdgeTunnel Manager — Docker Edition：Docker部署

目标：Linux AMD64完整EdgeTunnel + CFData平台；不是Cloudflare Worker代理转发运行时。原节点服务端仍由用户自行提供。ARM64暂不支持。

## 新安装（当前为私有开发分支）
1. 准备Linux AMD64的Docker Engine和Compose v2；最低版本未实测。iStoreOS/OpenWrt还须确认Docker/Compose可用、AMD64架构、存储及资源足够；新基线未在这些系统实机验收。仓库私有，需已授权GitHub账号。克隆开发分支并进入根目录：

   ```sh
   git clone --branch chore/expand-handover-source https://github.com/yiwe888/cfdata-subscription-manager.git
   cd cfdata-subscription-manager
   ```

   本阶段功能基线为8dc165c，文档提交可能在其后；记录实际部署的`git rev-parse HEAD`，不要凭分支名判断版本。
2. 执行`cp .env.example .env`，编辑`.env`，首次保持BIND_ADDRESS=127.0.0.1、ALLOW_LAN=0。若修改宿主PORT，PUBLIC_ORIGIN必须包含对应端口。
3. 执行`docker compose up -d --build`。构建自动从固定官方资产下载CFData/Mihomo并校验；失败停止，无latest回退。
4. 在宿主机执行`docker compose exec --user 1000:1000 panel cat /data/setup-key`，只在自己终端读取，不贴到聊天/日志。自定义PUID/PGID时替换1000:1000；受限容器中的默认root exec不能代替数据所属用户读取0600文件。
5. 浏览器打开PUBLIC_ORIGIN配置的地址并进入`/setup`，设置独立管理员名称及至少12位密码，再登录`/admin`。一次性文件初始化成功后移除。
6. 输入自己的原始节点；在`/local/cfdata`配置源及阈值。新安装默认不启用自动任务。订阅令牌通过`/local/security`管理。

没有浏览器的服务器：使用SSH本地转发保持localhost初始化；不要为了初始化提前公网暴露。后台HTTP登录只适合可信本机，跨网络访问应使用HTTPS反代及匹配的PUBLIC_ORIGIN。

## 目录和权限
- 根Dockerfile与docker-compose.yml为标准入口；deployment中的兼容模板context已修正为上一级，Dockerfile路径相对仓库根。
- 持久化使用Docker命名卷manager-data挂载/data，不依赖私人目录。不要使用`down -v`，会删除数据卷。
- 启动引导短暂使用root，仅准备/data顶层所有权，然后清空附加组、永久切换PUID/PGID（默认1000/1000）再导入服务；运行服务器不是root。容器无特权模式，移除多余capability，根文件系统只读。
- 可改PUID/PGID；不接受0。若使用bind mount或旧数据，操作者须准备匹配所有权；不会递归chown已有文件。不可任意切换已用卷的UID后宣称自动迁移成功。
- /tmp为临时内存盘。依赖启动时再校验SHA256及Node版本；缺失/不符即停止。Go程序使用来自固定Node版本的CA证书集合，避免基础镜像证书包差异。
- 健康检查只表示服务存活；initialized=false表示仍待初始化，不代表节点/源可达或测速成功。
- 每个数据目录只运行一个实例；不支持多容器共享写入。

## 局域网开放
先完成本机初始化，再明确设置BIND_ADDRESS为所需宿主地址、ALLOW_LAN=1以及匹配的PUBLIC_ORIGIN，重建容器配置。未初始化时LAN模式拒绝启动。不能将局域网当作免认证条件；反代需要保留PUBLIC_ORIGIN对应Host，不能靠任意X-Forwarded-Host决定身份边界。

## 旧环境迁移（不自动执行）
先备份旧镜像与完整私有数据，在独立卷/独立端口测试副本。不得直接替换生产容器。新代码不再读取旧3100地址。
- 检测到native.json而无管理员状态时默认拒绝启动；只有操作者确认迁移计划后才设置AUTH_MIGRATION_ACK=1。
- 原native订阅令牌保留，不改节点UUID。旧/sub过去未验证外部令牌，无法自动推断哪些旧链接应继续有效：初始化后在安全页面录入需保留的旧token，保存其哈希，逐个验证旧客户端后再切换流量。
- 不导入旧token的链接将被拒绝；不得未经确认直接升级生产。令牌轮换/撤销会使全部旧别名失效，界面明确提示。
- 迁移完成将AUTH_MIGRATION_ACK恢复为0。会话不持久化，重启重新登录；节点、订阅令牌、配置和历史保存在/data。
- 回退使用旧镜像和切换前数据副本；不要拿新旧程序同时写一个卷。本文未执行生产迁移或回退。

## 本阶段限制
阶段7已在独立WSL2 Ubuntu 24.04.5 AMD64、Docker 29.1.3、Compose 2.40.3完成构建、首次初始化、浏览器管理、权限和重启恢复验收。详细范围见STAGE7_TEST_REPORT.md。阶段7B真实CFData TLS模块预览→发布→历史→失败保护→回退已通过；完整HTTP自动发布链路尚未全面验收，不宣称全部平台功能通过。最低Docker版本、ARM64、真实代理数据链路和长期无人值守任务未验收。

## 节点、优选与订阅
1. 在/admin保存自己的原始节点。目前native入口每次一条VLESS/VMess WS+TLS链接；填写完整Host、SNI及路径，服务端应确实支持该CDN回源方式。不要使用文档占位值连接。
2. 在/local/cfdata填写候选源URL、延迟/下载速度阈值、并发、保留数量和最少发布数。源下载失败不等于所有地址不合格；先查看本轮日志。
3. 首次建议“立即测试，不发布”，检查合格结果后发布。低资源设备采用较低并发，不降低质量要求凑数。下载测速会消耗带宽，宜闲时执行。
4. 确认手动流程可用后再启用每天计划。新安装默认不启用；个人生产03:00是历史配置，不是通用默认。
5. 管理页面获取生成的订阅链接；/local/security可管理独立订阅令牌。令牌撤销/轮换会使旧链接失效，请同步更新客户端，不把管理员密码填入订阅地址。

## OpenClash使用（由用户操作）
先完成LAN访问配置，使软路由能访问服务地址；客户端中的127.0.0.1指客户端自己，不是Docker主机。订阅链接必须使用服务可达地址及有效订阅令牌。

在OpenClash配置订阅中填入后台复制的订阅URL；若需明确格式，可在保留原查询参数与token的情况下添加`target=clash`，已有查询参数用`&`连接。选择适配的Mihomo内核。当前Clash输出已在隔离Mihomo中解析/启动，但未替用户核验所有OpenClash版本或生产规则。

初次不要额外套用在线订阅转换；先验证原生Clash输出，保留原有分流配置备份。更新订阅及定时由用户自行配置，本项目只更新服务端结果，不操作OpenClash。不要将带token的完整链接公开分享，持有者可以读取节点配置。

## 升级、备份与恢复
以下是操作方案，尚未完成通用整卷灾难恢复演练；不是自动升级功能。

- 升级前记录当前提交、Compose项目名、实际卷名、镜像ID及.env；另存旧镜像（不要仅依赖会被构建覆盖的本地tag）。固定Compose项目名/目录，避免无意创建另一个空卷。
- 暂停计划并等待本轮结束，再执行`docker compose stop`。使用Docker卷备份工具或在容器停止后执行`docker compose cp panel:/data ./backup-data`导出数据；导出目录必须全新、私有且妥善保护。确认所有隐藏文件、内容及所有者/权限可恢复，不将备份上传GitHub。另行备份.env和代码提交信息。
- 不对原卷试升级。先把备份恢复到独立命名卷，使用对应UID/GID与独立端口，确认管理员、节点、订阅令牌和历史可读取；不要让新旧容器同时写一个卷，也不要自动对现有文件递归改权限。
- 在副本验证旧订阅迁移后，才按获批方案切换。使用明确提交和依赖锁构建，`docker compose up -d --build`仅是启动命令，不会代替数据备份、迁移审核或自动回退。
- 升级失败时用原代码提交、已保存旧镜像和升级前完整数据副本恢复，保持原项目/卷映射。不要直接用旧程序读取可能已变更的新数据。恢复后核对原订阅链接；会话重启失效是预期行为。
- 禁止把`docker compose down -v`、全局prune或旧私有rollback.sh作为常规升级步骤。数据丢失时不能靠重新生成管理员找回原节点。

## 实际支持与访问
Linux AMD64的已测组合为WSL2 Ubuntu 24.04.5、Docker29.1.3、Compose2.40.3；iStoreOS/OpenWrt为目标环境，不承诺所有固件、旧内核、存储驱动或低内存设备都通过。ARM64、IPK、原生及Windows/macOS独立安装不在本阶段范围。

无本机浏览器时，可从自己的电脑使用SSH转发宿主3101端口到本机，再访问对应localhost PUBLIC_ORIGIN完成初始化；转发端口应与配置的Origin一致。不要把测试自签CA或阶段7B夹具用于生产。依赖下载需要访问官方源；失败应查看构建日志，不跳过散列验证或改用latest。

## 2026-11-20 iStoreOS专用入口

现有iStoreOS用户优先阅读[安装维护说明](../ISTOREOS.md)。新增deployment/istoreos.sh及istoreos.compose.yaml；本文原AMD64流程保留作为历史/通用入口。新模板增加明确域名白名单、可选免登录、第二实例与同机OpenClash核查。ARM干净构建仍待验证，不能把现场旧镜像视为可公开发行镜像。
