# OTA第一步：只读签名清单检查

2026-11-21。本模块只检查版本，不执行升级；不要将其描述为已完成OTA。

## 已实现

- `src/update-check.mjs`：只请求管理员预设的本项目raw.githubusercontent.com HTTPS路径；不接受请求参数指定URL，禁止重定向，12秒超时，最多64KB，每30秒最多一次。
- 可选配置`OTA_MANIFEST_URL`、`OTA_PUBLIC_KEY_FILE`。部署模板默认不提供有效发行源或公钥；因此界面显示未配置。公钥必须由维护者可信分发并只读挂载；不是从清单一并接受自签公钥。
- 外层JSON为`payload`（Base64原始JSON字节）与`signature`（Ed25519签名）。先验证签名，再解析和判断内容。
- 内容契约：schema=1、product=edgetunnel-manager、channel=stable、递增sequence、稳定三段version、issuedAt、expiresAt、40位commit、dataSchema=1、changes数组、images映射。
- images分别使用linux/amd64、linux/arm64，值必须是`ghcr.io/yiwe888/edgetunnel-manager@sha256:<64位摘要>`，拒绝latest或任意仓库。
- 清单有效期最多31天；不支持的数据版本不标记为可更新。错误只返回通用提示，不回显文件路径或远程内容。版本说明使用textContent。
- `/local/updates`的GET读取内存状态、POST触发检查，沿用管理身份及CSRF检查。管理员登录与显式免登录模式的既定安全边界不改变。

## 未实现/不能作出的承诺

没有真实稳定发行清单、GHCR镜像发布、签名私钥配置、私有GitHub认证读取或升级执行器。私有仓库不能靠未认证raw请求自动变成可用发行源。

序号防倒退只在本进程有效，状态不跨重启持久化；缓存显示不代替执行升级时重新检查签名/时效。未来执行器必须独立验证可信版本、固定目标实例及数据版本，持久化事务日志，确保失败回退；不能直接信任网页传来的镜像名或“校验通过”布尔值。

`src/test/update-check.test.mjs`使用临时生成的测试密钥和虚构manifest，不包含实际发行凭据。当前页面永不显示可执行的升级按钮，`canInstall`始终为false。

## 离线发行签名工具（2026-11-21）

`deployment/sign-release.mjs` 由维护者在可信离线环境运行：

```sh
node deployment/sign-release.mjs manifest.json /secure/outside-repo/signing-key.pem signed-manifest.json
```

输入遵循上面的清单契约。工具使用Ed25519私钥签名，再用客户端相同规则核对每个明确声明的架构；拒绝空架构、错误镜像地址、过期清单、未支持的数据迁移和超大输出。已有输出文件不覆盖。工具不会生成生产密钥、下载镜像或上传文件；私钥必须放在仓库与Docker构建目录之外。公钥另行可信分发。

仅声明实际验证过的架构；签名证明内容来源，不证明镜像存在、可拉取或已通过安装测试。sequence须由维护者递增分配，当前工具不提供全局序号分配或发行审批。

针对性测试：`node --test src/test/release-signing.test.mjs src/test/update-check.test.mjs`，3项通过；全部使用临时测试密钥和虚构镜像摘要，无网络请求。真正升级执行器、持久化事务与恢复、真实镜像分发仍待完成。
