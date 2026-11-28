---
title: 异构算力与推理镜像矩阵
description: 查看推理、微调、基础 PyTorch 与模型评估镜像的版本锁定矩阵及双 CANN 基线治理策略。
sidebar:
  order: 3
---

为保证昇腾 Ascend NPU 与 x86/ARM 异构环境的栈兼容性，`docs/image-matrix.md` 与 `deploy/images/` 锁定了各业务档位镜像的 CANN、PyTorch、`torch_npu` 与 Python 版本锚点。

## 1. 版本锁定矩阵

| 镜像名 | Tag 约定 | CANN | torch | torch_npu | Python | 适用档位与说明 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `ails/engine-sim` | `:1` | — | — | — | 3.11 | 无硬件 mock 推理引擎（OpenAI 接口 + `/metrics`，用于开发管线验证） |
| `ails/vllm-ascend` | `v0.23.0.post1-cann9.1.0` | **9.1.0** | 2.10.0 | 2.10.0.post4 | 3.11 | 昇腾 NPU 默认推理档（含 310P 预设 `vllm-ascend-310p`） |
| `ails/sglang-ascend` | `v0.5.22-cann9.1.0` | **9.1.0** | 2.10.0 | 2.10.0.post4 | **仅 3.11** | 昇腾并列推理档（含 `triton-ascend`、`memfabric-hybrid` 与 `sgl-kernel-npu`） |
| `ails/llamafactory-npu` | `0.9.5-cann9.1.0` | **9.1.0** | 2.10.0 | 2.10.0.post4 | 3.11 | 微调易用档（SFT/RM/DPO × Full/Freeze/LoRA） |
| `ails/pytorch-npu` | `9.1.0-torch2.10` | **9.1.0** | 2.10.0 | 2.10.0.post4 | 3.11 | 通用 PyTorch 昇腾基础镜像 |
| `ails/mindspeed-llm` | `26.0.0-cann9.0.0` | **9.0.0** | 2.7.1 | 26.0.0 | 3.11 | 大规模分布式微调档（配套 `core_r0.12.1`） |
| `ails/evalscope` | `0.1.0-cann9.1.0` | **9.1.0** | 2.10.0 | 2.10.0.post4 | 3.11 | 昇腾首选评估镜像（ModelScope EvalScope） |
| `ails/aisbench` / `lm-eval` | `0.1.0-cann9.1.0` | **9.1.0** | 2.10.0 | 2.10.0.post4 | 3.11 | 能力评测与社区标准评估档 |
| `ails/llama-cpp-convert` | `0.1.0` | — | — | — | 3.11 | 纯 CPU HF → GGUF 权重格式转换 |

## 2. 双 CANN 基线策略

- **CANN 9.1.0 主线**（`vllm-ascend`、`sglang-ascend`、`pytorch-npu`、`llamafactory-npu`）：四个镜像共享同一 PyTorch 2.10 + CANN 9.1 底座，升级时同批次重建与冒烟；
- **CANN 9.0.0 独立线**（`mindspeed-llm`）：严格跟随 MindSpeed-LLM 官方配套表，独立维护不与 9.1 线混用。

## 3. 构建与分发命令

```sh
# x86 本地模拟推理镜像
make -C deploy/images engine-sim

# aarch64 昇腾镜像构建（跨架构环境需开启 qemu binfmt）
make -C deploy/images vllm-ascend

# 离线导出并分发至目标节点或推送私有 Harbor（harbor.example.com）
make -C deploy/images save-all | ssh root@<NODE_IP> docker load
```

> 使用 GitHub Actions 的 `images` 工作流可自动构建并推送 `ails-engine-sim`、`ails-eval-sim`、`ails-ide-sshd` 与 `ails-ide-kasmvnc` 等轻中量辅助镜像。
