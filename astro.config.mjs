// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightThemeBlack from 'starlight-theme-black';
import starlightLlmsTxt from 'starlight-llms-txt';

// GitHub Pages 项目子路径部署配置
const SITE_URL = 'https://abcdqwerxsa.github.io';
const BASE_PATH = '/ails-scheduler-docs';

export default defineConfig({
  site: SITE_URL,
  base: BASE_PATH,
  output: 'static',
  integrations: [
    starlight({
      title: 'AILS Scheduler',
      description: 'AILS 异构算力与推理调度平台官方技术文档（GPU / Ascend NPU）',
      logo: {
        src: './src/assets/logo.svg',
        alt: 'AILS Scheduler',
      },
      customCss: ['./src/styles/custom.css'],
      defaultLocale: 'root',
      locales: {
        root: {
          label: '简体中文',
          lang: 'zh-CN',
        },
      },
      components: {
        Head: './src/components/Head.astro',
      },
      plugins: [
        starlightThemeBlack({
          navLinks: [
            { label: '文档', link: '/getting-started/overview/' },
            { label: 'CLI & MCP', link: '/developer/cli-guide/' },
            { label: '部署运维', link: '/operations/production-deployment/' },
            { label: 'WebMCP', link: '/ai-docs/webmcp-and-llms/' },
          ],
        }),
        starlightLlmsTxt({
          projectName: 'AILS Scheduler',
          description:
            'AILS 异构算力与推理调度平台（NVIDIA GPU / 昇腾 Ascend NPU）官方技术文档，涵盖平台架构、控制台、平台治理、CLI & MCP Code Mode、生产部署与 WebMCP。',
          promote: ['index', 'getting-started/**'],
          customSets: [
            {
              label: 'cli-and-mcp',
              description: 'ails CLI 命令行工具、PAT 鉴权、API 目录与 MCP Code Mode / WebMCP 开发文档',
              paths: ['developer/**', 'ai-docs/**'],
            },
            {
              label: 'deployment',
              description: '系统架构、Kubernetes / Volcano / DRA 基础设施、镜像矩阵与生产运维部署文档',
              paths: ['architecture/**', 'operations/**'],
            },
            {
              label: 'console',
              description: '快速入门、Web 工作台控制台与平台治理管理文档',
              paths: ['getting-started/**', 'console/**', 'administration/**'],
            },
          ],
          optionalLinks: [
            {
              label: 'MCP Catalog JSON',
              url: `${SITE_URL}${BASE_PATH}/mcp-catalog.json`,
              description: '零后端静态文档目录与章节结构 JSON 索引',
            },
            {
              label: 'MCP Search Index JSON',
              url: `${SITE_URL}${BASE_PATH}/mcp-search-index.json`,
              description: '清洗后的纯文本分块与标题词项检索索引',
            },
          ],
        }),
      ],
      sidebar: [
        {
          label: '快速入门',
          items: [{ autogenerate: { directory: 'getting-started' } }],
        },
        {
          label: '架构与调度',
          items: [{ autogenerate: { directory: 'architecture' } }],
        },
        {
          label: '控制台指南',
          items: [{ autogenerate: { directory: 'console' } }],
        },
        {
          label: '平台治理',
          items: [{ autogenerate: { directory: 'administration' } }],
        },
        {
          label: '开发者与 CLI / MCP',
          items: [{ autogenerate: { directory: 'developer' } }],
        },
        {
          label: '部署与运维',
          items: [{ autogenerate: { directory: 'operations' } }],
        },
        {
          label: 'AI 文档与 WebMCP',
          items: [{ autogenerate: { directory: 'ai-docs' } }],
        },
      ],
    }),
  ],
});
