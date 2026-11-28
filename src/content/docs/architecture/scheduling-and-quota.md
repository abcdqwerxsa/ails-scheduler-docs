---
title: 调度引擎、借用与抢占机制
description: 深入理解 Volcano 批调度、可抢占性三档与借用耦合（Gate / SelectReclaimTargets）及 Pending 诊断。
sidebar:
  order: 1
---

AILS 的作业调度在控制面准入（`internal/sched`）与数据面批调度（Volcano `scheduling.volcano.sh/v1beta1`）之间形成双层协同。

## 1. 算力池配额模式：`borrow` vs `hard`

每个绑定到项目的队列单元（`QuotaCell`）包含三个核心整型指标：

- **`allocated`**：项目当前在目标算力池已占用的加速卡数（或等价卡数）。
- **`deserved`**：项目的保障应得配额（平台承诺优先满足的卡数底线）。
- **`limit`**：项目在空闲借用模式下允许冲高的硬上限（当集群池有空闲卡时可超出 `deserved` 借用至 `limit`）。

算力池支持两种全局/池级配额模式（可通过 `AILS_QUOTA_MODE_DEFAULT` 与池配置切换）：
- **`borrow`（默认）**：允许项目在满足可抢占约束前提下向池内空闲配额借用算力直至 `limit`。
- **`hard`**：严格硬配额模式，所有作业的累计占用均不得超过项目 `deserved`。

## 2. 可抢占性三档与准入规则（`sched.Gate`）

提交作业时需声明 `preemptibility` 档位，直接决定其借用资格与被回收保护等级：

| `preemptibility` | 能否借用超额（`> deserved`） | 回收保护底线 | 适用场景 |
| :--- | :--- | :--- | :--- |
| **`non`**（不可抢占） | **禁止**（`projected > deserved` 直接拦截） | 全量受保护 | 关键推理服务、长周期重要训练底线 |
| **`semi`**（半可抢占） | 允许（`borrow` 模式下可达 `limit`） | 保留 `min_replicas × npus_per_replica` 不被回收 | 弹性训练或可容忍缩容副本的分布式实验 |
| **`preemptible`**（可抢占） | 允许（`borrow` 模式下可达 `limit`） | 无保护底线（超额部分随时可回收） | 离线评估、短时调试与低成本吞吐任务 |

当项目请求被 `Gate` 拦截时，会生成对应原始原因并映射至 `pending_reason` 分类：
- `non-preemptible request exceeds project deserved`（不可抢占任务超出了 `deserved`）；
- `request exceeds project limit (borrowing ceiling)`（超出项目借用上限 `limit`）；
- `pool is in hard-quota mode and project deserved is exhausted`（硬配额模式下 `deserved` 已用尽）。

## 3. 缺口回收算法（`SelectReclaimTargets`）

当其他项目提交保障配额内的任务而算力池出现卡数缺口（`deficit`）时，调度器严格按以下确定性顺序筛选超额借用负载进行回收（`Reclaim`），确保**绝不侵犯任何项目的 `deserved` 底线**：

1. **超额量优先**：优先回收 `OverQuotaUsed = max(0, allocated - deserved)` 最大的项目；
2. **可抢占等级优先**：同项目内先回收 `preemptible`，再回收 `semi`（且保留其 `min_replicas` 下限）；`non` 永不进入回收清单；
3. **优先级与确定性兜底**：按 `priority` 从低到高、再按 `job.ID` 从小到大排序；每次扣减项目剩余可回收额度，直至满足 `deficit`。

## 4. Volcano PodGroup 与 Gang 调度

- 数据面为每个作业生成对应的 `Volcano Queue` 与 `PodGroup`（`minMember` 对齐 `min_replicas`）。
- 只有当所有必需副本的资源（含 CPU、内存及 DRA 加速卡声明）在集群内同时可满足时，Volcano 才放行整组绑定，防止分布式作业只启动部分 Worker 导致死锁占卡。
- 使用 `ails jobs diag <job-id> -o json` 可一次性查看「准入状态 → PodGroup → 硬件资源匹配 → DRA ResourceClaim → 镜像拉取」5 阶段诊断明细。
