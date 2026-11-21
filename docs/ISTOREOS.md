# iStoreOS Docker 部署与维护

本项目是 EdgeTunnel + CFData 一体化平台。仅围绕现有 iStoreOS Docker 环境整理，不提供 IPK 或桌面安装器。原 Worker 源码保留；本地管理服务不是 Worker 代理服务器，需自行准备已有的 VLESS/VMess WS+TLS 节点。

## 版本和验收边界

- 个人家庭 x86 与公司 ARM64 已实际运行；源码同步后功能检查见 `project-handover/ISTOREOS_VALIDATION.md`。
- 本模板从干净源码及固定依赖构建，不依赖作者旧容器、备份或私人镜像。Node 22.23.4、CFData 1.8.5、Mihomo 1.19.33；下载或 SHA256 校验失败即停止。
- x86_64/aarch64 是当前两种设备架构，不代表其他 ARM/OpenWrt 设备全部支持。ARM 干净构建仍须实机验证；公司旧镜像不能公开分发。
- 仓库仍为开发分支、PR Draft；许可和历史 ZIP 审查未完成，不是正式公开发行版。

## 1. 获取与准备

在 iStoreOS 安装并启动 Docker、Docker Compose 插件，确认 `docker compose version` 可运行。设备需能下载 GitHub 发布资产及 Docker 基础镜像。至少为本服务预留约384MB内存和构建空间；测速会额外占用带宽。

从有权限的 GitHub 账户下载 **chore/expand-handover-source** 分支 ZIP，解压到持久磁盘，例如 `/opt/edgetunnel-manager`；或：

```sh
git clone --branch chore/expand-handover-source https://github.com/yiwe888/cfdata-subscription-manager.git edgetunnel-manager
cd edgetunnel-manager
cp deployment/istoreos.env.example istoreos.env
chmod 600 istoreos.env
```

私有仓库需要自己的 GitHub 登录权限，不把 GitHub Token 写进 Compose。模板中不含作者设备地址、节点和账户。

## 2. 选择管理访问方式

默认启用管理员认证，首次只监听本机。运行：

```sh
sh deployment/istoreos.sh
sh deployment/istoreos.sh ps
sh deployment/istoreos.sh setup-key
```

在个人电脑建立 SSH 隧道（把 ROUTER_IP 换成自己的路由器地址）：

```sh
ssh -L 13101:127.0.0.1:13101 root@ROUTER_IP
```

打开 `http://127.0.0.1:13101/setup`，使用刚才的 setup-key 初始化管理员。命令会按服务PUID/PGID读取密钥，避免容器权限限制导致读取失败。setup-key只自己使用，不贴到日志报告；完成初始化后文件会被删除。完成后编辑 `istoreos.env`：

```ini
HOST=0.0.0.0
PUBLIC_ORIGIN=http://ROUTER_IP:13101
ALLOW_LAN=1
```

将 ROUTER_IP 替换为真实地址，再执行 `sh deployment/istoreos.sh up -d --no-build`，访问 `http://ROUTER_IP:13101/admin`。

**与个人现有环境一致的可选免登录模式：** 明确设置 `MANAGEMENT_NO_LOGIN=1`，同时设置上面的LAN地址和 `ALLOW_LAN=1`。首次可直接启动，无须伪造或复制 admin-auth.json。此模式下能访问后台的人可以管理所有节点，Host白名单/CSRF不是身份验证；通过DDNSTO暴露时请用DDNSTO访问控制。默认模板不启用此模式。订阅仍独立使用Token。

## 3. 两种网络环境

### 与 OpenClash 分机

优选容器应通过目标宽带出口直连。确认容器DNS可解析候选源，且路由没有经过旁路由代理。`EAI_AGAIN`表示源域名解析暂时失败，不等于测速后所有IP不合格。模板DNS仅用于容器，不修改路由器全局DNS。

### 与 OpenClash 同机

本模板使用 host 网络以匹配当前设备，但 **host网络和清空代理变量不保证直连**。需只读检查 OpenClash 本机流量代理开关、有效 nftables/iptables 规则、策略路由、DNS是否返回Fake-IP，以及测速进程UID/GID。

公司实例曾借助已有的组匹配绕过规则直连。不要照抄某个UID/GID就认定绕过成功：先确认本机规则确实匹配所选 `PGID`，再核对规则计数或连接路径。模板默认1000，不自动添加任何防火墙规则、不停止OpenClash。需要修改规则时由管理员按实际环境处理。

资料代理只用于源/资料获取，CFData测速自身仍走其原版直接请求；上游透明代理仍可能接管它。浏览器公网IP不作为测速直连证据。

## 4. 节点、优选与订阅

1. 打开 `/admin` 导入自己的 WS+TLS 原始节点并保存。服务一次管理一条原节点；需要另一地区使用独立实例。
2. 打开 `/local/cfdata`，选择来源：网络URL（每轮拉新）、官方优选、上传TXT/CSV。
3. 上传支持 `IP:端口#备注`、`IP 空格 端口`、纯IP（使用备用端口）、IPv6及常见CSV。去备注/尾部反斜杠和重复项，保留独立端口；CIDR网段明确拒绝，不能把百万地址展开交给小设备。
4. 上传最大256KB。每次成功上传仅保留新文件，失败保留旧文件；`/data/cfdata/sources`由程序维护，不要手动删除当前文件。切换来源后保存设置。
5. 原版测速线路为自动、Cloudflare、CM提供、移动专属、自定义；地址不改写、引擎不替换。选择线路后保存设置。官方模式没有沿用非标模式的下载并发参数，不显示不适用项。
6. 扫描并发30、下载并发1可作为小设备起点，延迟/最低速度按自己要求设置；MB/s不是Mbps。来源备注中的延迟不是本轮测量值。高并发会竞争带宽，不一定更准。
7. 先“立即测试，不发布”，查看“测速达标 / 代理连通”及逐地址明细。所有达标候选按原端口套用节点，再经独立Mihomo校验；非443同样检测。核对后发布时会再验证，不足门槛保留旧订阅。历史支持恢复发布前地址。
8. `/admin`获取自己的订阅地址（包括Token），导入OpenClash；项目输出兼容格式时无需强制再转换。转换失败先确认订阅HTTP响应与格式，再核对转换服务；浏览器的localhost和路由器的localhost不是同一设备。
9. 定时默认关闭。确认结果再开启，使用北京时间。OpenClash订阅更新周期由用户配置，本项目不会自动修改。

CF测速源速度不等于完整自建节点最终速度；地区标签也不能保证节点出口地区。原节点Host/SNI/路径必须正确。

## 5. DDNSTO（Host not allowed）

在DDNSTO将域名映射至该实例的 `http://ROUTER_IP:PORT`，并在 `istoreos.env` 添加：

```ini
ADDITIONAL_ORIGINS=https://panel.example.invalid
```

替换为自己的域名，多个用逗号分隔，不带路径/尾斜杠；标准HTTPS省略`:443`。重新运行 `sh deployment/istoreos.sh up -d --no-build`。不要放行任意Host，也不要为了远程访问移除CSRF。无需信任客户端随意提供的X-Forwarded-For。

应用根据明确允许的Host匹配Origin；域名、协议、非默认端口必须匹配。Cookie根据实际允许Origin使用Secure；LAN和HTTPS可分别登录。DDNSTO访问认证跳转可能影响订阅客户端获取，远程订阅应另行验证，不能只凭管理页可打开认定成功。

## 6. 第二个地区实例

```sh
cp istoreos.env istoreos.region2.env
# 编辑新文件：PORT=13103；PUBLIC_ORIGIN改为对应端口；远程域名也单独配置
INSTANCE=etm-region2 ENV_FILE=istoreos.region2.env sh deployment/istoreos.sh
```

不同 `INSTANCE` 自动拥有不同容器/命名卷；不同PORT避免host端口冲突。不复制数据目录，不共享节点或订阅Token。首次初始化按上述流程分别完成。所有后续命令都带相同INSTANCE/ENV_FILE，避免操作错实例。

两实例**没有跨容器测速锁**，必须错开计划；它们仍共用CPU、内存和带宽。停用旧容器无需删除回滚镜像，更不要全局prune。

## 7. 升级、备份与恢复

先等测速结束，记下 `git rev-parse HEAD` 和 `sh deployment/istoreos.sh images`，保留当前镜像ID与旧源码。先备份：

```sh
mkdir -p backups
chmod 700 backups
sh deployment/istoreos.sh exec -T panel tar -czf - -C /data . > backups/data.backup.tgz
chmod 600 backups/data.backup.tgz
```

备份包含私人节点和Token，不上传GitHub。避免与写入/测速同时进行备份。保存配置文件副本。拉取审核过的提交后执行 `sh deployment/istoreos.sh up -d --build`，再检查页面、配置、订阅和计划；不要用清空数据来处理升级问题。

如要恢复数据，先停止实例，仅对其命名卷恢复：

```sh
sh deployment/istoreos.sh stop panel
cat backups/data.backup.tgz | sh deployment/istoreos.sh run --rm -T --no-deps --entrypoint sh panel -c 'tar -xzf - -C /data'
sh deployment/istoreos.sh up -d --no-build
```

这是覆盖恢复，可能留下备份之外的新文件；严格整卷恢复应使用独立空卷验证后再切换，不能把上述命令当作精确镜像回滚。代码回滚需同时使用保存的旧源码/镜像，数据兼容性需核对。不要执行 `down -v` 或全局Docker清理。路由器重启依赖Docker服务启用及持久卷正常挂载。

## 8. 排障顺序

`sh deployment/istoreos.sh ps` → 脱敏查看 `logs --tail 80 panel` → DNS/候选源 → 格式与模式 → 测速线路与阈值 → 实际直连出口 → 发布/订阅响应。不要把0合格直接归因于CPU架构、节点数量或OpenClash，也不要重新安装代替定位。
