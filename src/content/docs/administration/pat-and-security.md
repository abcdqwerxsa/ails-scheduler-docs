---
title: PAT 个人访问令牌、KMS 加密与安全加固
description: 掌握受限 ails_pat_ 令牌约束、Web Session 隔离、离职一键吊销、KMS 密钥环轮换与 MFA/密码策略。
sidebar:
  order: 2
---

AILS 在认证与数据落盘层实施纵深防御，覆盖细粒度 API 令牌边界、会话隔离、字段级 KMS 加密与员工离职吊销闭环。

## 1. 受限个人访问令牌（`ails_pat_*`）

除浏览器会话 Cookie（滑窗 TTL 默认 `AILS_SESSION_TTL_MIN=720` 分钟）外，CLI 与外部自动化脚本通过 `Authorization: Bearer ails_pat_...` 访问控制面与推理网关。

每枚 PAT 均支持四维约束：
- **`scopes`**：限定允许调用的业务域权限范围；
- **`workspace_ids` / `project_ids`**：白名单限定令牌仅可访问指定租户与项目，跨项目请求返回 HTTP `403`；
- **`allowed_cidrs`**：来源 IP CIDR 白名单校验（支持配置 `AILS_TRUSTED_PROXY_CIDRS` 安全提取反向代理后的真实客户端 IP）；
- **`expires_at`**：强制或可选过期期限，配合后台过期巡检提醒（`AILS_EXPIRY_WARN_DAYS=7`）。

## 2. Web Session 与 PAT 隔离边界

为防止自动化令牌扩散导致账号接管，以下高敏端点**强制校验 Web Session**（使用 PAT 调用统一返回 HTTP `403`）：
- 签发、查询与吊销其他 PAT（`POST/DELETE /v1/auth/tokens` 等）；
- 修改登录密码与管理两步验证（MFA / TOTP）；
- 签发与吊销个人 S3 直传凭证（`/v1/me/s3-credentials`）；
- 核心 IAM 角色/用户管理与离职处置（同时被 `mcp_blocked` 护栏拦截）。

## 3. 离职吊销闭环与密码/MFA 治理

- **离职一键吊销（`OffboardUser`）**：管理员执行离职处置后，系统原子性停用账号并同步吊销该用户全部活跃会话、个人 PAT 与 S3 上传凭证，日志与审计流水自动掩码为 `ails_pat_****`；
- **MFA 两步验证**：支持基于 TOTP 的多因素认证绑定、验证与管理员合规重置；
- **密码时效提醒**：通过 `AILS_PASSWORD_MAX_AGE_DAYS`（默认 `90` 天，`0` 为关闭）控制超期改密横幅提醒。

## 4. 字段级 KMS 密钥环与证书安全

- **敏感列加密与多密钥轮换**：数据库中的外部凭证与密钥列由 `AILS_SECRET_KEY`（32 字节 Base64 AES 密钥）或 KMS 密钥环（`AILS_SECRET_KEYS`、`AILS_SECRET_KEY_ACTIVE`、`AILS_SECRET_KEYRING_FILE`）加密存储；支持在不中断业务的情况下轮换主密钥版本（`POST /v1/security/kms/rotate`）；
- **传输层加密**：设置 `AILS_TLS_CERT` 与 `AILS_TLS_KEY` 后，管理面自动切换 HTTPS 并为会话 Cookie 注入 `Secure` 与 HSTS 响应头。
