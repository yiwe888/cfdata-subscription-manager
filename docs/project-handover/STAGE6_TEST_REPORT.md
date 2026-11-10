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

## 6C — 2026-11-11
根Dockerfile/Compose、兼容模板、严格构建上下文、环境模板、非root引导及健康检查已编写。版本/散列、默认绑定、UID拒绝root、LAN显式开放、下载失败/错散列停止等静态及单元检查通过。
最终定向命令：`node --test src/test/security-local.test.mjs src/test/dependency-lock.test.mjs src/test/deployment-config.test.mjs test-cfdata.mjs`，9/9通过；`git diff --check`通过。
Docker阻塞：未发现docker或podman，本机Docker Desktop常用路径不存在，WSL列表无发行版。没有为绕过此限制连接生产Docker，也没有擅自安装Docker。
**未通过/未执行**：Docker build、容器首次安装/UID降权/只读根目录/命名卷重启、Node v22.23.4下完整运行、下载二进制执行、浏览器端全功能验收。这些均保留为下一阶段实际验收项，不能标记完成。

补充检查：HTTP集成测试子进程禁止外部fetch；原/admin/config.json读取/保存成功，独立订阅令牌正确注入，GET /admin/init拒绝，原Worker文件未修改。该新增覆盖重新运行2/2通过。

阶段提交：1d71011（设计）、31469cc（6A）、f61160f（6B）、cfdd3b0（6C）。已核对Git中许可证blob与依赖锁散列一致，原edge-worker.mjs及原ZIP未修改。
