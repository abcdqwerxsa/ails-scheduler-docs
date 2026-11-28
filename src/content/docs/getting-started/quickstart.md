---
title: 5 分钟快速上手
description: 从获取 ails CLI、完成终端认证、校验算力配额到提交首个验证作业的完整流程。
sidebar:
  order: 2
---

本指南带你使用 `ails` CLI 在 5 分钟内完成平台认证、算力配额核查与首个容器作业提交。若你正在平台云端 IDE 容器内操作，`/usr/local/bin/ails` 与内置 Skill 已随容器自动挂载，可直接跳过安装步骤。

## 1. 获取并校验 `ails` CLI

从平台控制面静态分发端点获取对应操作系统与 CPU 架构的二进制文件：

```sh
# Linux / macOS 示例（请按实际环境替换 OS 与架构）
curl -fsSL https://ails.example.com/v1/cli/download/linux/amd64 -o ails
chmod +x ails && sudo mv ails /usr/local/bin/ails
ails version -o json
```

> 若集群使用内部私有 CA 签发的 HTTPS 证书，请先将根证书配置到 `AILS_CA_CERT` 环境变量或执行 `ails config set ca_cert /path/to/ca.crt`，**不要**在生产环境默认跳过 TLS 校验。

## 2. 终端登录与上下文设定

根据当前终端是否具备本地浏览器环境选择对应登录方式：

```sh
# 个人开发机（自动唤起浏览器 PKCE 授权）
ails auth login --server https://ails.example.com

# 云端 IDE / SSH 无浏览器环境（输出 8 位设备短码与授权链接）
ails auth login --server https://ails.example.com --no-browser
```

登录完成后确认身份、工作空间与默认项目：

```sh
ails auth status -o json
ails context -o json
# 按需绑定默认工作空间与项目
ails context set --workspace <WORKSPACE_ID> --project <PROJECT_ID>
```

如遇连通性或证书异常，运行内置 5 步体检工具定位阶段根因：

```sh
ails doctor -o json
```

## 3. 核查算力池配额

提交任何计算负载前，先确认项目绑定算力池的加速卡类型（NVIDIA GPU 与昇腾 Ascend NPU 镜像不可混用）以及队列配额余量：

```sh
ails pools list -o json
ails pools quotas -o json
```

重点关注返回 JSON 中的 `queues[].partition_key`、`allocated`、`deserved`、`limit` 及 `storage.remaining_bytes`。

## 4. 提交验证作业并查看日志

编写最小作业规格文件 `hello-job.yaml`（严格模式校验，未知字段会立即拒绝）：

```yaml
project_id: 1
pool_id: 1
type: custom
replicas: 1
min_replicas: 1
npus_per_replica: 0
cores_per_replica: 1
mem_gi_per_replica: 2
priority: 50
preemptibility: preemptible
image: harbor.example.com/library/alpine:3.20
args:
  - sh
  - -c
  - "echo AILS scheduler ready && date"
```

提交作业并追踪状态与尾行日志：

```sh
ails jobs submit -f hello-job.yaml -o json
ails jobs get <JOB_ID> -o json
ails jobs logs <JOB_ID> --tail 100
```

若作业长时间处于 `pending`，请执行 `ails jobs diag <JOB_ID> -o json` 与 `ails jobs events <JOB_ID> -o json` 查看调度与 DRA 分配详情。
