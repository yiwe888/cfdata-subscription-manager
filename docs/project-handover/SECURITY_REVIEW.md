# 安全检查待办

以下文件含尚未确认来源的硬编码UUID，未新增纳入本分支；原文件保留于本机，未修改业务逻辑：
- `src/edge-admin.html`：默认/测试/示例身份值，来源待确认。
- `src/engine.mjs`：默认/测试/示例身份值，来源待确认。
- `src/test/access.test.mjs`：默认/测试/示例身份值，来源待确认。
- `src/test/free-cpu.test.mjs`：默认/测试/示例身份值，来源待确认。
- `src/test/large-list.test.mjs`：默认/测试/示例身份值，来源待确认。
- `src/test/separation.test.mjs`：默认/测试/示例身份值，来源待确认。
- `src/test/subscriptions.test.mjs`：默认/测试/示例身份值，来源待确认。
- `src/test/version.test.mjs`：默认/测试/示例身份值，来源待确认。
- `src/test/worker-policy.test.mjs`：默认/测试/示例身份值，来源待确认。

原ZIP已存在main和历史中，含同样文件；本轮按要求保留，不能宣称仓库已完成脱敏审计。需确认其为无效公共样例，或另行授权处理后，再补齐源码。未发现扫描规则命中的私钥、GitHub令牌、长VMess链接或订阅Token。常量占位UUID及协议固定标识不按节点凭据处理。
