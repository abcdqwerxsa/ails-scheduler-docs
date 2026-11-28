---
title: 让 AI 助手阅读本文档
description: 了解什么是 WebMCP、它与 llms.txt 的区别与选型，以及如何让浏览器 AI Agent 或外部 AI 工具准确、只读地阅读本站文档。
sidebar:
  order: 3
---

为了让 ChatGPT、Claude、Cursor 或浏览器内的 AI 助手严格依据最新版《AILS 用户使用指南》回答操作疑问、不凭旧记忆编造菜单或参数，本站同时提供 **`llms.txt` 静态汇总文本** 与 **浏览器端 WebMCP 能力**。你可以按当前使用场景任选一种。

## 1. 什么是 WebMCP

**WebMCP（Web Model Context Protocol）** 是一种让网页直接把自身内容封装为「结构化只读工具」提供给浏览器内 AI Agent 调用的协议机制。

- **以前让 AI 读网页文档**：要么人工把一页页正文复制粘贴进对话框，要么让外部抓取器抓回整页 HTML（夹杂大量导航栏和样式噪音）。
- **通过 WebMCP**：当你用支持该能力的浏览器打开本站时，页面会自动向浏览器内置或扩展端 AI Agent 暴露只读文档工具。Agent 可以像查阅目录一样按需搜索和读取纯净 Markdown 原文，**无需外部爬虫，也不用手动复制整本手册**。

## 2. WebMCP 与 `llms.txt` 怎么选

两种方式底层基于同一套文档源文件生成，只是适合的 AI 工具位置不同：

| 对比维度 | `llms.txt` 系列静态文本 | 浏览器端 **WebMCP** |
| :--- | :--- | :--- |
| **适用工具** | 浏览器**外部**的独立 AI 工具（如 ChatGPT、Claude、Cursor 等） | 正在**浏览器内看文档**时呼出的内置或扩展端 AI Agent |
| **使用方式** | 复制文本内容或直接把汇总链接发给 AI 阅读 | 网页自动注册 4 个只读工具，Agent 按需检索与提取章节 |
| **典型场景** | 需要让外部大模型一次掌握全站或某一专题完整背景 | 随时针对当前正在看的页面提问，或快速定位某一小节 |

### 本站可用的 `llms.txt` 入口

如果你需要将文档发给外部 AI 工具，直接复制以下链接或打开对应文本即可：

- **全站汇总索引（`/llms.txt`）**：[文档索引目录（`llms.txt`）](/ails-scheduler-docs/llms.txt)，列出全站文本集简介与跳转入口；
- **全量与精简正文（`/llms-full.txt` / `/llms-small.txt`）**：[完整文档合集（`llms-full.txt`）](/ails-scheduler-docs/llms-full.txt) 包含全部正文，[精简摘要版（`llms-small.txt`）](/ails-scheduler-docs/llms-small.txt) 适合上下文窗口较小的对话；
- **按专题获取（`/_llms-txt/*.txt`）**（上下文更轻量、回答更聚焦）：
  - [快速开始、控制台与团队权限汇总（`user-guide.txt`）](/ails-scheduler-docs/_llms-txt/user-guide.txt)
  - [命令行与 AI 助手操作汇总（`cli-and-ai.txt`）](/ails-scheduler-docs/_llms-txt/cli-and-ai.txt)

## 3. Agent 如何通过 WebMCP 阅读本站

### 自动注册的 4 个只读工具

打开本站任意页面时，页面脚本会自动探测浏览器是否提供 `document.modelContext` 或 `navigator.modelContext` 接口，并在支持的环境中静默注册以下 **4 个只读工具**：

| 工具名 | 作用说明（大白话） |
| :--- | :--- |
| **`get_current_page`** | 读取你**当前正在浏览这一页**的标题、目录大纲与纯文本正文（也支持只读大纲不拉全文），方便直接围绕当前页面提问 |
| **`list_sections`** | 列出本站 4 大知识分区（`getting-started` 快速开始、`console` 控制台使用指南、`team` 团队与权限管理、`tools` 命令行与 AI 助手）下的全部页面列表与章节大纲 |
| **`search_docs`** | 按中英文关键词在全站静态索引中检索相关段落（支持限定单个分区，单次最多返回 15 条、每条摘要不超过 300 字），快速定位问题所在页 |
| **`get_doc_markdown`** | 按有效页面路径（`slug`）读取指定文档的纯净 Markdown 正文，并支持按小节标题精准截取，避免无关内容占满上下文 |

### 如何通过页脚微标确认当前浏览器是否就绪

滚动到任意页面右下角页脚，查看 **`WEBMCP`** 状态微标即可判断当前浏览器环境状态：

- **`WEBMCP · RO · 4 TOOLS`**：表示当前浏览器已启用上下文接口并成功注册全部 4 个只读工具，可直接使用浏览器 AI Agent 阅读和检索本站；
- **`WEBMCP · N/A`**：表示当前浏览器暂未开启 WebMCP 接口——**这完全不影响你正常阅读网页正文、使用站内搜索，或复制上方的 `/llms.txt` 链接给外部 AI 工具**；
- **`WEBMCP · DEGRADED`**：仅在个别宿主兼容限制导致部分工具未成功注册时出现，常规阅读与 `/llms.txt` 访问仍完全不受影响。

### 直接向浏览器 Agent 提问示例

当页面右下角显示 **`WEBMCP · RO · 4 TOOLS`** 时，可以直接这样向浏览器 AI Agent 提问：

- *“总结一下我现在看的这一页主要解决什么问题、操作分哪几步？”*（Agent 会调用 `get_current_page` 读取当前页面）
- *“帮我在控制台指南里查一下：数据集上传完为什么一定要点「封存」，不封存会怎样？”*（Agent 会用 `search_docs` 搜索并结合 `get_doc_markdown` 提取对应段落）
- *“先列出工具分区的页面目录，再告诉我怎么把本地 Cursor 连上平台做只读查询。”*（Agent 会先调 `list_sections`，再读取目标指南小节回答）

> **只读与隐私安全承诺**：本站 WebMCP 暴露的 4 个工具全部严格限定为**只读文档检索**，仅在同源静态文档内容范围内查询，**不会、也不能修改你的任何平台资源、运行中任务或个人账号状态**。如需让本地 AI 编程助手在授权后查询或管理你在平台中的真实项目配额，请参阅 [连接 AI 编程助手](/ails-scheduler-docs/tools/ai-assistant/)。
