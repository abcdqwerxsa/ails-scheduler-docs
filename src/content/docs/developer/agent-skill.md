---
title: 平台内置 Agent Skill（ails skill）
description: 了解 ails skill install / show / status 离线释放、防漂移校验与云端 IDE 自动挂载机制。
sidebar:
  order: 5
---

为让各类 AI Coding Agent 开箱掌握平台安全边界、SOP 流程与省 Token 规则，`ails` 二进制与控制面通过 `skills/embed.go` 内嵌了一整套 **AILS Agent Skill**（含主规程 `SKILL.md` 及 `workflows.md`、`cli-reference.md`、`mcp-code-mode.md`、`guardrails.md` 四份参考手册），**全程纯离线释放，无需访问控制面或公网**。

## 1. CLI 离线安装与管理

```sh
# 安装到当前项目或用户全局（默认自动探测或指定客户端）
ails skill install --client all --scope user

# 预览将要写入的文件路径（不落盘）
ails skill install --client claude --dry-run

# 查看当前已安装 Skill 的版本与一致性漂移检查
ails skill status --scope all --check

# 直接在终端输出内置参考手册内容
ails skill show --list
ails skill show references/workflows.md
```

- 支持客户端目标：`agents`（通用 `~/.agents/skills/ails/`）、`claude`、`cursor`、`codex`、`antigravity`、`all`；
- 支持 `status --check` 逐字节校验本地 Skill 与当前 `ails` 版本内嵌内容是否发生漂移，漂移时返回退出码 `1` 提示更新。

## 2. 云端 IDE 自动挂载

创建或重启平台云端 IDE（`jupyter` / `code-server` / `kasmvnc`）时，初始化容器会自动执行离线释放，将最新版 `ails` Skill 挂载至容器内 `~/.agents/skills/ails/`。容器内的编码助手无需额外配置即可直接遵循平台排障纪律与脱敏红线。

## 3. 内置四步操作纪律摘要

1. **首轮核验身份与配额**：先调 MCP `whoami`（或 `ails auth status` + `pools quotas`），绝不盲目投递跨架构镜像或超出队列上限的任务；
2. **大文件走 CLI、关联查询走 MCP**：数据集上传封存必须使用 `ails datasets upload --seal`；多步状态排查集中在单次 `execute` 过滤裁剪；
3. **先诊断、后截尾日志**：`Pending` 状态禁止刷日志，统一查 `get` + `diag` + `events`；`Failed` 仅拉 `--tail 200` 过滤关键错误；
4. **破坏性动作二次确认与凭据零暴露**：绝不调用 `ails auth token`，绝不默认开启 `--allow-destructive`，删除/停服/批量提交前先向用户确认影响范围。
