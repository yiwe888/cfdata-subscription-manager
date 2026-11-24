# v0.1.0-rc1 私人部署候选版

日期：2026-11-24。功能基线为 `9ffedd3d08ae28c51df8c76f90a4d2fe8b5075b0`；标签所在提交仅在此基础上增加本说明及README链接，没有业务代码变化。标签不覆盖、不创建Release、不发布镜像；PR #1仍为Draft。后台显示的开发版本文字未更改，以Git标签/提交识别本候选版。OTA尚未开放。

## 验证范围

- 固定提交通过git archive导出至独立Linux AMD64目录，使用仓库Dockerfile及istoreos Compose，`build --no-cache`成功。固定官方Node基础镜像可复用本地缓存，CFData/Mihomo下载层重新执行并校验通过；不使用家庭/公司私有镜像。
- 本次镜像ID：`sha256:256bc6929e48b6ceb0c09afbcea164f38e179b78bae89fb2aea9461bd408d22d`。这是本地构建记录，不是可拉取的公开发行镜像，也不保证重建产生相同镜像ID。
- 新项目、独立空命名卷、localhost端口：健康通过，`/setup`返回200，初始化密钥存在且未输出，尚无管理员；Node v22.23.4/x64，CFData `-h`执行成功，Mihomo `-v`报告v1.19.33/linux amd64。启动入口实际校验二进制散列，定时默认关闭、下次时间为空。
- 未重复管理员完整操作和历史功能测试；未导入真实节点、未运行测速或发布。测试容器已停止，卷保留。
- 官方优选、文件上传、原版测速线路、真实代理验证、节点/订阅、每日/分钟调度均包含在功能基线。此前验证记录见project-handover，功能存在不代表新服务器网络效果已验收。
- ARM64有模板、固定官方资产与SHA256锁、现场运行记录；**未完成同基线干净ARM安装，本次不宣称通过**。

## 1. 新服务器准备

Ubuntu/Debian Linux或iStoreOS，安装可用的Docker Engine和Compose v2插件，Git及SSH；不需要宿主机Node。安装Docker的方法按自己的操作系统维护，不运行来源不明的一键安装脚本。

```sh
uname -m                 # 本说明要求 x86_64
docker info
docker compose version
git --version
```

需要能访问GitHub私有仓库、GitHub发布资产及Node官方Docker镜像。预留足够构建磁盘与至少384MB服务内存，测速另需CPU/带宽。无法下载或SHA256不匹配会停止，不能跳过校验。

固定依赖：Node 22.23.4、CFData 1.8.5、Mihomo 1.19.33。AMD64来源、资产、压缩前后SHA256在 `deployment/dependencies.lock.json`；ARM64在 `deployment/dependencies.arm64.lock.json`。规则文件及许可证摘要也锁定。Dockerfile固定Node镜像digest，不使用latest；ARM资产不能用于AMD64。公开再分发许可证审查仍未完成。

## 2. 获取固定标签

使用自己有仓库权限的GitHub账户认证，不把账户Token写进命令URL或配置模板：

```sh
git clone --branch v0.1.0-rc1 --single-branch https://github.com/yiwe888/cfdata-subscription-manager.git edgetunnel-manager
cd edgetunnel-manager
git rev-parse HEAD
git rev-parse 'v0.1.0-rc1^{commit}'
cp deployment/istoreos.env.example istoreos.env
chmod 600 istoreos.env
```

两个提交输出应相同。默认保留HOST=127.0.0.1、PORT=13101、PUBLIC_ORIGIN=http://127.0.0.1:13101、ALLOW_LAN=0、MANAGEMENT_NO_LOGIN=0。无需作者的UUID、数据卷、服务器地址或旧镜像。源码中历史ZIP不参与构建，不将其私人内容导入新实例。

## 3. 构建、初始化与访问

以下命令在Linux上使用现有包装脚本，Ubuntu/Debian同样可用；本次验证环境为WSL2 Linux AMD64，并非所有Linux发行版逐一验收。

```sh
sh deployment/istoreos.sh
sh deployment/istoreos.sh ps
sh deployment/istoreos.sh exec -T panel node deployment/healthcheck.mjs
sh deployment/istoreos.sh setup-key
```

最后一条显示私人初始化密钥，只自己使用。电脑通过SSH转发到服务器（替换USER、SERVER_IP）：

```sh
ssh -N -L 13101:127.0.0.1:13101 USER@SERVER_IP
```

访问 `http://127.0.0.1:13101/setup`，使用密钥创建自己的管理员账号及密码。不要复制旧服务器认证文件。完成后如需局域网访问，编辑istoreos.env：

```ini
HOST=0.0.0.0
PUBLIC_ORIGIN=http://SERVER_IP:13101
ALLOW_LAN=1
```

替换SERVER_IP，再执行 `sh deployment/istoreos.sh up -d --no-build`，访问 `http://SERVER_IP:13101/admin`。先初始化再开放LAN；端口冲突时同步修改PORT及PUBLIC_ORIGIN。默认命名卷持久保存数据，禁止用`down -v`处理问题。

## 4. 配置自己的节点及自动优选

1. `/admin`保存自己的VLESS/VMess WS+TLS原始节点；核对域名、Host/SNI、路径。不是所有协议/传输都可套用CF入口，本地服务不代替代理服务器。
2. `/local/cfdata`选官方优选、网络URL或上传TXT/CSV，配置原版测速线路、延迟及最低下载速度。首次先选择“立即测试，不发布”。
3. 核对测速达标及真实代理校验结果，再发布；不达标保留旧订阅。候选非443端口也按原端口验证。
4. 在节点/订阅管理页面获取自己的订阅链接，导入OpenClash。链接包含私人Token，不公开。按实际输出选择兼容格式；不要盲目启用额外订阅转换。
5. 确认手动流程正常后，选择每天固定时间（北京时间）或按分钟循环，填间隔、勾选启用并保存。忙碌时跳过、不排队；重启保留计划。OpenClash拉取订阅周期由用户另外设置。

容器DNS可单独配置DNS_PRIMARY/SECONDARY，不改宿主机。与OpenClash同机时，必须确认实际测速出口和DNS不被Fake-IP/代理接管；host网络或清空代理变量本身不能证明直连。参考 `docs/ISTOREOS.md`，不要照抄公司网络规则。新服务器的网络路径需要自行验收。

## 5. 一致性备份及恢复

以下示例使用默认PUID/PGID=1000及默认INSTANCE=etm。自定义时相应调整，所有操作只针对自己的实例。

先等任务结束，停止容器再备份，避免复制正在变化的数据：

```sh
mkdir -p backups
chmod 700 backups
sh deployment/istoreos.sh stop panel
sh deployment/istoreos.sh run --rm -T --no-deps --user 1000:1000 --entrypoint tar panel -czf - -C /data . > backups/data-rc1.tgz
chmod 600 backups/data-rc1.tgz
cp istoreos.env backups/istoreos.env
chmod 600 backups/istoreos.env
git rev-parse HEAD > backups/commit.txt
sh deployment/istoreos.sh up -d --no-build
```

备份含节点及订阅凭据，不上传GitHub。恢复优先使用新实例的空卷，保留原卷：复制istoreos.env为restore.env并修改PORT及PUBLIC_ORIGIN为未占用端口（例如13109）。下列INSTANCE必须是此前没有用过的新名称：

```sh
cat backups/data-rc1.tgz | INSTANCE=etm-restore ENV_FILE=restore.env sh deployment/istoreos.sh run --rm -T --no-deps --user 1000:1000 --entrypoint tar panel -xzf - -C /data
INSTANCE=etm-restore ENV_FILE=restore.env sh deployment/istoreos.sh up -d --no-build
INSTANCE=etm-restore ENV_FILE=restore.env sh deployment/istoreos.sh ps
```

恢复前确保原实例停机，避免复制过来的计划同时测速；核对恢复后的节点、订阅和计划再决定切换。备份/恢复命令沿用既有Compose能力，本轮没有重复灾难恢复演练。不删除原卷，不进行全局清理。升级另行审核固定版本，本候选版不提供在线一键OTA。
