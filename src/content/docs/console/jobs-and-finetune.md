---
title: 训练作业与模型微调
description: 在控制台或 YAML 中提交自定义/分布式训练作业与 LLaMA-Factory / MindSpeed-LLM 微调任务并排障。
sidebar:
  order: 3
---

在 **微调训练（`04 · Fine-Tuning`）** 与作业管理视图中，研发成员可提交单卡、多卡与跨节点分布式训练负载，并查看实时指标曲线与 5 阶段调度诊断。

## 1. 训练作业表单与模板

提交作业时需选定目标 **算力池（Pool）**、工作负载形态（`custom` / `train` / `distributed`）、镜像及资源配额：

- **计算资源**：副本数（`replicas`）、最小可用副本数（`min_replicas`）、单副本加速卡数（`npus_per_replica`）、CPU 核数、内存（GiB）以及可选 DRA 显存切分（`gpu_mem_gi_per_replica`）。
- **调度策略**：优先级（`priority`）与可抢占档位（`non` / `semi` / `preemptible`）。
- **资产与卷挂载**：关联已封存的数据集版本、基座模型版本及工作空间 PVC 持久卷。
- **日志独立归档**：历史运行日志可自动归档至独立对象存储桶（`AILS_LOGS_BUCKET`），作业销毁后仍可审计回溯。

## 2. 模型微调（Fine-Tuning）

微调模块在底层训练作业之上封装了开箱即用的框架预设与超参表单：

| 配置维度 | 可选值与说明 |
| :--- | :--- |
| **微调模板（`template`）** | `llamafactory`（默认，适配 Atlas/CUDA SFT/DPO/RM）、`mindspeed-llm`（昇腾大规模并行）、`custom` |
| **微调算法（`method`）** | `lora`（默认）、`qlora`、`dora`、`pissa`、`loraplus`、`rslora`、`full`（全参微调） |
| **资产绑定** | 强制绑定已封存的 `dataset_version`、`base_model_version` 与目标 `output_model` |
| **超参注入** | 键值对注入（如 `learning_rate`、`num_train_epochs`），默认超时保护 `AILS_FINETUNE_TIMEOUT_MIN=4320`（72 小时） |

运行期间支持 **实时 Loss / 吞吐曲线** 观测，以及 `pause`（暂停）、`resume`（恢复）、`stop`（停止）和 `start`（重启）全生命周期控制。

## 3. 负载诊断与故障定位

当负载处于 `Pending` 或 `Failed` 时，控制台负载详情页与 `ails jobs diag <id>` 提供统一 5 阶段排障视图：
1. **Admission（控制面准入）**：检查项目余额与借用/抢占策略；
2. **PodGroup（Volcano 批调度）**：核实 `minMember` 满足度与队列排队位次；
3. **Node / Partition Match**：排查节点污点、标签与硬件分区匹配；
4. **DRA ResourceClaim**：检查 HAMi / Ascend DRA 设备声明绑定结果；
5. **Pod Container & Events**：展示镜像拉取错误（`ImagePullBackOff`）、`OOMKilled` 退出码及实时事件，避免全量翻找日志。
