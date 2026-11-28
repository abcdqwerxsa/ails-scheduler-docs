---
title: ails CLI 命令与退出码参考
description: ails 全部 16 个顶级命令族、全局参数、环境变量优先级及确定性退出码（0–8, 130）完整参考。
sidebar:
  order: 2
---

本参考与 `ails` CLI（`internal/cli/cmd/` 与 `internal/cli/exitcode/`）源码实现保持 1:1 对齐，适合终端日常操作与脚本/Agent 自动化集成。

## 1. 全局 Flags 与环境变量对照

| 命令行 Flag | 环境变量 | 说明 |
| :--- | :--- | :--- |
| `--profile <name>` | `AILS_PROFILE` | 指定配置 Profile（默认 `current_profile` 或 `default`） |
| `--server <url>` | `AILS_API_URL` | 管理面 API 根地址（如 `https://ails.example.com`） |
| *(无命令行 Flag)* | `AILS_TOKEN` | 个人访问令牌 `ails_pat_*`（禁止走命令行参数以防 `ps` 泄露） |
| `--ca-cert <pem-path>` | `AILS_CA_CERT` | 自签 TLS 额外信任的 CA 证书文件路径 |
| `--workspace <id>` | `AILS_WORKSPACE_ID` | 目标工作空间 ID（控制数据集、模型、持久卷默认归属） |
| `--project <id>` | `AILS_PROJECT_ID` | 目标项目 ID（控制作业、微调、推理服务、IDE 默认归属） |
| `-o, --output <fmt>` | — | 输出格式：`table`（默认）、`json`（自动化必选）、`yaml` |
| `--verbose` | — | 向 `stderr` 输出脱敏后的 HTTP 请求耗时追踪 |
| `--insecure-skip-tls-verify` | — | 跳过服务端 TLS 校验（生产严禁默认开启） |
| — | `AILS_IDE_ID` | 云端 IDE 容器内自动注入的实例标识 |

## 2. 16 个顶级命令族全览

| 顶级命令（别名） | 子命令清单 | 核心用途与关键参数 |
| :--- | :--- | :--- |
| **`auth`** | `login`, `status`, `logout`, `token` | 登录鉴权、身份自省（`status -o json`）、注销吊销；Agent 禁用 `token` |
| **`config`** | `list`, `set`, `get`, `use`, `remove` (`rm`) | 管理多 Profile 配置（`set` 仅接受 `server`, `ca_cert`, `workspace_id`, `project_id`, `current_profile`） |
| **`context`** | *(根命令)*, `set`, `clear` | 查看、切换并持久化默认 `--workspace` 与 `--project` |
| **`doctor`** | *(无子命令)* | 5 步连接、TLS 与 API 目录健康自检 |
| **`jobs`** | `list` (`ls`), `get`, `submit` (`create`), `batch-submit`, `stop`, `batch-stop`, `archive`, `delete` (`rm`), `logs`, `events`, `diag` | 作业全生命周期管理、`diag <id>` 5 阶段诊断与 `--tail` / `--follow` 日志 |
| **`finetune`** (`ft`) | `list` (`ls`), `get`, `submit` (`create`), `start`, `stop`, `pause`, `resume`, `delete` (`rm`), `logs`, `metrics`, `events` | 模型微调提交（`llamafactory` / `mindspeed-llm` / `custom`）与 Loss 指标追踪 |
| **`services`** (`svc`) | `list` (`ls`), `get`, `deploy` (`create`), `start`, `stop`, `scale`, `delete` (`rm`), `logs`, `events`, `keys`, `endpoints` | 推理服务部署、扩缩容、`/gw/<slug>/v1` 端点查询与服务 Key 轮换 |
| **`ide`** | `list` (`ls`), `get`, `create`, `start`, `stop`, `delete` (`rm`), `access`, `logs`, `events` | 创建与启停 `jupyter` / `code-server` / `kasmvnc`，提取 Web URL 与 `:2023` SSH 命令 |
| **`datasets`** (`ds`) | `list` (`ls`), `get`, `create`, `delete` (`rm`), `files`, `upload`, `seal` | S3 分片并发直传（`--seal` / `--staging-name`）与版本文件检索 |
| **`models`** | `list` (`ls`), `get`, `create`, `versions`, `register-version`, `lineage` | 模型注册、前缀绑定与父版本血缘查询 |
| **`volumes`** (`vol`) | `list` (`ls`), `get`, `create`, `expand`, `delete` (`rm`), `storage-classes` | 存储类查询、RWX/RWO 卷创建与在线扩容 |
| **`pools`** | `list` (`ls`), `quotas`, `get` (`status`), `nodes` | 查询算力池分区、项目队列配额及节点健康度 |
| **`api`** | *(根命令)*, `catalog` | 原始 `/v1/*` API 逃生舱与 `/v1/api-catalog` 契约检索 |
| **`mcp`** | `serve`, `config` | 启动 stdio MCP Code Mode 服务或导出多客户端 JSON 配置 |
| **`skill`** | `install`, `show`, `status` | 纯离线释放、查看与漂移校验内嵌平台 Agent Skill |
| **`version`** | *(无子命令)* | 输出版本、Commit、构建时间与 `os/arch`（无配置文件时仍可用） |

## 3. 自动化严格守卫与确定性退出码（`0–8, 130`）

- **YAML `-f` 严格校验**：`submit` / `deploy` / `create` 的 `-f <file.yaml|->` 均启用 `DisallowUnknownFields`，拼写错误的键名直接返回退出码 `2`；
- **非交互 `--yes` 保护**：所有 `delete` / `rm`、`services keys revoke` 与 `config remove` 在非 TTY 下未显式传 `--yes` 时拒绝执行并返回退出码 `2`。

| 退出码 | 常量名 | 典型触发条件 / HTTP 状态码 | 推荐处理分支 |
| :---: | :--- | :--- | :--- |
| **`0`** | `OK` | 请求成功（`< 400`） | 解析 `stdout` JSON |
| **`1`** | `General` | 网络不可达、TLS 握手失败、HTTP `5xx`、`skill status --check` 漂移 | 停止盲目重试，执行 `ails doctor -o json` |
| **`2`** | `Usage` | 参数错误、未知 YAML 字段、缺 `--yes` 或 HTTP `400` | 检查 `stderr` 报错与 `--help` / Schema |
| **`3`** | `Unauthenticated` | 未登录、令牌过期或已吊销（HTTP `401`） | 停止调用并引导重新 `ails auth login` |
| **`4`** | `PermissionDenied` | RBAC 不足、受限 PAT 越权或仅限 Web Session（HTTP `403`） | 禁止重试；用 `auth status` 核对 `scopes` |
| **`5`** | `NotFound` | 资源不存在或已归档（HTTP `404` / `410`） | 核对资源 ID 与 `ails context -o json` |
| **`6`** | `Conflict` | 状态冲突、项目已归档或重名（HTTP `409`） | 先 `get <id> -o json` 检查当前 `state` |
| **`7`** | `Quota` | 算力池配额不足、存储超限或余额不足（HTTP `422`） | 查 `ails pools quotas -o json` 核对余量 |
| **`8`** | `RateLimited` | 触发服务端认证/API 限流（HTTP `429`） | 降并发并指数退避有限重试 |
| **`130`** | `Interrupted` | 收到 `SIGINT` 中断 | 尊重中断信号立即退出 |
