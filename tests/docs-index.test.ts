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
      '请使用 https://<HOST_IP>:8080 与 <API_TOKEN> 访问。',
      '</Aside>',
      '',
      '```ts',
      "import { something } from 'example-pkg';",
      '```',
      '',
      '<CardGrid>',
      '  <LinkCard title="CLI 指南" href="/developer/cli-guide/" description="命令行文档" />',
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
    expect(md).toContain('<HOST_IP>');
    expect(md).toContain('<API_TOKEN>');
    expect(md).toContain('- [CLI 指南](/developer/cli-guide/) — 命令行文档');
  });

  it('builds catalog and plain-text search chunks with terms', () => {
    const docs = [
      {
        id: 'index',
        title: '首页',
        description: '总览',
        body: '## 导航\n\n欢迎来到 AILS 文档站。',
      },
      {
        id: 'developer/cli-guide',
        title: 'CLI 指南',
        description: '命令行与 MCP',
        body: '## 认证\n\n运行 `ails auth status -o json` 查看状态。',
        sidebarOrder: 1,
      },
    ];

    const catalog = buildCatalogFromDocs(docs, 'https://ails-docs.example.com');
    expect(catalog.schema_version).toBe('1.0.0');
    expect(catalog.locale).toBe('zh-CN');
    expect(catalog.sections).toHaveLength(7);
    expect(catalog.docs.map((d) => d.md_url)).toEqual([
      '/md/index.md',
      '/md/developer/cli-guide.md',
    ]);

    const searchIndex = buildSearchIndexFromDocs(docs);
    expect(searchIndex.total_docs).toBe(2);
    expect(searchIndex.chunks.some((c) => c.terms.includes('ails') && c.heading === '认证')).toBe(
      true,
    );

    const parsed = extractHeadingsAndChunks('# CLI 指南\n\n## 认证\n\n内容', {
      slug: 'developer/cli-guide',
      section: 'developer',
      title: 'CLI 指南',
      url: '/developer/cli-guide/',
      md_url: '/md/developer/cli-guide.md',
    });
    expect(parsed.headings).toEqual([{ depth: 2, text: '认证', anchor: '认证' }]);
  });

  it('matches Starlight github-slugger for underscores, markdown links, and operators like +', () => {
    expect(slugifyHeading('read_only_hint 参数与 [WebMCP 指南](/ai-docs/webmcp-and-llms/)')).toBe(
      'read_only_hint-参数与-webmcp-指南',
    );
    expect(slugifyHeading('CLI + MCP 双通道调度')).toBe('cli--mcp-双通道调度');
    expect(slugifyHeading('get_doc_markdown 工具调用')).toBe('get_doc_markdown-工具调用');

    const parsed = extractHeadingsAndChunks('## get_current_page + read_only_hint\n\n正文内容', {
      slug: 'ai-docs/webmcp-and-llms',
      section: 'ai-docs',
      title: 'WebMCP 与 LLMs',
      url: '/ai-docs/webmcp-and-llms/',
      md_url: '/md/ai-docs/webmcp-and-llms.md',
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
    expect(slugFromPathname('/ails-scheduler-docs/developer/cli-guide', '/ails-scheduler-docs')).toBe(
      'developer/cli-guide',
    );
    expect(slugFromPathname('/developer/cli-guide/', '/ails-scheduler-docs')).toBeNull();

    const docs = [
      {
        id: 'index',
        title: '首页',
        description: '总览',
        body: '## 导航\n\n欢迎来到 AILS 文档站。',
      },
      {
        id: 'developer/cli-guide',
        title: 'CLI 指南',
        description: '命令行与 MCP',
        body: '## 认证\n\n运行 `ails auth status -o json` 查看状态。',
        sidebarOrder: 1,
      },
    ];

    const catalog = buildCatalogFromDocs(docs, 'https://abcdqwerxsa.github.io', '/ails-scheduler-docs');
    expect(catalog.site).toBe('https://abcdqwerxsa.github.io');
    expect(catalog.llms.index).toBe('/ails-scheduler-docs/llms.txt');
    expect(catalog.llms.sets['cli-and-mcp']).toBe('/ails-scheduler-docs/_llms-txt/cli-and-mcp.txt');
    expect(catalog.docs.map((d) => d.url)).toEqual([
      '/ails-scheduler-docs/',
      '/ails-scheduler-docs/developer/cli-guide/',
    ]);
    expect(catalog.docs.map((d) => d.markdown_url)).toEqual([
      '/ails-scheduler-docs/md/index.md',
      '/ails-scheduler-docs/md/developer/cli-guide.md',
    ]);

    const searchIndex = buildSearchIndexFromDocs(docs, '/ails-scheduler-docs');
    const cliChunk = searchIndex.chunks.find(
      (c) => c.slug === 'developer/cli-guide' && c.heading === '认证',
    );
    expect(cliChunk?.url).toBe('/ails-scheduler-docs/developer/cli-guide/#认证');
    expect(cliChunk?.markdown_url).toBe('/ails-scheduler-docs/md/developer/cli-guide.md');
  });
});
