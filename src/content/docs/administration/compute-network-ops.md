---
title: 算力池、节点运维与网络治理
description: 了解集群资源同步、节点维护排水与自动隔离、Cilium NetworkPolicy 与 eBPF 带宽 QoS 治理。
sidebar:
  order: 3
---

平台治理域为基础设施管理员提供统一的算力池调度配额控制、节点健康巡检与 Cilium eBPF 网络策略编排能力。

## 1. 算力池、队列与节点运维

在 **集群概览（`11`）**、**全局负载管理（`12`）** 与 **算力与队列（`13`）** 页面中，管理员可执行以下日常运维：

- **节点自动同步**：后台同步器按 `AILS_CLUSTER_SYNC_INTERVAL`（默认 `60` 秒）与 `AILS_EVENT_SYNC_INTERVAL`（默认 `30` 秒）对齐集群节点加速器容量、DRA 资源片及运行中 Pod 状态；
- **多维度算力配额配置**：按项目维护队列单元（`QuotaCell`）的 `deserved`、`limit`、CPU/内存上限与 `vram_limit_gi`；
- **节点维护与排水**：支持对异常物理节点执行 `maintenance` 维护标记与 `drain` 安全排水（`POST /v1/pools/{id}/drain`）；
- **异常自动隔离与高负载告警**：
  - 设置 `AILS_NODE_AUTO_QUARANTINE=1` 后，检测到关键硬件故障的节点将被自动隔离防止继续调度新任务；
  - 当节点加速器利用率超过 `AILS_NODE_ALERT_THRESHOLD`（默认 `90%`）时触发告警并推送至配置的通知渠道（`AILS_NODE_ALERT_CHANNEL`）。

## 2. Cilium 网络治理与 eBPF QoS（`14 · Network Governance`）

基于 Cilium CNI 的 eBPF 数据面，平台实现无需重启 Pod 的动态网络隔离与带宽治理：

1. **租户网络隔离与 ACL**：
   - 在指定工作负载命名空间（`AILS_WORKLOAD_NS`）内下发 `NetworkPolicy` / `CiliumNetworkPolicy`；
   - 默认放行列表由 `AILS_NET_ALLOW_CIDRS` 控制，确保控制面与集群内部 DNS/存储服务可达，同时阻断跨租户横向嗅探。
2. **Pod 级带宽 QoS 限速**：
   - 依托 Cilium eBPF `BandwidthManager`，控制面为工作负载注入默认入/出站带宽上限（`AILS_NET_DEFAULT_INGRESS_BW=100M`、`AILS_NET_DEFAULT_EGRESS_BW=50M`，支持按队列或服务覆写），防止单个大流量模型下载或日志拉取打满节点物理网卡。
3. **Gateway API 统一入口**：
   - 推理服务通过共享 `Gateway/ails` 暴露；配置 `AILS_GATEWAY_TLS_SECRET` 后自动开启 `:443` HTTPS TLS 终结。
