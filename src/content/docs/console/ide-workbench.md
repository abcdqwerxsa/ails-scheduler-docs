---
title: 云端 IDE 开发环境
description: 了解 Jupyter / code-server / KasmVNC 云端 IDE 创建、SSH 堡垒机访问、只读 CLI 装配与内存卷凭据安全隔离。
sidebar:
  order: 5
---

**开发环境（`06 · Dev Envs`）** 为算法开发者提供按需启停、持久化挂载 `/work` 工作区且内置平台工具链的云端容器开发空间。

## 1. 支持的 IDE 形态

| `form` 形态 | 访问方式 | 适用场景 |
| :--- | :--- | :--- |
| **`code-server`** | 同源浏览器 Web VS Code | 日常工程编码、CLI 调试与多文件重构 |
| **`jupyter`** | 同源浏览器 JupyterLab（默认内置镜像 `AILS_IDE_IMAGE`） | 交互式 Notebook 实验与可视化数据分析 |
| **`kasmvnc`** | 浏览器远程图形桌面 | 需要 GUI 桌面工具、可视化软件或图形调试器 |

> 对于纯代码编辑与脚本调试场景，建议创建时将加速卡设为 `0`（`--npus 0`），仅申请 CPU 与内存，为高负载训练与推理任务留出物理加速卡配额。

## 2. 存储持久化与 `:2023` SSH 堡垒机

- **WFFC 持久卷挂载**：每个 IDE 可绑定工作空间内 RWX/RWO 持久卷挂载至 `/work`，并在不同 IDE 或推理服务间共享代码与权重；
- **内嵌 SSH 堡垒机（`:2023`）**：控制面内置 SSH Bastion（宿主机密钥由 `AILS_IDE_BASTION_KEY` 持久化），无需为每个 IDE 容器单独暴露公网 NodePort。通过详情页或 `ails ide access <id>` 可直接复制：
  - Web IDE 访问 URL 与一次性令牌；
  - 直连容器终端的 `ssh` 命令；
  - 安全的端口转发命令（如 TensorBoard 隧道，受 `AILS_IDE_FORWARD_PORTS` 白名单控制）。
- **闲置自动回收**：超过 `AILS_IDLE_TTL_MIN`（默认 `480` 分钟）无活跃会话时，系统自动停止 IDE 容器以释放加速卡配额。

## 3. 省卡策略与容器内 `ails` 工具注入

1. **停止释放算力、保留工作区**：点击 **Stop**（`ails ide stop <id>`）会立即释放 GPU/NPU 与 CPU/内存配额，`/work` 持久卷数据完整保留，下次点击 **Start** 即可恢复。
2. **只读 CLI 与内置 Skill 自动装配**：IDE Pod 启动时由初始化容器自动装配：
   - 只读 `/usr/local/bin/ails` 二进制（未开启 `AILS_IDE_CLI_DISABLED=1` 时自动注入）；
   - 自动释放内置平台 Skill 至 `~/.agents/skills/ails/`；
   - 注入非敏感上下文环境变量：`AILS_API_URL`、`AILS_CA_CERT`、`AILS_WORKSPACE_ID`、`AILS_PROJECT_ID`、`AILS_IDE_ID`。
3. **`emptyDir: Memory` 凭据安全隔离**：容器内 `~/.config/ails` 挂载于独立内存卷（权限 `0700`），**完全脱离 `/work` 持久卷**。这从架构上杜绝个人 PAT 被误提交到 Git 仓库或被同空间协作者读取；因此 IDE 停止重启后需按需重新执行 `ails auth login --no-browser` 完成短码授权。
