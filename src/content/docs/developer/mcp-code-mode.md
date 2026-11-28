---
title: MCP Code Mode（ails mcp serve）
description: 掌握 3 工具极简架构（whoami / search / execute）、Goja 沙箱宿主 API、六重安全护栏与 mcp_blocked 黑名单。
sidebar:
  order: 4
---

`ails mcp serve` 基于 Anthropic《Code execution with MCP》与 Cloudflare《Code Mode》范式构建，通过恒定 **3 个工具** 暴露全部约 360 条平台接口，将循环分页、多步关联与日志过滤留在本地 Goja 隔离沙箱内完成，相比传统百工具 MCP 节省 90%+ 上下文 Token。

## 1. 四步省 Token 标准编排

1. **`whoami`（`< 500 B`）**：会话首轮调用，一次性获取 `server_url`、`username`、`restricted` / `scopes`、`default_workspace_id`、`default_project_id`、`read_only_mode`、`destructive_allowed` 与活跃 `domains`。
2. **`search(detail="summary")`**：按 `domain`、`query`、`method` 窄范围检索 `/v1/api-catalog`（默认 15 条、上限 30 条，剥离重型 Schema）。
3. **`search(detail="full", limit=3)`**：仅针对即将调用的 **1–3 条** 具体路由拉取完整 JSON Schema（单次响应硬上限 `12 KiB`）。
4. **`execute`**：在隔离 Goja VM 中通过单段同步 JS 完成多步串联、过滤与字段投影，顶层 `return` 精简 JSON（默认上限 `16 KiB`）。

## 2. Goja 沙箱宿主 API（`ails.*`）

沙箱注入全局冻结对象 `ails`、`ails.ctx` 与受限 `console`（不可篡改，`process`/`require`/`fetch`/`fs` 已全部移除）：

- **`ails.ctx`**：只读上下文 `{ server_url, workspace_id, project_id, ide_id, read_only }`；
- **`ails.get(path, query?)` / `post` / `patch` / `put` / `del`**：同步发起已认证请求，非 2xx 直接抛出已脱敏 JS 异常；
- **`ails.request({ method, path, query?, body?, headers? })`**：返回 `{ status, ok, data }`（非 2xx 不抛异常，适合容错分支）；
- **`ails.logs(kind, id, tail?)`**：拉取 `"jobs" | "finetune" | "services" | "ide"` 尾行日志数组（默认 `200` 行，硬上限 `2000` 行）。

```js
// 示例：在单次 execute 中聚合作业诊断与尾行关键错误
const jobs = ails.get("/v1/jobs", { project_id: ails.ctx.project_id, limit: 20 }) || [];
const failed = jobs.filter((j) => j.state === "failed").slice(0, 3);
return failed.map((j) => ({
  id: j.id,
  errors: ails.logs("jobs", String(j.id), 200).filter((l) => /error|oom|traceback/i.test(l)).slice(-15),
}));
```

## 3. 六重安全护栏与硬性配额

| 防护维度 | 关键实现与默认限制 |
| :--- | :--- |
| **只读模式（`--read-only`）** | 拦截一切非 `GET` 请求；适合生产只读巡检与排障 |
| **`mcp_blocked` 高危拦截** | 默认阻止删空间/项目/数据集/卷、`/v1/auth/*`、用户角色与离职、节点排水、计费结算、KMS 轮换与联邦集群摘除（仅在显式启动 `--allow-destructive` 时放行） |
| **SSRF 与路径锁定** | 仅允许 `/v1/` 与 `/gw/` 相对路径；严禁协议前缀、`..`、控制字符与编码绕过 |
| **凭据零回显** | 请求、响应、异常栈与 `console` 缓冲均强制替换明文令牌为 `ails_pat_****` |
| **时间与请求数上限** | 默认超时 `30s`（硬上限 `60s`，2ms Watchdog）；单次脚本默认 `30` 次请求（硬上限 `100` 次） |
| **内存与体积上限** | 活跃堆增长上限 `64 MiB`、单 HTTP 响应 `2 MiB`、导出深度 `32` / 元素 `20000`、输出默认 `16 KiB` |

## 4. 客户端一键配置导出

使用 `ails mcp config` 生成标准无明文凭据接入配置（支持 `claude`、`cursor`、`codex`、`all`，可选 `--read-only`）：

```sh
ails mcp config --client cursor --read-only
```
