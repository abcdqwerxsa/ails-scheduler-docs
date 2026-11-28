---
title: 平台总览与核心概念
description: 了解 AILS 异构算力与推理调度平台的核心定位、四大交互入口与异构加速架构。
sidebar:
  order: 1
---

**AILS Scheduler** 是面向 **NVIDIA GPU** 与 **昇腾 Ascend NPU** 异构集群构建的企业级 AI 算力调度与推理服务平台。平台将单二进制控制面与 Kubernetes / Volcano 批调度数据面结合，覆盖从数据标注、数据集封存、训练微调、交互式云端 IDE 到 OpenAI 兼容推理网关的全生命周期。

## 核心设计特征

1. **单控制面零外部运行时交付**：控制面由 Go 编译为单个无 CGO 静态二进制（内嵌 React Web 控制台与 SQLite/PostgreSQL 存储适配），同时对外提供 `/v1/*` 管理 API 与 `/gw/<slug>/v1` 推理代理。
2. **原生异构加速调度**：基于 Volcano 批调度器与 Kubernetes 原生 DRA（Dynamic Resource Allocation），支持 NVIDIA GPU（`hami-core-gpu.project-hami.io`）与昇腾 Ascend NPU（`npu-hamivnpucore.project-hami.io`）的整卡与细粒度显存/算力切分。
3. **四位一体开发者入口**：所有平台能力围绕同一套控制面契约暴露，支持团队成员、自动化脚本与 AI Agent 按场景自由切换：

| 交互入口 | 典型使用方 | 核心优势 |
| :--- | :--- | :--- |
| **Web 控制台**（`/console/`） | 算法研发、平台管理员 | 可视化全链路工作台、`/console/screen` 运维大屏与账户 PAT/MFA 管理 |
| **`ails` CLI** | 个人开发机、云端 IDE 终端 | 零依赖单二进制，支持 PKCE / 设备码登录、S3 分片直传与实时日志流 |
| **REST API & PAT** | CI/CD 流水线、外部系统 | 细粒度 Scope/项目/CIDR 约束的 `ails_pat_` 令牌，配套 `/v1/openapi.json` |
| **MCP Code Mode**（`ails mcp serve`） | AI Coding Agent | 恒定 3 工具（`whoami` / `search` / `execute`）+ Goja 隔离沙箱，节省 90%+ 上下文 Token |

## 业务域全景

- **数据与模型资产**：Label Studio 数据标注整合、路线 B 多桶隔离存储、Staging 并发分片直传、不可变 Seal 封存与模型血缘追踪。
- **计算工作负载**：支持自定义/分布式训练（`custom` / `train` / `distributed`）、基于 LLaMA-Factory 与 MindSpeed-LLM 的模型微调、拖拽式可视化建模以及三形态云端 IDE（Jupyter / code-server / KasmVNC）。
- **推理服务与网关**：支持 vLLM、SGLang 与 vLLM-Ascend 引擎部署、基于 QPS/NPU 的弹性扩缩容、模型路由与服务级虚拟 API Key 轮换。
- **企业治理底座**：Workspace / Project 两级租户、23 个不可变 PermissionSet、OIDC/LDAP 身份对接、Cilium Gateway + eBPF 网络限速、8 维计量计费与 400 天审计日志。

## 下一步

- 按 [5 分钟快速上手](/ails-scheduler-docs/getting-started/quickstart/) 完成 CLI 登录并提交首个验证任务；
- 查阅 [核心概念模型](/ails-scheduler-docs/getting-started/concepts/) 理解工作空间、项目、算力池与不可变版本边界。
