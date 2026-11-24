# 升级后实例启动入口（2026-11-23）

`deployment/managed-launcher.mjs`是独立升级环境中的命令入口。需要Node、Docker CLI、Linux flock和私有升级状态目录；不能在普通Web容器里挂Docker socket运行。

配置ETM_INSTANCE为固定容器名称，ETM_UPDATE_STATE为该实例升级状态目录绝对路径，然后运行：

```sh
node deployment/managed-launcher.mjs status
node deployment/managed-launcher.mjs start
node deployment/managed-launcher.mjs stop
```

start启动匹配的既有容器；容器缺失且数据卷没有运行写入者时，从active.json重建。stop只停止记录中的匹配容器。全部命令与升级事务共用锁；未完成事务拒绝start/stop，必须先恢复。输出不包含环境变量或启动配置。

隔离Docker真实命令验证通过：签名事务成功后移走原名称容器，CLI重建后继续使用新卷；status、stop、start通过，订阅内容一致。测试日志保留在独立WSL /tmp/etm-launcher-20261123.log。

边界：不是普通用户的一键安装器，也尚未接入现有istoreos.sh/Compose或提供完整独立升级服务。不要在已迁移到新卷后重新使用旧Compose/run.sh。启动入口缺少全面故障注入验收，真实发行通道未启用。
