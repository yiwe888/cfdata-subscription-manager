# 阶段6测试记录

## 6A — 2026-11-11
环境：Windows本地 Node v24.22.1；随机回环端口、独立临时目录、example.invalid虚构VMess节点；未触发真实节点检测。
命令：`node --test src/test/security-local.test.mjs test-cfdata.mjs`，7/7通过。
覆盖：首次初始化/错误密钥/重复初始化、密码哈希、登录失败、Cookie属性、CSRF、会话8小时过期及重启失效、匿名接口拒绝、订阅不能获取管理权限、raw/Base64/Clash导出、旧令牌显式迁移、重启恢复、令牌撤销/轮换、退出；原调度阈值/互斥/失败保留/发布回退。
静态语法检查：auth/native/edge-server通过。未运行test-live.mjs或integrate.mjs。
未验收：浏览器全流程、全部客户端格式、Linux精确版本运行、Docker构建/容器重启、生产节点与长期调度。不得把Node子进程重启等同Docker容器验收。

## 6B — 2026-11-11
官方CFData v1.8.5和Mihomo v1.19.33 Linux AMD64资产实际下载、比对官方Release SHA256成功；CFData另与.sha256文件一致。解压ELF架构检查通过，未执行二进制。
Node v22.23.4官方校验清单及Docker AMD64 manifest digest已读取；未拉取镜像。
`node --test src/test/dependency-lock.test.mjs`：校验错误及ARM64拒绝测试1/1通过。
