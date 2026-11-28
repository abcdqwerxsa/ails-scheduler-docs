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
      description: 'AILS 算力调度与 AI 研发平台用户使用指南，覆盖快速开始、网页控制台、团队权限与命令行 / AI 助手。',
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
      social: [
        { icon: 'external', label: '官网 (ailuoshu.com)', href: 'https://www.ailuoshu.com' },
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/abcdqwerxsa/ails-scheduler-docs',
        },
      ],
      plugins: [
        starlightThemeBlack({
          navLinks: [
            { label: '快速开始', link: '/getting-started/overview/' },
            { label: '控制台指南', link: '/console/workspace-and-labeling/' },
            { label: '团队与权限', link: '/team/members-and-roles/' },
            { label: '命令行与 AI 助手', link: '/tools/cli-guide/' },
          ],
          docs: {
            showMarkdownActions: {
              agents: {
                chatgpt: false,
                v0: false,
                claude: false,
                scira: false,
              },
            },
          },
        }),
        starlightLlmsTxt({
          projectName: 'AILS Scheduler',
          description:
            'AILS 平台面向研发人员与团队管理员的纯用户使用指南，涵盖快速开始、网页控制台、团队权限管理以及命令行与 AI 助手操作。',
          promote: ['index', 'getting-started/**'],
          customSets: [
            {
              label: 'user-guide',
              description: '快速开始、网页控制台日常操作与团队成员权限管理指南',
              paths: ['getting-started/**', 'console/**', 'team/**'],
            },
            {
              label: 'cli-and-ai',
              description: '命令行常用操作、连接 Cursor / Claude 编程助手与文档阅读指南',
              paths: ['tools/**'],
            },
          ],
          optionalLinks: [
            {
              label: '文档目录索引 (JSON)',
              url: `${SITE_URL}${BASE_PATH}/mcp-catalog.json`,
              description: '静态文档目录与章节结构索引',
            },
            {
              label: '文档检索索引 (JSON)',
              url: `${SITE_URL}${BASE_PATH}/mcp-search-index.json`,
              description: '纯文本分块与检索索引',
            },
          ],
        }),
      ],
      sidebar: [
        {
          label: '快速开始',
          items: [{ autogenerate: { directory: 'getting-started' } }],
        },
        {
          label: '控制台使用指南',
          items: [{ autogenerate: { directory: 'console' } }],
        },
        {
          label: '团队与权限管理',
          items: [{ autogenerate: { directory: 'team' } }],
        },
        {
          label: '命令行与 AI 助手',
          items: [{ autogenerate: { directory: 'tools' } }],
        },
      ],
    }),
  ],
});
