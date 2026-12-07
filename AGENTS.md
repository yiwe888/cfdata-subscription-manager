# EdgeTunnel Manager — Docker Edition：后续Agent规则

## 工作范围与成本
- 先读docs/project-handover/PROJECT_STATUS.md、NEXT_STEPS.md，仅按需读取必要文件。不要全仓扫描、重复分析或重跑阶段7/7B已通过测试。
- 最低必要Token，一次整理写入；未知标待确认。明确区分实测、静态保留、未验证与计划。
- 当前授权聚焦iStoreOS Docker源码与部署经验同步，不扩展其他平台；阶段结束保存验证结果。
- 不创建其他Agent或新聊天，除非用户明确要求。阶段结束保存提交、文件清单及排除敏感运行数据的交接ZIP。

## 产品与安全边界
- EdgeTunnel是平台基础，CFData是自动优选模块；保留原管理、节点、订阅和Worker适配，不拆散集成、不重复开发已有能力。
- 当前仅覆盖已有iStoreOS Docker的x86/ARM64场景；ARM现场运行与干净模板验收分开记录，不扩展原生/IPK/Windows/macOS。
- 不将Node管理服务当作Cloudflare Worker代理数据平面；不将模块测试等同全部客户端/真实代理链路通过。
- 不操作生产、OpenClash、生产UUID及订阅，除非后续明确授权。生产更改须备份并准备恢复。
- 不运行test-live.mjs、integrate.mjs或旧rollback.sh作无副作用检查。不执行全局prune或删除数据卷。
- 保留CFData原测速机制；不降低用户阈值凑数。说明网络测量路径，环回/VPN结果不能冒充宽带直连。
- CFData测速达标不等于自建节点可用。发布前必须保留真实代理连通性校验：候选原端口不变，非443也测试；校验失败/数量不足不覆盖旧订阅。不得为提速跳过校验，也不得将代理延迟与CFData TCP延迟混为一谈。
- 不上传data、密码、令牌、节点凭据、私钥或私有备份。测试仅用虚构节点及独立环境。

## Git和交接
- 固定部署标签v0.1.0-rc1对应4524c9f；现场fullscan版本不等于默认构建，先读FNOS_REVIEW_20261207.md；继续chore/expand-handover-source，PR #1保持Draft，不合并、不公开、不发Release或镜像。
- 不删除原始ZIP、不重写历史；U3来源/有效性未知，任何历史清理须另行提出方案并获授权。
- 当前状态统一维护docs/project-handover/PROJECT_STATUS.md；历史过程放DEVELOPMENT_LOG及阶段报告，根PROJECT_STATUS仅作入口。
- 依赖通过锁文件管理，精确版本/官方资产/SHA256核实；下载失败停止，不使用latest回退。
- 新测试或功能修改只针对新问题；发布前解决许可与历史资料风险，不能把个人生产使用记录当作该源码基线部署验证。
