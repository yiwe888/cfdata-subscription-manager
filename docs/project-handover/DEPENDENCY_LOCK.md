# 阶段6依赖锁定

机器可读清单：`deployment/dependencies.lock.json`，构建只接受Linux AMD64；不宣称ARM64支持。

|依赖|锁定版本/来源|核验状态|
|---|---|---|
|Node.js|v22.23.4，nodejs.org官方dist|读取官方SHASUMS256；本地测试运行时仍为v24.22.1，未冒称精确Linux版本通过|
|基础镜像|node:22.23.4-bookworm-slim，固定linux/amd64 manifest digest|Docker官方Registry查询确认，尚未拉取/构建|
|CFData-WEB|v1.8.5，PoemMisty/CFData-WEB官方Release的cfdata-linux-amd64|实际下载与Release digest、独立.sha256一致；未执行下载文件|
|Mihomo|v1.19.33，MetaCubeX/mihomo官方Release的mihomo-linux-amd64-v1-v1.19.33.gz|实际下载与Release digest一致，解压后另算SHA256并确认ELF AMD64；不使用旧未知版本散列猜测版本|
|规则|仓库singbox-rules.json.gz；来源提交b0c55a3870624b237c85c8e9ea6656493f8d44b6|固定本地文件SHA256，未更新规则|

精确资产URL、压缩/解压SHA256、镜像digest、许可文件哈希均在清单中。日常构建不查询latest；本轮仅用官方release接口选择Mihomo精确版本后锁定。

`deployment/install-dependencies.mjs`：构建期下载，HTTP错误、超时、错误散列、未知压缩方式、错误架构立即失败，不切换版本。二进制不提交Git；用户本机构建时自动获取。

官方tag对应CFData/Mihomo许可证已保存到`deployment/licenses/`；源代码获取地址保留在锁文件。它们的GPL义务、EdgeTunnel GPLv2与CFNEW自定义许可的整体兼容性、镜像系统组件的再分发义务仍待专门审查。保留许可证和源码链接不等于公开分发审查通过，不发布镜像/Release。

验证：官方资产下载校验成功；校验失败/架构拒绝单元测试通过。没有执行这些二进制；实际Linux运行兼容性留待隔离Docker环境验收。
