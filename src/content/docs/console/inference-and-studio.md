---
title: 推理服务、网关路由与 AI 工坊
description: 掌握 vLLM / SGLang 推理部署、OpenAI 兼容网关 /gw/<slug>/v1、虚拟 Key 轮换与 AI 工坊在线对话调试。
sidebar:
  order: 6
---

**推理服务（`07 · Inference`）** 与 **AI 工坊（`21 · AI Studio`）** 打通模型从版本注册到生产级高并发服务暴露的全链路。

## 1. 模型服务部署与弹性扩缩容

在控制台部署或调用 `ails services deploy` 时，支持选择已注册的模型版本（`model_version_id`）、预设推理引擎模板或自定义镜像：
- **多引擎支持**：NVIDIA CUDA（vLLM / SGLang）、昇腾 Ascend 310P / 910（`vllm-ascend`、`sglang-ascend`，含内置 `vllm-ascend-310p` 模板）以及无硬件开发模拟引擎 `ails/engine-sim`；
- **并行与副本配置**：按模型规模配置张量并行（`tp`）、流水线并行（`pp`）、初始副本数（`replicas`）以及按需挂载工作空间 PVC 卷（`volume_mounts`）；
- **自动扩缩容**：开启 `auto_scale` 并设置 `min_replicas` / `max_replicas`、QPS 阈值或加速器利用率阈值，按实时负载自动伸缩副本。

## 2. 统一推理网关与路由（`/gw/<slug>/v1`）

所有就绪的推理服务均通过控制面内置网关与 Cilium Gateway API 统一对外暴露，避免业务方直连 Pod IP：

- **OpenAI 兼容接口**：服务自动获得 `/gw/<slug>/v1` 基础路径，原生兼容 `/v1/chat/completions`、`/v1/completions` 与 `/v1/models`；
- **双轨鉴权模式**：
  1. **服务级 API Key**（`/v1/services/{id}/keys`）：支持 **虚拟 Key（`virtual`，默认）** 与 **引擎原生 Key**。虚拟 Key 由网关层在请求转发前校验并支持零停机在线编辑、轮换、彻底删除已吊销 Key 以及单服务视图过滤隐藏已吊销条目；
  2. **平台用户 PAT（`ails_pat_*`）**：受项目权限与 `scopes` 校验的个人访问令牌，方便内部研发成员快速调试。
- **网关限流与计量**：网关实时统计 Prompt/Completion Token 数与万次请求数，同步汇入服务监控图表与计费计量流水。

## 3. AI 工坊（AI Studio `#/chat`）

AI 工坊为已上线的推理服务提供独立交互式对话测试页面（`#/chat`）：
- 支持多模型服务切换、流式（SSE）响应渲染与推理耗时/Token 吞吐统计；
- 支持系统提示词（System Prompt）与温度/Top-P 参数实时调优；
- 内置模型接入代码片段生成器，一键复制含 `/gw/<slug>/v1` 地址与脱敏 Key 占位符的 `curl` / Python OpenAI SDK 调用示例。
