---
title: 异构加速与原生 DRA 切片
description: 了解 NVIDIA HAMi DRA 与昇腾 Ascend DRA 的 ResourceClaim 设备分配、显存/算力切分与权限隔离。
sidebar:
  order: 2
---

AILS 通过 Kubernetes 原生 **DRA（Dynamic Resource Allocation）** 替代传统粗粒度 Device Plugin 整数计数，在支持整卡独占的同时提供细粒度的显存与核心算力切片调度。

## 1. 异构 DeviceClass 映射

在开启 `AILS_DRA_ENABLED=1`（且 Volcano 启用 `DynamicResourceAllocationEnable` 与 `DRAConsumableCapacityEnable`）后，调度适配器按算力池资源类型自动生成对应的 DRA 设备声明与队列维度配额：

| 加速器阵营 | 队列资源名（示例） | DRA `DeviceClass` | 队列联动容量维度 |
| :--- | :--- | :--- | :--- |
| **NVIDIA GPU** | `nvidia.com/gpu` / `volcano.sh/vgpu-number` | `hami-core-gpu.project-hami.io` | `cores.deviceclass/hami-core-gpu.project-hami.io`、`memory.deviceclass/hami-core-gpu.project-hami.io` |
| **昇腾 Ascend NPU** | `huawei.com/Ascend*` | `npu-hamivnpucore.project-hami.io` | `cores.deviceclass/npu-hamivnpucore.project-hami.io`、`memory.deviceclass/npu-hamivnpucore.project-hami.io` |

> **队列联动规则**：Volcano 的 `capacity` 插件会同时校验卡数、核心百分数（`cards × 100`）与显存上限（`memory.deviceclass/...`），确保软切片混部作业不会突破项目队列 `vram_limit_gi` 上限。

## 2. 显存与算力切分参数

提交作业或推理服务时，可按单副本声明异构切分规格：

- **整卡模式**：设置 `npus_per_replica: N`，申请完整物理加速卡；
- **显存切片**：通过 `gpu_mem_gi_per_replica`（或微调/服务 YAML 中的 `gpu_mem_gi`）指定显存 GiB 上限；
- **算力配比**：通过 `gpu_core_pct` 限制单任务占用算力核心百分比，实现开发调试或轻量推理的高密度同卡共置；
- **多卡拓扑对齐**：通过 `ails jobs diag <id> -o json` 与监控指标中的 DRA Device UUID 归因，可将容器负载精准关联到宿主机物理卡号。

## 3. 昇腾 Ascend 节点设备权限与 CANN 策略

针对昇腾 NPU 节点（如 Ascend 310P / 910 系列），平台在 Pod 注入层执行两项关键兼容治理：

1. **非 Root 设备访问权限**：平台生成的 Ascend Pod 自动注入 `supplementalGroups: [1000, 1001]`（对应宿主机 `HwHiAiUser` 设备组），使非 root 容器同样具备 `/dev/davinci*` 设备节点读写权限。
2. **宿主机 vs 容器内置 CANN（`host_cann`）**：
   - 默认或基础容器依赖宿主机 `/usr/local/Ascend` 驱动与 CANN 时保留宿主机挂载；
   - 自带高版本 CANN 工具链的镜像（如 `vllm-ascend` / `sglang-ascend` CANN 9.1 线）应在模板或任务规格中配置 `host_cann: false`（使用镜像自带 CANN），避免宿主机旧版目录覆盖容器内运行库。

## 4. 异构镜像与节点防误投红线

- **严禁跨架构混投**：CUDA 镜像不可投递至昇腾 NPU 池；CANN / `torch_npu` 镜像不可投递至 NVIDIA GPU 池；
- **受限节点保护**：承担控制面或特定兼容验证的节点不可在未核查队列配额的情况下通过节点亲和或 `gpu_uuids` 强行占卡。
