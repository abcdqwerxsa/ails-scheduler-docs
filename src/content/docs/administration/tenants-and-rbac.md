---
title: 租户管理与 RBAC 权限矩阵
description: 了解 Workspace / Project 生命周期治理、内置 4 角色、23 个不可变 PermissionSet 与 OIDC/LDAP 外部身份源对接。
sidebar:
  order: 1
---

AILS 采用「平台管理员（Platform Admin）+ 工作空间/项目两级 RBAC 角色」的权限治理架构，既支持精细化项目分权，也保证核心基础设施接口与自定义角色严格隔离。

## 1. 两级租户生命周期治理

- **Workspace（工作空间）**：由平台管理员创建或设为伞形空间（`umbrella`），可独立配置对象存储配额（`storage-quota`）与持久卷配额（`volume-quota`）；
- **Project（项目）**：由平台管理员或空间管理员（`ProjectAdmin`）创建并绑定算力池队列（`POST /v1/projects/{id}/bindings`），可配置项目存储上限与停用/归档；
- **用户组（User Groups）**：支持将成员编组并在工作空间/项目粒度批量授权（`WorkspaceGroupMember` / `ProjectGroupMember`），简化大型研发团队的权限维护。

## 2. 内置角色与 23 个 `PermissionSet`

平台在数据库启动时自动维护 4 个只读内置角色（`internal/auth/roles.go`），同时允许管理员基于 23 个代码级不可变 `PermissionSet`（`internal/auth/permissions.go`）组合自定义角色：

| 内置角色 | 适用作用域 | 权限覆盖范围 |
| :--- | :--- | :--- |
| **`WsAdmin`** | 工作空间 | 覆盖全部工作空间级权限（制品、存储卷、成员、镜像构建、标注、项目创建）及其下属项目级全部权限 |
| **`WsMember`** | 工作空间 | 全量只读权限 + `VolumeWrite`、`ArtifactWrite`、`LabelingWrite`、`ImageBuild`（仅可删改本人创建资源） |
| **`ProjEditor`** | 项目 | 项目级全部读写权限（作业、微调、推理服务、网络、项目成员）+ `ArtifactPromote`（产物提升） |
| **`ProjViewer`** | 项目 | `WorkloadRead`、`FinetuneRead`、`ServiceRead`、`NetworkRead`、`ProjectMemberRead` |

> **自定义角色安全边界**：通过 `ValidateSets` 校验，自定义角色**严禁包含 `platform` 作用域权限**；被任意个人或用户组绑定的角色在解除引用前禁止删除。

### 23 个 `PermissionSet` 分类速览

- **项目级（11 项）**：`WorkloadRead/Write`、`FinetuneRead/Write`、`ServiceRead/Write`、`NetworkRead/Write`、`ProjectMemberRead/Write`、`ArtifactPromote`。
- **工作空间级（12 项）**：`ArtifactRead/Write`、`VolumeRead/Write`、`MemberRead/Admin`、`RegistryRead`、`ImageBuild`、`RegistryWrite`、`ProjectAdmin`、`LabelingRead/Write`。

## 3. OIDC / LDAP 外部身份源对接

当未配置外部身份源时，平台以纯本地账号体系运行；按需配置环境变量后可启用统一企业单点登录：

- **OIDC（如 Keycloak）**：设置 `AILS_AUTH_OIDC_ISSUER`、`AILS_AUTH_OIDC_CLIENT_ID`、`AILS_AUTH_OIDC_CLIENT_SECRET` 及 `AILS_AUTH_OIDC_SCOPES`（默认 `"openid profile email"`）；登录页自动展示外部单点登录按钮。
- **LDAP**：设置 `AILS_AUTH_LDAP_URL`（`ldap://` 或 `ldaps://`）、`AILS_AUTH_LDAP_BASE_DN`、`AILS_AUTH_LDAP_BIND_DN`、`AILS_AUTH_LDAP_BIND_PASSWORD`、`AILS_AUTH_LDAP_UID_ATTR`（默认 `uid`）与可选 `AILS_AUTH_LDAP_START_TLS=1`。
- **外部用户 PAT 开关**：`AILS_ALLOW_EXTERNAL_PAT` 默认开启（设为 `"0"` 可禁止 LDAP/OIDC 用户签发个人访问令牌）。
