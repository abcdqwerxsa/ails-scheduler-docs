---
title: 计费计量、审计日志与系统白牌
description: 了解 8 维资源计量与预/后付费策略、告警通知、400 天审计日志、/console/screen 大屏与白牌定制。
sidebar:
  order: 4
---

平台治理域提供完整的计量计费、合规审计追踪、监控大屏与多客户白牌（White-Label）能力。

## 1. 8 维资源计量与预/后付费账单（`16 · Billing & Reports`）

在 `kubectl` 模式下，计量器按 `AILS_METER_INTERVAL`（默认 `300` 秒）采集活跃工作负载与网关消费数据，计费引擎（`internal/billing`）覆盖 8 项独立计费维：

| 计费维度常量 | 展示名称 | 采集来源 |
| :--- | :--- | :--- |
| `CPU` / `Mem` | CPU 核时 / 内存 GB 时 | Pod 采样周期加权均值（`hourWeight` 按实际采样占比缩放，避免短任务按整小时计费） |
| `VRAM` / `Compute` | 显存 GiB·时 / 算力核时（100%） | DRA/设备监控指标（无百分比数据时按整卡均值兼容回退） |
| `Storage` | 存储 GB 时 | 工作空间对象存储与 PVC 容量巡检 |
| `NetReq` / `PromptToken` / `CompletionToken` | 网关万次请求 / 输入 Token / 输出 Token（百万） | 推理网关 `/gw/<slug>/v1` 实时流量统计 |

- **后付费（Postpaid，默认）**：按 `workspace`、`project` 或 `user` 维度实时汇总账单，应用项目折扣率并支持 CSV/XML 导出与周期结算；
- **预付费准入拦截（Prepaid）**：`billing.GuardSubmit` 在作业提交漏斗前端检查项目余额，若 `BalanceCents <= 0` 则拦截新负载提交（**不影响已在运行中的现有负载**）。

## 2. 告警通知与合规审计（`15 · Alerts`）

- **告警规则与 PromQL 联动**：支持配置资源阈值与节点高负载告警规则；当设置 `AILS_PROMETHEUS_URL` 时自动评估 PromQL 规则并驱动 Webhook/消息通知；
- **400 天不可变操作审计**：内嵌中间件在鉴权上下文解析后记录所有变更操作、操作人、IP、目标资源与结果状态；默认保留 **`AILS_AUDIT_RETENTION_DAYS=400`** 天（设为 `0` 关闭自动清理），并自动脱敏凭据字段。

## 3. 运维大屏与系统白牌（`/console/screen` & `19 · Platform`）

- **全屏运维大屏（`/console/screen`）**：以 Swiss Industrial Silicon Blueprint 视觉呈现全局节点 GPU/NPU 拓扑背板、实时显存/温度遥测、队列水位与活跃推理吞吐；
- **系统白牌（Branding）**：管理员可在平台设置页上传或配置企业名称、Logo 与页脚信息（通过 `/v1/branding` 对登录前外壳实时生效）。
