---
title: 生产部署与基础设施指南
description: 全新集群基础设施初始化（k3s / Cilium / Volcano / DRA / MinIO）、控制面容器化发布与上线验收手册。
sidebar:
  order: 1
---

本文档面向全新集群搭建与现有生产环境发版，涵盖基础设施底座、自动化初始化脚本（`deploy/bootstrap.sh`）、控制面容器化部署与上线验收回滚。

## 1. 基础设施栈全景

| 层级 | 组件 | 规范要求 | 说明 |
| :--- | :--- | :--- | :--- |
| **集群底座** | Kubernetes / k3s | v1.36.5+ | 至少 1 控制面节点 + 1..N 算力节点 |
| **容器网络** | Cilium CNI | 1.20.4+ | 开启 `kubeProxyReplacement`、Gateway API（共享 `Gateway/ails`）、NetworkPolicy 与 BandwidthManager |
| **默认存储** | Local-Path / CSI | — | 必须存在默认 `StorageClass`，供控制面 PVC、MinIO PVC 与 IDE WFFC PVC 使用 |
| **批调度器** | Volcano | **v1.16.0+** | 启用原生 DRA：`DynamicResourceAllocationEnable: true` 与 `DRAConsumableCapacityEnable: true` |
| **GPU 生态** | NVIDIA GPU Operator + HAMi DRA | GPU Operator v26.7+ / HAMi DRA 0.2.3+ | 发布 `DeviceClass/hami-core-gpu.project-hami.io` |
| **NPU 生态** | Ascend Driver/CANN + Ascend DRA | CANN 9.0.1+ / Ascend DRA 0.2.0+ | 发布 `DeviceClass/npu-hamivnpucore.project-hami.io` |
| **对象存储** | MinIO（S3 兼容） | TLS 或集群内 HTTP | 多桶隔离 `ails-ws-<ID>`，保留 `staging/` |
| **数据库** | PostgreSQL（推荐）或 SQLite | PG 15/16+ | 通过 `AILS_DB_DSN` 启用 PostgreSQL（`pgx` 驱动）；未设置时落盘 SQLite-on-PVC |

## 2. 宿主机前置条件

1. **k3s 与 Cilium 共存**：仅在 **Server 节点** `/etc/rancher/k3s/config.yaml` 写入 `flannel-backend: none`、`disable-network-policy: true`、`disable-kube-proxy: true`，并将所有节点 `/var/lib/rancher/k3s/agent/etc/cni/net.d` 软链至 `/etc/cni/net.d`。
2. **私有镜像仓库 CA 同步**：若使用自签 Harbor（如 `https://harbor.example.com:30443`），**所有节点** 均须写入系统信任目录与 `/etc/docker/certs.d/<HARBOR_HOST>/ca.crt`。
3. **节点级加速驱动**：NVIDIA 节点部署 `gpu-operator`；昇腾节点安装宿主机驱动/CANN 并确保 `HwHiAiUser`（GID `1000`、`1001`）就绪。

## 3. 一键基础设施初始化（`deploy/bootstrap.sh`）

```sh
export KUBECONFIG=~/.kube/ails.yaml
./deploy/bootstrap.sh --all
```

也可幂等分步执行：`--step check`、`--step volcano`、`--step minio`、`--step monitoring`、`--step npu-exporter`、`--step deploy`。首次运行若未预设口令，会自动以 `0600` 权限生成随机凭据至 `.env.bootstrap`（严禁提交到仓库）。

## 4. 控制面发布与上线验收

推荐使用 GitHub Actions 多架构预构建镜像（`linux/amd64` + `linux/arm64`）配合 Helm 或 `deploy/deploy.sh k8s` 部署：

```sh
export AILS_DB_DSN='host=<DB_HOST> port=5432 user=ails password=<DB_PASSWORD> dbname=ails sslmode=require'
export AILS_ADMIN_PASSWORD='<ADMIN_PASSWORD>'
export AILS_SECRET_KEY='<BASE64_32B_SECRET_KEY>'
export AILS_S3_ACCESS='<S3_ACCESS_KEY>'
export AILS_S3_SECRET='<S3_SECRET_KEY>'
export AILS_S3_ENDPOINT='minio.ails-system.svc.cluster.local:9000'
export AILS_S3_EXTERNAL='s3.example.com:9000'
export AILS_GATEWAY_ADDR='<GATEWAY_IP>'
export AILS_ADDR_URL='https://ails.example.com'

AILS_USE_GHCR=1 ./deploy/deploy.sh k8s
```

### 核心 Manifest 约束
- **SQLite 模式下严格单副本 + `Recreate`**：未启用 PostgreSQL + Lease HA 时禁止多副本或 `RollingUpdate`；
- **`hostNetwork: true`**：保障 `:2023` 内嵌 IDE SSH 堡垒机裸 TCP 通道稳定可达；
- **验收检查**：核对 `kubectl -n ails-system get pods,svc` 与 `curl -sk https://<HOST_IP>:8080/v1/branding`，登录 `/console/` 与 `/console/screen` 确认算力池同步正常。
