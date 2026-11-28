---
title: 连接 AI 编程助手
description: 两步将 AILS 平台接入 Cursor、Claude 等 AI 编程助手，用自然语言查算力余量、分析报错日志与辅助日常研发。
sidebar:
  order: 2
---

你可以把平台接入 Cursor、Claude、Codex 等 AI 编程助手，之后就能直接用自然语言让 AI 帮你干活，例如：

- *“帮我看看当前项目还剩多少卡可用？”*
- *“微调任务 #42 为什么报错退出了？帮我只提取关键错误原因。”*
- *“列出这个项目已经上线的推理服务接口地址。”*

> **云端 IDE 开箱即用**：如果你在平台自己的 **云端开发环境（IDE）** 中使用内置编程助手，平台操作规范已经自动装配好，无需额外执行第二步安装操作。

## 两步配置本地 AI 助手

开始之前，请先确认已经在本地终端通过 `ails auth login` 完成登录（详见 [命令行工具快速上手](/ails-scheduler-docs/tools/cli-guide/)）。

### 第一步：生成 AI 客户端连接配置（推荐先只读试跑）

使用 `ails mcp config` 一键导出标准接入配置（不含明文密码或长期令牌，支持 `cursor`、`claude`、`codex` 或 `all`）：

```sh
# 为 Cursor 导出只读模式配置（推荐默认加上 --read-only 更安全）
ails mcp config --client cursor --read-only
```

将终端输出的配置片段粘贴到对应 AI 客户端的设置文件中并重启客户端即可连接。如果你熟悉后希望让 AI 助手直接协助提交训练任务或启停开发环境，去掉 `--read-only` 参数重新生成配置即可。

### 第二步：安装平台操作指南（Agent Skill）

为了让 AI 助手养成“先查配额再提卡、先看诊断不盲目刷全量日志、大文件推荐走命令行”的好习惯，建议同时把内置的平台操作指南安装到你的 AI 客户端目录：

```sh
# 为常用客户端安装平台操作指南（也可单独指定 --client claude|cursor|codex|antigravity|agents）
ails skill install --client all --scope user

# 先预览安装位置而不改动磁盘文件
ails skill install --client cursor --dry-run

# 升级新版命令行工具后，检查并同步更新操作指南
ails skill status --scope all --check
```

## 安全保护与日常使用建议

1. **高危操作自动拦截，安全不手滑**：
   - 在 `--read-only` 只读模式下，AI 助手只能查询状态与分析日志，不能创建或更改任何资源；
   - 即使关闭只读模式，**删除工作空间、删除项目、删除存储盘、修改账号密码与成员权限** 这类不可逆的高危动作也会被系统默认拦截，仍需你亲自前往网页控制台或经人工确认后操作。
2. **保护个人密钥不外泄**：配置导出和连接过程中，系统会自动屏蔽并隐藏真实访问令牌，不会把明文凭证暴露进 AI 对话上下文里。
3. **重活依然交给 `ails` 命令行**：
   - 上传几个 GB 以上的大数据集请继续用 `ails datasets upload <ID> ./data --seal`（走高速断点直传）；
   - 需要连续盯着实时训练输出时，在终端直接执行 `ails jobs logs <ID> --follow`；
   - AI 助手最擅长帮你在多页状态间串联汇总、对比配额并快速定位失败原因。
