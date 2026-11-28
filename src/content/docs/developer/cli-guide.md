---
title: ails CLI 安装、认证与配置指南
description: 获取零依赖单二进制 ails CLI、完成 PKCE / 设备码 / PAT 登录、管理多 Profile 与 CA 证书校验。
sidebar:
  order: 1
---

`ails` 是专为 AILS 算力平台打造的零外部运行时依赖单二进制命令行工具，支持 Linux、macOS 与 Windows（以及自动化注入平台云端 IDE 容器）。

## 1. 下载与安装

### 个人开发机获取
直接从控制面公开静态分发端点（免登录下载）拉取对应平台二进制与校验清单：

```sh
# 查看服务端支持的平台与校验和清单
curl -fsSL https://ails.example.com/v1/cli/manifest

# 下载并安装（示例：linux/amd64）
curl -fsSL https://ails.example.com/v1/cli/download/linux/amd64 -o ails
chmod +x ails && sudo mv ails /usr/local/bin/ails
ails version -o json
```

### 云端 IDE 容器内免安装
平台启动 IDE Pod 时默认通过初始化容器自动挂载只读 `/usr/local/bin/ails`，并注入 `AILS_API_URL`、`AILS_CA_CERT`、`AILS_WORKSPACE_ID`、`AILS_PROJECT_ID` 与 `AILS_IDE_ID`；个人凭据文件存于隔离内存卷 `~/.config/ails/config.yaml`（权限 `0600`），容器停止或重建后自动清空以防凭据泄漏到 `/work`。

## 2. 三种认证方式

| 认证场景 | 执行命令 | 适用环境与特点 |
| :--- | :--- | :--- |
| **浏览器 PKCE（推荐）** | `ails auth login --server https://ails.example.com` | 个人开发机；自动本地回调完成 S256 PKCE 换取受限/标准 PAT |
| **无浏览器设备码** | `ails auth login --server https://ails.example.com --no-browser` | 云端 IDE 或 SSH 远程终端；终端打印 8 位短码与浏览器授权链接 |
| **非交互 Token 注入** | `printf '%s\n' "$MY_PAT" \| ails auth login --server https://ails.example.com --with-token` | CI/CD 流水线；也可直接通过环境变量 `AILS_TOKEN` 注入 |

可附加 `--scopes` 与 `--ttl`（如 `--ttl 30d`）在授权时按最小权限原则收窄签发令牌范围。

> **凭据安全铁律**：严禁通过命令行参数传递明文 PAT（CLI 故意不提供 `--token` Flag 以防进程表泄露）；Agent 严禁调用 `ails auth token` 或读取 `~/.config/ails/config.yaml` 原文。

## 3. 配置优先级与多 Profile 管理

所有连接与默认上下文参数严格按以下优先级生效（由高到低）：
`命令行 Flag > 环境变量 (AILS_*) > 当前 Profile (~/.config/ails/config.yaml) > 默认值`

```sh
# 切换并管理多个环境 Profile（如 dev / prod）
ails config list
ails config use prod
ails config set server https://ails.example.com
ails config set ca_cert /etc/ssl/certs/ails-ca.crt
ails context set --workspace <WORKSPACE_ID> --project <PROJECT_ID>
```

## 4. 自签 TLS 证书与 5 步连接体检

面对企业内网私有 CA 证书时，优先通过 `AILS_CA_CERT` 或 `ails config set ca_cert <pem>` 配置信任链。如遇登录失败或网络超时，运行：

```sh
ails doctor -o json
```

该命令按顺序逐项检查：**1. 配置文件与 `0600` 权限** → **2. TCP/TLS 握手** → **3. `/v1/auth/me` 鉴权** → **4. 工作空间/项目上下文可见性** → **5. `/v1/api-catalog` 契约可达性**。
