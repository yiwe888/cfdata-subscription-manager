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

## 第二阶段补齐结论
前述暂缓清单已缩减：仅src/edge-admin.html继续缺失。engine.mjs及7个测试文件可补齐。
静态检查所有本地createSubscriptionEngine调用：服务端传config.uuid，native传本地标识，测试传fixture身份。构造函数唯一返回路径调用createEngine，先无条件执行认证令牌=uuid，再返回接口；省略参数会覆盖为undefined，不回退U1，不能据此宣称遗漏参数有健壮性保证。U2只在列表为空时生成指向127.0.0.1:80的错误条目，不是有效远端节点，但可进入输出供客户端显示/尝试。
新增文件与ZIP字节一致，敏感模式检查未发现新增问题；不代表全库清理完成。原ZIP历史仍含未确认U3。未运行测试或部署。
