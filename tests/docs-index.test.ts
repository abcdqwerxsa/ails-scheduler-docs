import { describe, expect, it } from 'vitest';
import {
  buildCatalogFromDocs,
  buildSearchIndexFromDocs,
  extractHeadingsAndChunks,
  stripMdxToCleanMarkdown,
} from '../src/lib/docs-index';
import {
  slugFromPathname,
  slugifyHeading,
  stripBasePath,
  withBasePath,
} from '../src/lib/docs-shared';

describe('docs-index static pipeline', () => {
  it('strips top-level MDX imports and wrappers while preserving fenced imports and placeholders', () => {
    const raw = [
      "import { Aside, CardGrid } from '@astrojs/starlight/components';",
      'import {',
      '  LinkCard,',
      '} from "@astrojs/starlight/components";',
      '',
      '<Aside type="note" title="提示">',
      '请使用 https://ails.example.com 与 <API_TOKEN> 访问。',
      '</Aside>',
      '',
      '```ts',
      "import { something } from 'example-pkg';",
      '```',
      '',
      '<CardGrid>',
      '  <LinkCard title="命令行工具快速上手" href="/tools/cli-guide/" description="命令行指南" />',
      '</CardGrid>',
    ].join('\n');

    const md = stripMdxToCleanMarkdown(raw, {
      title: '测试页',
      description: '简介信息',
    });

    expect(md).toContain('# 测试页');
    expect(md).toContain('> 简介信息');
    expect(md).not.toContain("@astrojs/starlight/components");
    expect(md).toContain("import { something } from 'example-pkg';");
    expect(md).toContain('<API_TOKEN>');
    expect(md).toContain('- [命令行工具快速上手](/tools/cli-guide/) — 命令行指南');
  });

  it('builds 4-section catalog and plain-text search chunks with terms', () => {
    const docs = [
      {
        id: 'index',
        title: '首页',
        description: '总览',
        body: '## 导航\n\n欢迎来到 AILS 文档站。',
      },
      {
        id: 'tools/cli-guide',
        title: '命令行工具快速上手',
        description: '终端上传数据与常用操作',
        body: '## 认证\n\n运行 `ails auth status` 查看登录状态。',
        sidebarOrder: 1,
      },
    ];

    const catalog = buildCatalogFromDocs(docs, 'https://abcdqwerxsa.github.io');
    expect(catalog.schema_version).toBe('1.0.0');
    expect(catalog.locale).toBe('zh-CN');
    expect(catalog.sections).toHaveLength(4);
    expect(catalog.sections.map((s) => s.id)).toEqual([
      'getting-started',
      'console',
      'team',
      'tools',
    ]);
    expect(catalog.docs.map((d) => d.md_url)).toEqual([
      '/md/index.md',
      '/md/tools/cli-guide.md',
    ]);

    const searchIndex = buildSearchIndexFromDocs(docs);
    expect(searchIndex.total_docs).toBe(2);
    expect(searchIndex.chunks.some((c) => c.terms.includes('ails') && c.heading === '认证')).toBe(
      true,
    );

    const parsed = extractHeadingsAndChunks('# 命令行工具快速上手\n\n## 认证\n\n内容', {
      slug: 'tools/cli-guide',
      section: 'tools',
      title: '命令行工具快速上手',
      url: '/tools/cli-guide/',
      md_url: '/md/tools/cli-guide.md',
    });
    expect(parsed.headings).toEqual([{ depth: 2, text: '认证', anchor: '认证' }]);
  });

  it('matches Starlight github-slugger for underscores, markdown links, and operators like +', () => {
    expect(slugifyHeading('read_only_hint 参数与 [AI 文档指南](/tools/ai-docs/)')).toBe(
      'read_only_hint-参数与-ai-文档指南',
    );
    expect(slugifyHeading('命令行 + AI 助手协作')).toBe('命令行--ai-助手协作');
    expect(slugifyHeading('get_doc_markdown 工具调用')).toBe('get_doc_markdown-工具调用');

    const parsed = extractHeadingsAndChunks('## get_current_page + read_only_hint\n\n正文内容', {
      slug: 'tools/ai-docs',
      section: 'tools',
      title: '让 AI 助手阅读本文档',
      url: '/tools/ai-docs/',
      md_url: '/md/tools/ai-docs.md',
    });
    expect(parsed.headings).toEqual([
      {
        depth: 2,
        text: 'get_current_page + read_only_hint',
        anchor: 'get_current_page--read_only_hint',
      },
    ]);
  });

  it('prefixes URLs cleanly with subpath BASE_URL (/ails-scheduler-docs)', () => {
    expect(withBasePath('/mcp-catalog.json', '/ails-scheduler-docs/')).toBe(
      '/ails-scheduler-docs/mcp-catalog.json',
    );
    expect(withBasePath('/ails-scheduler-docs/mcp-catalog.json', '/ails-scheduler-docs')).toBe(
      '/ails-scheduler-docs/mcp-catalog.json',
    );
    expect(withBasePath('/', '/ails-scheduler-docs')).toBe('/ails-scheduler-docs/');
    expect(stripBasePath('/ails-scheduler-docs/md/index.md', '/ails-scheduler-docs')).toBe(
      '/md/index.md',
    );
    expect(slugFromPathname('/ails-scheduler-docs/', '/ails-scheduler-docs')).toBe('index');
    expect(slugFromPathname('/ails-scheduler-docs/tools/cli-guide', '/ails-scheduler-docs')).toBe(
      'tools/cli-guide',
    );
    expect(slugFromPathname('/tools/cli-guide/', '/ails-scheduler-docs')).toBeNull();

    const docs = [
      {
        id: 'index',
        title: '首页',
        description: '总览',
        body: '## 导航\n\n欢迎来到 AILS 文档站。',
      },
      {
        id: 'tools/cli-guide',
        title: '命令行工具快速上手',
        description: '终端上传数据与常用操作',
        body: '## 认证\n\n运行 `ails auth status` 查看状态。',
        sidebarOrder: 1,
      },
    ];

    const catalog = buildCatalogFromDocs(docs, 'https://abcdqwerxsa.github.io', '/ails-scheduler-docs');
    expect(catalog.site).toBe('https://abcdqwerxsa.github.io');
    expect(catalog.llms.index).toBe('/ails-scheduler-docs/llms.txt');
    expect(catalog.llms.sets['user-guide']).toBe('/ails-scheduler-docs/_llms-txt/user-guide.txt');
    expect(catalog.llms.sets['cli-and-ai']).toBe('/ails-scheduler-docs/_llms-txt/cli-and-ai.txt');
    expect(catalog.docs.map((d) => d.url)).toEqual([
      '/ails-scheduler-docs/',
      '/ails-scheduler-docs/tools/cli-guide/',
    ]);
    expect(catalog.docs.map((d) => d.markdown_url)).toEqual([
      '/ails-scheduler-docs/md/index.md',
      '/ails-scheduler-docs/md/tools/cli-guide.md',
    ]);

    const searchIndex = buildSearchIndexFromDocs(docs, '/ails-scheduler-docs');
    const cliChunk = searchIndex.chunks.find(
      (c) => c.slug === 'tools/cli-guide' && c.heading === '认证',
    );
    expect(cliChunk?.url).toBe('/ails-scheduler-docs/tools/cli-guide/#认证');
    expect(cliChunk?.markdown_url).toBe('/ails-scheduler-docs/md/tools/cli-guide.md');
  });
});
