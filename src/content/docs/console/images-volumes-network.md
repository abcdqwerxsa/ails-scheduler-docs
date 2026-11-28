---
title: 镜像仓库、存储卷与项目网络
description: 了解 Rootless BuildKit 镜像构建、Harbor 目录、RWX/RWO 持久卷管理与项目级网络访问控制。
sidebar:
  order: 7
---

除训练与推理核心任务外，研发成员可在工作台自助完成定制镜像构建、共享存储卷维护与服务网络暴露配置。

## 1. 镜像仓库与 Rootless BuildKit 构建（`08 · Registry`）

- **私有 Harbor 集成**：配置 `AILS_HARBOR_ENDPOINT` 后，工作台按 Workspace 展示可用镜像列表，并支持按成员权限签发 Harbor 推送凭证；
- **云端无 Root 构建工作台**：集成无特权 Rootless BuildKit（`AILS_BUILDKIT_IMAGE`）与上下文上传（`AILS_BUILD_UPLOAD_MAX_MB` 默认 `512 MB`），支持从 Dockerfile 直接构建项目专属训练或推理镜像并推送至目标仓库；
- **并发与队列护栏**：平台通过 `AILS_BUILD_MAX_CONCURRENT`（默认 `2`）、单空间并发 `AILS_BUILD_MAX_PER_WORKSPACE`（默认 `1`）、队列长度上限 `AILS_BUILD_MAX_QUEUE`（默认 `30`）及缓存 GC 阈值控制构建资源占用，并在云端 IDE 开启 `enable_build` 时提供开发内联构建 sidecar 能力。

## 2. 持久卷管理（`09 · Volumes`）

持久卷（PVC）归属于 Workspace，可跨多个 IDE、训练作业与推理服务复用：
- **存储类探测**：通过页面或 `ails volumes storage-classes` 查询集群可用 `StorageClass` 及其支持的访问模式（`RWX` 多节点共享读写 vs `RWO` 单节点独占读写）；
- **在线扩容（仅允许调大）**：支持在不销毁数据的前提下对支持动态扩容的 PVC 执行扩容（`ails volumes expand <id> --capacity-gi <new>`），受工作空间存储卷总配额 `volume_quota` 约束；
- **安全删除**：若持久卷仍被运行中的作业或 IDE 引用，控制面将阻止直接删除以保护业务数据。

## 3. 项目网络与服务暴露（`10 · Project Network`）

在项目级网络视图中，项目成员可查看当前项目的网络隔离策略与服务访问入口：
- **服务暴露端点**：查看通过 Cilium Gateway（`Gateway/ails`）发布的 `HTTPRoute` 地址（由 `AILS_GATEWAY_ADDR` 与 `AILS_GATEWAY_TLS_SECRET` 控制 HTTPS `:443` 终结）；
- **白名单与访问路径**：查阅当前项目生效的出/入站网络策略状态及默认放行服务范围（具体租户隔离开关与带宽 QoS 上限由平台管理员在平台治理域统一配置）。
