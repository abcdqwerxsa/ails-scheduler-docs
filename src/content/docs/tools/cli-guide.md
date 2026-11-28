---
title: 命令行工具快速上手
description: 安装 ails 命令行工具、完成浏览器与无浏览器登录、切换默认项目，并掌握 6 类最常用的终端操作。
sidebar:
  order: 1
---

当你需要从本地电脑**高速上传数十 GB 以上的大数据集**、用脚本批量提交实验任务，或者习惯在终端里实时跟踪训练日志时，`ails` 命令行工具比浏览器手动点击更加高效。

> **免安装提示**：如果你正在使用平台的 **云端开发环境（IDE）**，容器内已经预先装好了 `ails` 命令并自动绑定了当前所在项目，无需额外下载，直接打开终端就能开始使用。

## 1. 本地电脑安装

向团队管理员获取或从平台提供地址下载对应操作系统（Linux / macOS / Windows）的 `ails` 单文件可执行程序（不依赖任何额外运行环境），放入系统命令路径后验证安装：

```sh
chmod +x ails && sudo mv ails /usr/local/bin/ails
ails version
```

如果所在企业内网使用了公司自签 HTTPS 证书，首次登录前先配置信任根证书路径，切勿随意关闭安全校验：

```sh
ails config set ca_cert /path/to/company-ca.crt
```

## 2. 登录与切换默认项目

根据你操作的终端是否处于本地桌面环境，选择对应的登录方式：

- **本地电脑推荐（自动弹出浏览器确认授权）**：

  ```sh
  ails auth login --server https://ails.example.com
  ```

- **远程 SSH 或云端 IDE 终端（使用 8 位短码登录）**：

  ```sh
  ails auth login --server https://ails.example.com --no-browser
  ```

  执行后终端会给出一个短码和授权链接，在任意电脑或手机浏览器打开链接确认授权即可完成登录。

登录完成后，查看当前身份并绑定日常默认使用的工作空间与项目：

```sh
# 确认当前登录账号与权限信息
ails auth status

# 设置默认工作空间与项目（之后常用命令可省去重复传 ID）
ails context set --workspace <工作空间ID> --project <项目ID>
```

> 若同时访问测试和正式多套环境，可使用 `ails config list` 查看配置，并用 `ails config use <环境名称>` 快速切换。

## 3. 6 类高频日常命令速查

| 日常场景 | 常用命令示例 | 用途说明 |
| :--- | :--- | :--- |
| **查看算力池与额度** | `ails pools list` / `ails pools quotas` | 确认项目可用的加速卡型（GPU/昇腾）与剩余额度 |
| **上传并封存数据集** | `ails datasets create <名称>` → `ails datasets upload <ID> ./data --seal` | 支持大文件高速断点上传，上传完成后自动封存只读版本 |
| **提交任务与查报错** | `ails jobs submit -f job.yaml` / `ails jobs diag <ID>` / `ails jobs logs <ID> --tail 100` | 提交训练、查看排队或失败诊断详情，以及截取最新日志 |
| **查看微调与推理服务** | `ails finetune list` / `ails services list` / `ails services endpoints <ID>` | 查看微调进度、线上服务列表及模型调用地址 |
| **启停云端 IDE 与连 SSH** | `ails ide stop <ID>` / `ails ide start <ID>` / `ails ide access <ID>` | 离座停机省卡、一键恢复，或获取网页链接与本地 SSH 命令 |
| **连接问题一键体检** | `ails doctor` | 登录失败或网络报错时，5 步自动检查本地配置、证书、登录态与项目连通性 |

## 4. 令牌保管与安全提醒

- 如需在 CI/CD 流水线中以非交互方式登录，推荐在 **账户设置** 创建权限范围尽可能小的个人访问令牌，并通过管道方式注入登录，避免在命令行参数中直接暴露明文：

  ```sh
  printf '%s\n' "$MY_PAT" | ails auth login --server https://ails.example.com --with-token
  ```

- **安全习惯**：请勿把个人访问令牌写入代码文件、提交到 Git 仓库或在聊天对话中直接粘贴传播；云端开发环境重启后终端会清空临时登录态以保护隐私，按需重新执行短码登录即可。
