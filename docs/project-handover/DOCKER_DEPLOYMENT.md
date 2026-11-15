# Docker部署基础（阶段7隔离验收）

目标：Linux AMD64完整EdgeTunnel + CFData平台；不是Cloudflare Worker代理转发运行时。原节点服务端仍由用户自行提供。ARM64暂不支持。

## 新安装（先在隔离机器验收）
1. 安装Docker Engine和Compose v2；最低版本尚未实测。克隆本分支，进入仓库根目录。
2. 复制`.env.example`为`.env`，首次保持BIND_ADDRESS=127.0.0.1、ALLOW_LAN=0。若修改宿主PORT，PUBLIC_ORIGIN必须包含对应端口。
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
阶段7已在独立WSL2 Ubuntu 24.04.5 AMD64、Docker 29.1.3、Compose 2.40.3完成构建、首次初始化、浏览器管理、权限和重启恢复验收。详细范围见STAGE7_TEST_REPORT.md。真实CFData调度的TLS合格结果→发布→回退补充测试未通过；不可宣称完整平台全部验收完成。最低Docker版本、ARM64、真实代理数据链路和长期无人值守任务未验收。
