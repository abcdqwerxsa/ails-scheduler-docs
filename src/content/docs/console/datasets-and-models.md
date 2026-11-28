---
title: 数据集与模型版本管理
description: 掌握路线 B 多桶隔离、S3 分片并发直传、Seal 不可变封存、版本浏览器与模型血缘管理。
sidebar:
  order: 2
---

在 **模型与数据集（`03 · Models & Datasets`）** 模块中，AILS 通过「对象存储多桶隔离 + 不可变版本封存」管理训练语料、权重与作业产出。

## 1. 路线 B 多桶隔离与存储配额

- 每个 Workspace 拥有独立对象存储桶 `ails-ws-<ID>`，严格隔离不同团队的数据与模型资产；
- 系统保留全局 `staging/` 前缀用于接收正在上传的临时文件；
- 工作空间与项目均支持独立的存储配额上限与实时用量统计（`GET /v1/workspaces/{id}/usage`、`GET /v1/projects/{id}/usage`）。

## 2. 数据集上传与 `Seal` 不可变封存

数据集支持多种模态类型（`text`、`image`、`audio`、`video`、`mixed`），上传到封存遵循严格的两阶段事务：

1. **分片直传至暂存区（Staging）**：
   - 控制台浏览器大文件上传及 `ails datasets upload` 均走 S3 预签名或每用户独立 S3 凭证并发分片直传（Multipart Upload），数据流直达 MinIO/S3 而不经过控制面内存缓冲。
   - 也支持通过 URL 远程导入（`POST /v1/imports`）。
2. **封存为不可变版本（Seal）**：
   - 上传完成后必须执行 **Seal（封存）**（控制台点击封存或 CLI 追加 `--seal`）。
   - 封存操作将暂存区文件正式固化为只读数据集版本号，供训练作业、微调任务与云端 IDE 挂载。

## 3. 版本文件浏览器（Dataset Explorer）

在 `#/datasets/explorer` 独立视图中，可对已封存的数据集版本执行在线检视：
- 按目录树层级浏览文件清单与大小统计；
- 支持按关键词搜索路径（`-q`）；
- 在线抽样与预览 JSONL / 文本 / 图像样本，无需将全量数据集下载至本地即可确认格式正确性。

## 4. 模型库与血缘追溯（Model Lineage）

- 支持注册多种框架格式（`pytorch`、`safetensors`、`gguf`）的模型条目；
- 微调任务完成或自定义训练产出归档（`POST /v1/jobs/{id}/artifacts` + `promote`）后，可注册为新模型版本并记录 `job_id` 与 `parent_version`；
- 控制台与 `ails models lineage <model-id> <version-id>` 支持向上追溯完整的「基座模型 → 训练作业/微调参数 → 数据集版本」血缘链。
