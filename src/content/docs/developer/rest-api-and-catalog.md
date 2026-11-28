---
title: REST API、OpenAPI 与 API Catalog 契约
description: 了解控制面 /v1/* 接口鉴权、推理网关 /gw/<slug>/v1、机器可读契约 /v1/api-catalog 与 OpenAPI 3.1 导出。
sidebar:
  order: 3
---

AILS 控制面通过 Go 标准库 `net/http` 暴露全部管理与数据接口，并提供与实时路由严格同步的机器可读契约，彻底消除静态文档漂移。

## 1. 端点分层与鉴权方式

| 路径前缀 | 职责范围 | 支持鉴权机制 |
| :--- | :--- | :--- |
| `/v1/*` | 资源、调度、作业、微调、资产、IDE、监控、IAM 与平台治理接口 | 控制台 Session Cookie 或 `Authorization: Bearer ails_pat_<...>`（高敏 IAM/凭据端点仅限 Session） |
| `/gw/<slug>/v1/*` | OpenAI 兼容模型推理代理（`/chat/completions`、`/completions`、`/models`） | 服务级 API Key 或具备对应项目权限的平台 `ails_pat_` 令牌 |
| `/healthz`, `/livez`, `/readyz` | 控制面存活与数据库就绪探针 | 公开只读探针（用于 K8s Probe） |
| `/v1/cli/manifest`, `/v1/cli/download/{os}/{arch}` | CLI 二进制静态分发 | 免登录公开只读下载 |

## 2. 机器可读契约：`/v1/api-catalog` 与 `/v1/openapi.json`

控制面在启动构建路由时通过 `catalogMux` 自动采集所有已注册的 `METHOD /v1/...` 模式（`internal/api/catalog.go`），结合元数据注解与反射推导的 JSON Schema 实时生成两份权威契约：

1. **`GET /v1/api-catalog`**：
   - 自动剔除未启用业务域（如未配置 Label Studio 时将 `labeling` 列入 `disabled_domains` 而不暴露不可用路由）；
   - 为每条路由标注 `domain`、`summary`、`permission`、`risk_level`、`mcp_blocked`、`path_params`、`query_params` 与可选 `request_schema` / `response_schema`；
   - 支持按 `domain`、`query`、`method`、`detail=summary|full` 与 `limit` 过滤，并内置基于内容哈希的 `ETag` / `304 Not Modified` 缓存。
2. **`GET /v1/openapi.json`**：
   - 导出标准 OpenAPI 3.1 规范 JSON，可直接导入 Postman、Apifox 或用于强类型 SDK 生成。

## 3. 通过 `ails api` 直调长尾接口

当需要调用 CLI 尚未单独封装子命令的 `/v1/*` 接口时，可直接使用内置 `ails api` 与 `ails api catalog` 组合查询：

```sh
# 1. 先按域与关键字检索真实路由与完整 Schema
ails api catalog --domain datasets --query preview --full -o json

# 2. 使用已认证上下文与 CA 信任链直调目标端点
ails api GET /v1/runtime-info -o json
ails api POST /v1/datasets/<DATASET_ID>/versions/<VER>/preview \
  -d '{"path":"train.jsonl","limit":5}' \
  -o json
```

`ails api` 自动注入当前 Profile 的认证令牌、`--ca-cert` 与审计请求头，避免手动拼接 `curl` 导致明文令牌残留在 Shell 历史中。
