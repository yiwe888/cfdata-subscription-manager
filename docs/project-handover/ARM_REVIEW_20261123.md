# ARM现场独立验证（2026-11-23）

用户授权的公司iStoreOS设备恢复SSH可达后完成只读依赖核查：Node v22.23.4、aarch64；CFData、Mihomo和规则文件SHA256均与deployment/dependencies.arm64.lock.json匹配。原迪拜实例任务空闲、计划禁用、历史为空。

在现有私有ARM基础镜像上覆盖Git提交57ce610的src，构建仅现场使用的验证镜像（ID前缀63198c14f427）。不得公开推送这个包含历史基础层的镜像；这不是全新官方Dockerfile构建验收。

新增独立临时容器：network=none、不映射端口、127.0.0.1绑定、只读根、独立tmpfs /data与/tmp、256MB内存和0.5CPU限制。不读取原节点和旧数据。原服务未替换。

实测通过：
- health、概览、原管理页、CFData页、版本页HTTP200。
- example.invalid虚构VLESS节点保存、Raw订阅生成。
- SIGUSR2进入维护、请求503；SIGUSR1解除维护、页面恢复200。

启动后的首次立即请求早于服务就绪而失败；稍后实际页面/接口验证通过，不作持续失败处理。tmpfs场景未声称重启数据持久化通过。

结束时停止临时容器，两个既有服务仍running/healthy。未改OpenClash、真实节点、自动任务或订阅。未运行下载测速，未迁移原迪拜实例。下步需要首次旧版停机迁移、独立持久数据和ARM实际切换/回退验证。
