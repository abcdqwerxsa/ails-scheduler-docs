---
title: 核心概念模型
description: 理解 Workspace、Project、Pool/Queue、不可变数据集与工作负载类型之间的边界关系。
sidebar:
  order: 3
---

理解 AILS 的核心领域模型有助于准确划分团队权限、隔离对象存储数据并避免跨项目调度失败。

## 1. 租户与资源边界

| 概念层级 | 归属与隔离粒度 | 典型承载资源 |
| :--- | :--- | :--- |
| **Workspace（工作空间）** | 团队级隔离边界；对应独立对象存储桶 `ails-ws-<ID>` | 数据集（Datasets）、模型库（Models）、持久卷（Volumes）、标注任务、成员角色 |
| **Project（项目）** | 工作空间下的计算消费单元；绑定一个或多个算力池队列 | 训练作业、微调任务、推理服务、云端 IDE、计费账单单元 |
| **Pool / Queue（算力池与队列）** | 集群物理加速卡分区与配额边界 | 绑定节点集合、加速器资源名（如 `nvidia.com/gpu` / `huawei.com/Ascend*`）及 `deserved` / `limit` |

- **跨工作空间资产不可直接挂载**：项目只能挂载所属工作空间内的数据集、模型版本与 PVC。
- **项目归档只读态**：项目设为归档（`archived`）后禁止提交新负载，既有只读历史指标仍可审计。

## 2. 资产与不可变版本模型

为保障训练与推理实验的可复现性，AILS 对数据集与模型采用**不可变版本**契约：

1. **数据集（Staging → Seal）**：
   - 上传过程写入临时暂存区（`staging/<name>/`），支持多线程分片直传与断点续传；
   - 调用 `seal` 封存后生成只读版本号，校验和与文件清单锁定不可篡改；
   - **未封存的暂存数据禁止挂载至作业、微调或 IDE**。
2. **模型（Model & Version Lineage）**：
   - 模型容器按框架标识（`pytorch`、`safetensors`、`gguf`）管理多版本产物前缀；
   - 通过 `job_id` 与 `parent_version_id` 记录完整的微调/转换血缘链路。

## 3. 工作负载类型（Workload Forms）

平台在统一调度引擎之上抽象了 5 类作业形态：

| `type` / 形态 | 对应业务场景 | 关键调度语义 |
| :--- | :--- | :--- |
| `custom` | 通用自定义容器脚本或评估任务 | 单副本或多副本 Pod 执行，支持命令行参数与环境变量注入 |
| `train` | 单机单卡/多卡模型训练与微调 | 联动模型/数据集预热挂载与训练日志归档 |
| `distributed` | 跨节点多机分布式训练（如 PyTorch `torchrun` / MindSpeed） | Volcano PodGroup Gang 调度（`min_replicas` 全满足才启动） |
| `inference` | 常驻大模型服务（vLLM / SGLang / engine-sim） | 对接网关路由 `/gw/<slug>/v1`、健康探针与 HPA 自动扩缩 |
| `session` | 云端交互式 IDE（Jupyter / code-server / KasmVNC） | 挂载 `/work` WFFC PVC 与 `:2023` SSH 堡垒机通道 |
