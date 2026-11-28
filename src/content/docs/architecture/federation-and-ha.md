---
title: 多集群联邦与控制面高可用
description: 了解多集群联邦调度四大放置策略、PostgreSQL + Kubernetes Lease 选主高可用与 Watch 缓存机制。
sidebar:
  order: 3
---

为支持多物理集群扩展与控制面不停机运维，AILS 在控制面与调度层内置了联邦放置策略、Watch 内存缓存与基于 Lease 的高可用选主机制。

## 1. 多集群联邦调度策略（`internal/sched/federation.go`）

当项目绑定多个跨越不同集群的算力池时，联邦选择器先过滤掉非 `active` 池以及处于 `offline` / `cordoned` 状态的集群（并将 `degraded` 集群降权到健康集群之后），再按配置策略挑选目标池：

| 策略常量 | 行为逻辑 | 适用场景 |
| :--- | :--- | :--- |
| **`explicit`**（默认） | 必须显式指定 `pool_id`，或当项目仅绑定单一健康池时自动选用 | 确定性算力隔离、异构硬件精确绑定 |
| **`least_loaded`** | 优先选择健康且 `FreeCards` 及空闲比例最高的算力池 | 多集群负载均衡，降低局部集群排队延迟 |
| **`binpack`** | 优先选择恰好可容纳需求（`FreeCards >= needCards`）且剩余余量最小的池 | 提升整卡/整机装箱率，减少碎片化为多卡大模型留出整机空间 |
| **`failover`** | 按池绑定顺位挑选首个健康且可容纳目标负载的算力池 | 主备集群容灾与边缘算力溢出兜底 |

> 若全部候选集群均不可用，调度器返回 `no healthy pool available across federated clusters`；若健康池当前均未达到 `needCards` 空闲量，则退化选出最佳健康池交由 Volcano / 配额队列排队等待。

## 2. 控制面高可用（PostgreSQL + K8s Lease）

控制面包含约 10 个后台对账、存储巡检、计量采集与状态同步协程。不同部署模式对应的可用性策略如下：

- **SQLite 单副本模式（默认开发/中小集群）**：
  - 未配置 `AILS_DB_DSN` 时落盘 SQLite（挂载 RWO PVC，启用 WAL + `busy_timeout=5000` + `_txlock=immediate`）。
  - Kubernetes Deployment 必须采用 **`replicas: 1`** 与 **`strategy: Recreate`**，防止双副本抢写文件锁。
- **PostgreSQL + HA 选主模式（生产推荐）**：
  - 配置 `AILS_DB_DSN` 连接高可用 PostgreSQL（使用纯 Go `pgx` 驱动，连接池上限 20）。
  - 启用 `AILS_HA_ENABLED=1` 后，控制面通过 Kubernetes `coordination.k8s.io/v1` Lease 对象进行分布式选主（默认 `AILS_LEASE_NAME=ails-scheduler-leader`，租约时长 `15s`、续约周期 `10s`、重试间隔 `2s`），确保仅由 Leader 实例驱动后台调度对账循环。

## 3. K8s Watch 内存加速（`AILS_K8S_WATCH`）

在 `kubectl` 适配器模式下，控制面默认启用 `AILS_K8S_WATCH=true` 的 `ClusterCache` 内存 Watch 缓存。高频只读查询（节点状态、Pod 列表、事件流、Queue 状态）直接命中本地内存快照，避免每次 API 请求 fork `kubectl` 进程导致控制面 CPU 抖动。
