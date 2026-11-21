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
