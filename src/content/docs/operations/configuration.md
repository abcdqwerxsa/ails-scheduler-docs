---
title: 服务端环境变量与配置参考
description: 按控制面、存储、调度与 DRA、网络治理、身份认证与 KMS、IDE/BuildKit 及高可用分组梳理全部环境变量。
sidebar:
  order: 2
---

以下配置项与 `internal/config/config.go` 严格对应，生产敏感值均以占位符标示（严禁硬编码真实凭据）。

## 1. 核心、数据库与调度适配器

| 环境变量 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `AILS_ADDR` | `:8080` | 控制面 HTTP/HTTPS 监听地址 |
| `AILS_DB` | `scheduler.db` | 未配置 PostgreSQL 时使用的 SQLite 文件路径 |
| `AILS_DB_DSN` | `""` | PostgreSQL 连接串（如 `host=<DB_HOST> port=5432 user=ails password=<DB_PASS> dbname=ails sslmode=require`） |
| `AILS_ADAPTER` | `mock` | 队列调度适配器：`mock`（单机开发）或 `kubectl`（生产集群） |
| `AILS_WORKLOAD_NS` | `default` | 平台工作负载与 Gateway/NetworkPolicy 所在命名空间 |
| `AILS_DRA_ENABLED` | `""` | 设为 `1` 开启 HAMi / Ascend DRA 设备声明调度 |
| `AILS_NPU_RESOURCE` | `huawei.com/Ascend910C` | 缺省加速器扩展资源名（实际按节点上报自动建池） |
| `AILS_QUOTA_MODE_DEFAULT` | `borrow` | 新建算力池默认配额模式：`borrow` 或 `hard` |
| `AILS_K8S_WATCH` | `true` | `kubectl` 模式下开启内存 Watch 缓存加速只读查询 |

## 2. 对象存储与镜像仓库

| 环境变量 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `AILS_PROFILE` | `embedded-s3` | 存储架构模式：`embedded-s3`、`external-s3` 或 `external-nfs` |
| `AILS_S3_ENDPOINT` / `AILS_S3_EXTERNAL` | `<S3_ENDPOINT>` | 集群内部 S3 地址 / 外部预签名客户端直传地址 |
| `AILS_S3_ACCESS` / `AILS_S3_SECRET` | `<S3_ACCESS>` / `<S3_SECRET>` | 平台 S3 访问凭据（生产环境须替换为强随机密钥） |
| `AILS_S3_BUCKET` / `AILS_LOGS_BUCKET` | `ails` / `ails-logs` | 全局暂存/基桶与工作负载日志归档独立桶 |
| `AILS_S3_SECURE` / `AILS_S3_CACERT_FILE` | `0` / `""` | 设为 `1` 开启 S3 TLS 并校验 `AILS_S3_CACERT_FILE` 证书 |
| `AILS_HARBOR_ENDPOINT` / `AILS_HARBOR_REF_HOST` | `""` | 私有 Harbor API 地址与集群内镜像拉取主机地址 |

## 3. 认证、安全加密与 KMS

| 环境变量 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `AILS_ADMIN_PASSWORD` | 随机生成 | 初始管理员口令（为空时首次启动随机生成并打印一次） |
| `AILS_TLS_CERT` / `AILS_TLS_KEY` | `""` | 同时设置时控制面启用 HTTPS 并下发 `Secure` Cookie + HSTS |
| `AILS_SECRET_KEY` / `AILS_SECRET_KEYS` | `""` | 32 字节 Base64 AES 密钥或多版本 KMS 密钥环（`kid:b64,...`） |
| `AILS_SECRET_KEY_ACTIVE` / `AILS_SECRET_KEYRING_FILE` | `""` | 当前激活密钥版本 ID 与外部密钥环文件 |
| `AILS_SESSION_TTL_MIN` / `AILS_PASSWORD_MAX_AGE_DAYS` | `720` / `90` | Cookie 滑窗会话时长（分钟）与改密提醒周期（天） |
| `AILS_TRUSTED_PROXY_CIDRS` | `""` | 允许解析 `X-Forwarded-For` 的受信任反代 CIDR 列表 |
| `AILS_AUTH_OIDC_ISSUER` 等 | `""` | OIDC / LDAP 外部身份源配置；`AILS_ALLOW_EXTERNAL_PAT` 默认 `true` |

## 4. 网络治理、IDE、BuildKit 与 HA Lease

| 环境变量 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `AILS_NET_ALLOW_CIDRS` | `<CLUSTER_POD_CIDR>,<LAN_CIDR>` | 出入站默认放行 CIDR 白名单 |
| `AILS_NET_DEFAULT_INGRESS_BW` / `EGRESS_BW` | `100M` / `50M` | Cilium eBPF Pod 默认入/出站带宽上限 |
| `AILS_GATEWAY_ADDR` / `AILS_GATEWAY_TLS_SECRET` | `""` | Cilium Gateway 入口地址与 `:443` HTTPS TLS Secret |
| `AILS_IDE_SSH_HOST` / `AILS_IDE_BASTION_ADDR` | `<HOST_IP>` / `:2023` | IDE SSH 堡垒机外部连接主机与本地监听端口 |
| `AILS_IDLE_TTL_MIN` / `AILS_CLI_IMAGE` | `480` / `""` | 云端 IDE 闲置自动回收分钟数与 `init-ails-cli` 镜像 |
| `AILS_BUILDKIT_IMAGE` / `AILS_BUILD_CLI_IMAGE` | `harbor.example.com/ails/...` | Rootless BuildKit 构建器与内置构建 CLI 镜像 |
| `AILS_HA_ENABLED` / `AILS_LEASE_NAME` | `0` / `ails-scheduler-leader` | 启用多副本 PostgreSQL + K8s Lease 选主高可用 |
| `AILS_PROMETHEUS_URL` / `AILS_LS_URL` | `""` | Prometheus PromQL 告警地址与 Label Studio 基地址 |
