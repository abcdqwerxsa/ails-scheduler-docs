---
title: 故障排查与运维回滚手册
description: 覆盖 Tailscale/Cilium 冲突、Ascend 设备权限与 host_cann 遮蔽、IDE 工具降级、热备与回滚操作。
sidebar:
  order: 4
---

本手册汇总集群基础设施、异构加速卡调度、IDE 容器与数据持久化场景的高频故障根因及标准化处置方案。

## 1. 网络与证书典型故障

| 故障现象 | 根因定位 | 处置方案 |
| :--- | :--- | :--- |
| 同节点访问 Cilium Gateway 报 `503` 或超时 | 节点开启 Tailscale `netfilter` 导致 `net.ipv4.conf.all.src_valid_mark=1`，与 Cilium Envoy `0x200` fwmark RPF 冲突 | 节点执行 `tailscale set --netfilter-mode=off` 并持久化 `net.ipv4.conf.all.src_valid_mark=0` |
| `x509: certificate signed by unknown authority` | 私有 Harbor 或控制面使用自签 CA，客户端或集群节点未导入信任链 | 客户端配置 `AILS_CA_CERT=/path/to/ca.crt`；节点将 CA 写入系统信任目录与 `/etc/docker/certs.d/<HARBOR_HOST>/ca.crt` |
| `ails doctor` 在 `Step 3` 返回 `401` / `403` | PAT 过期、被吊销或受限于 `scopes` / `project_ids` / `allowed_cidrs` | 执行 `ails auth status -o json` 核对作用域；重签 PAT 或调整 `AILS_TRUSTED_PROXY_CIDRS` |

## 2. 异构硬件与调度故障

1. **昇腾容器无法打开 `/dev/davinci*`**：
   - 检查宿主机 `HwHiAiUser`（GID `1000` / `1001`）与驱动服务状态，确认控制面已为 Pod 注入 `supplementalGroups: [1000, 1001]`。
2. **容器内 `vllm-ascend` 报错符号缺失或 CANN 版本冲突**：
   - 宿主机 `/usr/local/Ascend` 默认挂载可能遮蔽镜像自带的高版本 CANN；在推理模板或任务配置中启用 **`host_cann: false`**（使用镜像自带 CANN）。
3. **作业长期 `Pending`**：
   - 严禁重复提卡或盲目刷日志；执行 `ails jobs diag <id> -o json` 与 `ails jobs events <id> -o json` 依次排查 `Gate` 配额拒绝（`non` 超 `deserved` / `hard` 模式耗尽）、PodGroup Gang 未齐备或 DRA `ResourceClaim` 失败。

## 3. 云端 IDE 容器异常

- **`ails` 提示 `ails CLI is unavailable in this IDE`（退出码 `127`）**：说明 Pod 初始化容器未能从 `AILS_CLI_IMAGE` 或控制面 `/v1/cli/download` 拉取二进制触发了 fail-open 占位脚本；检查容器内 `AILS_API_URL` 与网络连通性。
- **IDE 重启后 CLI 提示未登录（退出码 `3`）**：`~/.config/ails` 位于 `emptyDir: Memory` 安全内存卷，重启自动清空属预期安全设计，重新运行 `ails auth login --no-browser` 即可。

## 4. 备份与快速回滚

- **数据热备**：
  - PostgreSQL：定期使用 `pg_dump` 导出业务库；
  - SQLite（WAL 模式）：**严禁直接 `cp` 单文件**，必须执行 `sqlite3 /var/lib/ails/scheduler.db ".backup /backup/scheduler.db"`。
- **版本与运行模式回滚**：
  - K8s 指定历史 SHA 镜像回滚：`AILS_PREBUILT_IMAGE=ghcr.io/abcdqwerxsa/ails-scheduler:sha-<PREV_SHA> ./deploy/deploy.sh k8s`；
  - 从 K8s 模式切回单机 systemd：`./deploy/deploy.sh k8s-rm`。
