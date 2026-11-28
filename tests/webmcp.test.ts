import { afterEach, describe, expect, it, vi } from 'vitest';
import type { McpCatalog, McpSearchIndex } from '../src/lib/docs-index';
import { cleanupAilsWebMcp, registerAilsWebMcp } from '../src/lib/webmcp/register';
import { createAilsWebMcpTools } from '../src/lib/webmcp/tools';
import type { BrowserModelContext, WebMcpToolDefinition } from '../src/lib/webmcp/types';

const SAMPLE_CATALOG: McpCatalog = {
  schema_version: '1.0.0',
  site: 'https://ails-docs.example.com',
  locale: 'zh-CN',
  llms: {
    index: '/llms.txt',
    small: '/llms-small.txt',
    full: '/llms-full.txt',
    sets: {
      'cli-and-mcp': '/_llms-txt/cli-and-mcp.txt',
      deployment: '/_llms-txt/deployment.txt',
      console: '/_llms-txt/console.txt',
    },
  },
  sections: [
    { id: 'getting-started', label: '快速入门', order: 1, doc_count: 1, docs: ['getting-started/overview'] },
    { id: 'developer', label: '开发者与 CLI / MCP', order: 5, doc_count: 1, docs: ['developer/cli-guide'] },
  ],
  docs: [
    {
      slug: 'getting-started/overview',
      section: 'getting-started',
      title: '平台总览与核心概念',
      description: '了解 AILS 异构算力调度平台。',
      url: '/getting-started/overview/',
      md_url: '/md/getting-started/overview.md',
      markdown_url: '/md/getting-started/overview.md',
      headings: [{ depth: 2, text: '核心定位', anchor: '核心定位' }],
      word_count: 120,
      order: 1,
    },
    {
      slug: 'developer/cli-guide',
      section: 'developer',
      title: 'ails CLI 与 MCP Code Mode',
      description: 'CLI 命令行与 MCP 工具指南。',
      url: '/developer/cli-guide/',
      md_url: '/md/developer/cli-guide.md',
      markdown_url: '/md/developer/cli-guide.md',
      headings: [
        { depth: 2, text: '快速认证', anchor: '快速认证' },
        { depth: 2, text: 'MCP Code Mode 四步工作流', anchor: 'mcp-code-mode-四步工作流' },
      ],
      word_count: 300,
      order: 1,
    },
  ],
};

const LONG_FILLER = '这是用于测试最大字符截断行为的多行文本内容。'.repeat(60);

const SAMPLE_SEARCH_INDEX: McpSearchIndex = {
  schema_version: '1.0.0',
  locale: 'zh-CN',
  total_docs: 2,
  total_chunks: 2,
  chunks: [
    {
      id: 'getting-started/overview#0',
      slug: 'getting-started/overview',
      section: 'getting-started',
      title: '平台总览与核心概念',
      heading: '核心定位',
      heading_path: ['平台总览与核心概念', '核心定位'],
      url: '/getting-started/overview/#核心定位',
      md_url: '/md/getting-started/overview.md',
      markdown_url: '/md/getting-started/overview.md',
      text: 'AILS Scheduler 面向 GPU 与昇腾 Ascend NPU 提供统一批调度与推理网关能力。',
      terms: ['ails', 'scheduler', 'gpu', 'ascend', 'npu', '统一', '调度', '推理'],
    },
    {
      id: 'developer/cli-guide#0',
      slug: 'developer/cli-guide',
      section: 'developer',
      title: 'ails CLI 与 MCP Code Mode',
      heading: '快速认证',
      heading_path: ['ails CLI 与 MCP Code Mode', '快速认证'],
      url: '/developer/cli-guide/#快速认证',
      md_url: '/md/developer/cli-guide.md',
      markdown_url: '/md/developer/cli-guide.md',
      text: `执行 ails auth login --no-browser 完成设备码认证并获取访问上下文。${LONG_FILLER}`,
      terms: ['ails', 'auth', 'login', 'cli', 'mcp', '认证', '设备', '码认'],
    },
  ],
};

const SAMPLE_CLI_MARKDOWN = `# ails CLI 与 MCP Code Mode

> CLI 命令行与 MCP 工具指南。

## 快速认证

执行以下命令登录：

\`\`\`sh
ails auth login --no-browser
\`\`\`

### 环境变量

使用 \`AILS_TOKEN\` 进行自动化认证。

## MCP Code Mode 四步工作流

1. 调用 \`whoami\`
2. 调用 \`search\`

${'补充说明段落，用于验证超长文档按 max_chars 截断。'.repeat(40)}
`;

function createMockFetcher() {
  const fetchSpy = vi.fn(async (input: string) => {
    if (input === '/mcp-catalog.json') {
      return new Response(JSON.stringify(SAMPLE_CATALOG), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (input === '/mcp-search-index.json') {
      return new Response(JSON.stringify(SAMPLE_SEARCH_INDEX), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (input === '/md/developer/cli-guide.md') {
      return new Response(SAMPLE_CLI_MARKDOWN, {
        status: 200,
        headers: { 'Content-Type': 'text/markdown' },
      });
    }
    if (input === '/md/getting-started/overview.md') {
      return new Response('# 平台总览与核心概念\n\n> 了解 AILS。\n\n## 核心定位\n\n统一调度。\n', {
        status: 200,
        headers: { 'Content-Type': 'text/markdown' },
      });
    }
    return new Response('Not Found', { status: 404 });
  });

  return fetchSpy;
}

interface MockDomElement {
  tagName: string;
  id: string;
  className: string;
  textContent: string;
  children: MockDomElement[];
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  appendChild: (child: MockDomElement) => MockDomElement;
  querySelector: (selector: string) => MockDomElement | null;
}

function createMockDomElement(tagName: string): MockDomElement {
  const attrs = new Map<string, string>();
  const children: MockDomElement[] = [];
  const el: MockDomElement = {
    tagName: tagName.toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    children,
    setAttribute(k: string, v: string) {
      attrs.set(k, v);
      if (k === 'id') el.id = v;
      if (k === 'class') el.className = v;
    },
    getAttribute(k: string) {
      return attrs.get(k) ?? null;
    },
    appendChild(child: MockDomElement) {
      children.push(child);
      return child;
    },
    querySelector(selector: string) {
      if (selector.startsWith('.')) {
        const cls = selector.slice(1);
        for (const child of children) {
          if (child.className.split(/\s+/).includes(cls)) return child;
        }
      }
      return null;
    },
  };
  return el;
}

function createMockWindowEnv(slug: string | null = 'developer/cli-guide', withFooter = false) {
  const target = new EventTarget();
  const mockWin = {
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  } as unknown as Window;

  const footerMeta = withFooter ? createMockDomElement('div') : null;
  if (footerMeta) footerMeta.className = 'meta';

  const mockDoc = {
    readyState: 'complete',
    createElement: (tag: string) => createMockDomElement(tag),
    getElementById: (id: string) => {
      if (!footerMeta) return null;
      return footerMeta.children.find((child) => child.id === id) ?? null;
    },
    querySelector: (selector: string) => {
      if (selector === 'meta[name="ails-doc-slug"]' && slug !== null) {
        return { getAttribute: (attr: string) => (attr === 'content' ? slug : null) };
      }
      if (selector === 'footer > .meta') {
        return footerMeta;
      }
      return null;
    },
  } as unknown as Document;

  return { target, mockWin, mockDoc, footerMeta };
}

afterEach(() => {
  cleanupAilsWebMcp();
});

describe('WebMCP registration engine', () => {
  it('prefers document.modelContext, passes AbortSignal, deduplicates, and cleans up on pagehide', async () => {
    const registered: Array<{ def: WebMcpToolDefinition; signal?: AbortSignal }> = [];
    const unregistered: string[] = [];

    const docMc: BrowserModelContext = {
      registerTool: vi.fn((def, options) => {
        registered.push({ def, signal: options?.signal });
      }),
      unregisterTool: vi.fn((name) => {
        unregistered.push(name);
      }),
    };
    const navMc: BrowserModelContext = {
      registerTool: vi.fn(),
    };

    const { target, mockWin, mockDoc } = createMockWindowEnv('developer/cli-guide');
    mockDoc.modelContext = docMc;
    const mockNav = { modelContext: navMc } as unknown as Navigator;
    const fetcher = createMockFetcher();

    const handle1 = registerAilsWebMcp({
      windowObj: mockWin,
      documentObj: mockDoc,
      navigatorObj: mockNav,
      fetcher,
    });
    // 二次重复调用应保持幂等，不重复注册
    const handle2 = registerAilsWebMcp({
      windowObj: mockWin,
      documentObj: mockDoc,
      navigatorObj: mockNav,
      fetcher,
    });

    expect(handle1).toBe(handle2);
    expect(handle1.apiSource).toBe('document.modelContext');
    expect(mockWin.__ailsWebMCP).toBe(handle1);
    expect(registered).toHaveLength(4);
    expect(navMc.registerTool).not.toHaveBeenCalled();

    for (const item of registered) {
      expect(item.def.annotations).toEqual({
        readOnlyHint: true,
        consequentialHint: false,
      });
      expect(item.signal?.aborted).toBe(false);
    }

    // 触发 pagehide：中止信号并兜底调用 unregisterTool
    target.dispatchEvent(new Event('pagehide'));
    for (const item of registered) {
      expect(item.signal?.aborted).toBe(true);
    }
    expect(unregistered).toEqual([
      'list_sections',
      'search_docs',
      'get_doc_markdown',
      'get_current_page',
    ]);
  });

  it('keeps registered tools active across bfcache pagehide (persisted: true) and cleans up when persisted is false', () => {
    const registered: Array<{ def: WebMcpToolDefinition; signal?: AbortSignal }> = [];
    const unregistered: string[] = [];

    const docMc: BrowserModelContext = {
      registerTool: vi.fn((def, options) => {
        registered.push({ def, signal: options?.signal });
      }),
      unregisterTool: vi.fn((name) => {
        unregistered.push(name);
      }),
    };

    const { target, mockWin, mockDoc } = createMockWindowEnv('developer/cli-guide');
    mockDoc.modelContext = docMc;

    const handle = registerAilsWebMcp({
      windowObj: mockWin,
      documentObj: mockDoc,
      navigatorObj: {} as Navigator,
      fetcher: createMockFetcher(),
    });

    expect(registered).toHaveLength(4);

    // 模拟进入 bfcache（persisted: true）：不应中止 AbortSignal 或注销工具
    target.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }));
    expect(mockWin.__ailsWebMCP).toBe(handle);
    for (const item of registered) {
      expect(item.signal?.aborted).toBe(false);
    }
    expect(unregistered).toEqual([]);

    // 模拟真实页面卸载（persisted: false）：监听器仍在且应触发清理
    target.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: false }));
    for (const item of registered) {
      expect(item.signal?.aborted).toBe(true);
    }
    expect(unregistered).toEqual([
      'list_sections',
      'search_docs',
      'get_doc_markdown',
      'get_current_page',
    ]);
  });

  it('falls back to navigator.modelContext and single-arg registerTool when options arg is rejected', () => {
    const singleArgCalls: string[] = [];
    const navMc: BrowserModelContext = {
      registerTool: vi.fn((def, options) => {
        if (options !== undefined) {
          throw new TypeError('Legacy single-arg registerTool');
        }
        singleArgCalls.push(def.name);
      }),
    };

    const { mockWin, mockDoc } = createMockWindowEnv('getting-started/overview');
    const mockNav = { modelContext: navMc } as unknown as Navigator;

    const handle = registerAilsWebMcp({
      windowObj: mockWin,
      documentObj: mockDoc,
      navigatorObj: mockNav,
      fetcher: createMockFetcher(),
    });

    expect(handle.apiSource).toBe('navigator.modelContext');
    expect(singleArgCalls).toEqual([
      'list_sections',
      'search_docs',
      'get_doc_markdown',
      'get_current_page',
    ]);
  });

  it('degrades silently with zero errors when neither modelContext namespace exists', async () => {
    const { mockWin, mockDoc } = createMockWindowEnv('developer/cli-guide');
    const mockNav = {} as Navigator;
    const fetcher = createMockFetcher();

    const handle = registerAilsWebMcp({
      windowObj: mockWin,
      documentObj: mockDoc,
      navigatorObj: mockNav,
      fetcher,
    });

    expect(handle.apiSource).toBe('none');
    expect(handle.tools.map((t) => t.name)).toEqual([
      'list_sections',
      'search_docs',
      'get_doc_markdown',
      'get_current_page',
    ]);

    const res = (await mockWin.__ailsWebMCP!.invoke('list_sections', {})) as {
      sections: unknown[];
    };
    expect(res.sections).toHaveLength(2);
  });

  it('mounts idempotent WebMCP status badge inside footer > .meta for ready, unsupported, and degraded states', () => {
    const readyEnv = createMockWindowEnv('developer/cli-guide', true);
    readyEnv.mockDoc.modelContext = { registerTool: vi.fn() };
    registerAilsWebMcp({
      windowObj: readyEnv.mockWin,
      documentObj: readyEnv.mockDoc,
      navigatorObj: {} as Navigator,
      fetcher: createMockFetcher(),
    });

    const readyBadge = readyEnv.footerMeta?.children[0];
    expect(readyBadge?.id).toBe('ails-webmcp-badge');
    expect(readyBadge?.getAttribute('data-webmcp-state')).toBe('ready');
    expect(readyBadge?.querySelector('.ails-webmcp-badge__state')?.textContent).toBe('RO · 4 TOOLS');
    expect(readyEnv.footerMeta?.children).toHaveLength(1);

    cleanupAilsWebMcp();

    const unsupportedEnv = createMockWindowEnv('getting-started/overview', true);
    registerAilsWebMcp({
      windowObj: unsupportedEnv.mockWin,
      documentObj: unsupportedEnv.mockDoc,
      navigatorObj: {} as Navigator,
      fetcher: createMockFetcher(),
    });
    const unsupportedBadge = unsupportedEnv.footerMeta?.children[0];
    expect(unsupportedBadge?.getAttribute('data-webmcp-state')).toBe('unsupported');
    expect(unsupportedBadge?.querySelector('.ails-webmcp-badge__state')?.textContent).toBe('N/A');

    cleanupAilsWebMcp();

    const degradedEnv = createMockWindowEnv('getting-started/overview', true);
    let callCount = 0;
    degradedEnv.mockDoc.modelContext = {
      registerTool: vi.fn(() => {
        callCount += 1;
        if (callCount > 2) throw new Error('Host limit reached');
      }),
    };
    registerAilsWebMcp({
      windowObj: degradedEnv.mockWin,
      documentObj: degradedEnv.mockDoc,
      navigatorObj: {} as Navigator,
      fetcher: createMockFetcher(),
    });
    const degradedBadge = degradedEnv.footerMeta?.children[0];
    expect(degradedBadge?.getAttribute('data-webmcp-state')).toBe('degraded');
    expect(degradedBadge?.querySelector('.ails-webmcp-badge__state')?.textContent).toBe('DEGRADED');
  });
});

describe('WebMCP 4 tools behavior & security', () => {
  it('list_sections filters by section and respects include_headings', async () => {
    const fetcher = createMockFetcher();
    const suite = createAilsWebMcpTools({
      fetcher,
      getCurrentSlug: () => 'developer/cli-guide',
    });

    const compact = (await suite.invoke('list_sections', {
      section: 'developer',
      include_headings: false,
    })) as { docs: Array<{ slug: string; headings?: unknown[] }> };

    expect(compact.docs).toHaveLength(1);
    expect(compact.docs[0].slug).toBe('developer/cli-guide');
    expect(compact.docs[0].headings).toBeUndefined();

    const withHeadings = (await suite.invoke('list_sections', {
      include_headings: true,
    })) as { docs: Array<{ headings?: unknown[] }> };

    expect(withHeadings.docs).toHaveLength(2);
    expect(withHeadings.docs[1].headings?.length).toBeGreaterThan(0);
  });

  it('search_docs caches search index, weights CJK+ASCII terms, and caps snippet <= 300 chars', async () => {
    const fetcher = createMockFetcher();
    const suite = createAilsWebMcpTools({ fetcher });

    const first = (await suite.invoke('search_docs', {
      query: 'ails 设备码认证',
      limit: 5,
    })) as { results: Array<{ slug: string; snippet: string }> };

    expect(first.results.length).toBeGreaterThan(0);
    expect(first.results[0].slug).toBe('developer/cli-guide');
    expect(first.results[0].snippet.length).toBeLessThanOrEqual(300);

    // 再次检索复用内存缓存，不重复 fetch /mcp-search-index.json
    const clamped = (await suite.invoke('search_docs', {
      query: '调度',
      limit: 99,
    })) as { limit: number };

    expect(clamped.limit).toBe(15);
    const searchFetchCount = fetcher.mock.calls.filter(
      ([url]) => url === '/mcp-search-index.json',
    ).length;
    expect(searchFetchCount).toBe(1);
  });

  it('get_doc_markdown enforces catalog slug whitelist against path traversal, slices headings, and truncates safely', async () => {
    const fetcher = createMockFetcher();
    const suite = createAilsWebMcpTools({ fetcher });

    // 路径穿越与非法 slug 必须命中白名单拦截，且不发出 fetch('/md/...')
    for (const malicious of [
      '../etc/passwd',
      '..\\..\\secret',
      'https://evil.example.com/a',
      'developer/cli-guide?x=1',
      'non-existent/page',
    ]) {
      const blocked = (await suite.invoke('get_doc_markdown', { slug: malicious })) as {
        error: string;
        suggestions: unknown[];
      };
      expect(blocked.error).toBe('NOT_FOUND');
      expect(blocked.suggestions.length).toBeGreaterThan(0);
    }
    expect(fetcher).toHaveBeenCalledTimes(1); // 仅拉取一次 /mcp-catalog.json

    // 章节切片（含子标题，跳过下一同级 ## 标题）
    const sliced = (await suite.invoke('get_doc_markdown', {
      slug: 'developer/cli-guide',
      heading: '快速认证',
    })) as { heading: string; markdown: string; truncated: boolean };

    expect(sliced.heading).toBe('快速认证');
    expect(sliced.markdown).toContain('### 环境变量');
    expect(sliced.markdown).not.toContain('## MCP Code Mode 四步工作流');
    expect(sliced.truncated).toBe(false);

    // 截断上限下界夹紧到 500 字符并验证返回值长度 <= 500
    const truncated = (await suite.invoke('get_doc_markdown', {
      slug: 'developer/cli-guide',
      max_chars: 100,
    })) as { markdown: string; truncated: boolean; returned_chars: number };

    expect(truncated.truncated).toBe(true);
    expect(truncated.returned_chars).toBeLessThanOrEqual(500);
    expect(truncated.markdown.length).toBeLessThanOrEqual(500);
  });

  it('get_current_page reads meta slug and supports include_markdown toggle & truncation', async () => {
    const fetcher = createMockFetcher();
    const suite = createAilsWebMcpTools({
      fetcher,
      getCurrentSlug: () => 'developer/cli-guide',
    });

    const metaOnly = (await suite.invoke('get_current_page', {
      include_markdown: false,
    })) as { slug: string; markdown?: string };

    expect(metaOnly.slug).toBe('developer/cli-guide');
    expect(metaOnly.markdown).toBeUndefined();

    const full = (await suite.invoke('get_current_page', {
      max_chars: 600,
    })) as { slug: string; markdown: string; truncated: boolean };

    expect(full.slug).toBe('developer/cli-guide');
    expect(full.truncated).toBe(true);
    expect(full.markdown.length).toBeLessThanOrEqual(600);
  });

  it('supports subpath base deployment (/ails-scheduler-docs) across fetch URLs, badge href, and pathname fallback', async () => {
    const BASE = '/ails-scheduler-docs';
    const subCatalog: McpCatalog = {
      ...SAMPLE_CATALOG,
      site: 'https://abcdqwerxsa.github.io',
      llms: {
        index: `${BASE}/llms.txt`,
        small: `${BASE}/llms-small.txt`,
        full: `${BASE}/llms-full.txt`,
        sets: {
          'cli-and-mcp': `${BASE}/_llms-txt/cli-and-mcp.txt`,
          deployment: `${BASE}/_llms-txt/deployment.txt`,
          console: `${BASE}/_llms-txt/console.txt`,
        },
      },
      sections: [
        ...SAMPLE_CATALOG.sections,
      ],
      docs: [
        {
          slug: 'index',
          section: 'root',
          title: 'AILS Scheduler',
          description: '平台首页',
          url: `${BASE}/`,
          md_url: `${BASE}/md/index.md`,
          markdown_url: `${BASE}/md/index.md`,
          headings: [{ depth: 2, text: '文档导航分区', anchor: '文档导航分区' }],
          word_count: 80,
          order: 0,
        },
        ...SAMPLE_CATALOG.docs.map((doc) => ({
          ...doc,
          url: `${BASE}${doc.url}`,
          md_url: `${BASE}${doc.md_url}`,
          markdown_url: `${BASE}${doc.markdown_url}`,
        })),
      ],
    };

    const subSearchIndex: McpSearchIndex = {
      ...SAMPLE_SEARCH_INDEX,
      chunks: SAMPLE_SEARCH_INDEX.chunks.map((chunk) => ({
        ...chunk,
        url: `${BASE}${chunk.url}`,
        md_url: `${BASE}${chunk.md_url}`,
        markdown_url: `${BASE}${chunk.markdown_url}`,
      })),
    };

    const fetcher = vi.fn(async (input: string) => {
      if (input === `${BASE}/mcp-catalog.json`) {
        return new Response(JSON.stringify(subCatalog), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (input === `${BASE}/mcp-search-index.json`) {
        return new Response(JSON.stringify(subSearchIndex), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (input === `${BASE}/md/index.md`) {
        return new Response('# AILS Scheduler\n\n首页正文。\n', {
          status: 200,
          headers: { 'Content-Type': 'text/markdown' },
        });
      }
      if (input === `${BASE}/md/developer/cli-guide.md`) {
        return new Response(SAMPLE_CLI_MARKDOWN, {
          status: 200,
          headers: { 'Content-Type': 'text/markdown' },
        });
      }
      return new Response('Not Found', { status: 404 });
    });

    // 1. 注册引擎正确为 footer 微标拼接子路径 href，并通过 location.pathname 兜底匹配当前页
    const env = createMockWindowEnv(null, true);
    (env.mockWin as unknown as { location: { pathname: string } }).location = {
      pathname: `${BASE}/developer/cli-guide/`,
    };
    env.mockDoc.modelContext = { registerTool: vi.fn() };

    const handle = registerAilsWebMcp({
      windowObj: env.mockWin,
      documentObj: env.mockDoc,
      navigatorObj: {} as Navigator,
      fetcher,
      basePath: BASE,
    });

    const badge = env.footerMeta?.children[0];
    expect(badge?.getAttribute('href')).toBe(`${BASE}/ai-docs/webmcp-and-llms/`);

    const currentFromPath = (await handle.invoke('get_current_page', {
      include_markdown: false,
    })) as { slug: string; url: string; markdown_url: string };
    expect(currentFromPath.slug).toBe('developer/cli-guide');
    expect(currentFromPath.url).toBe(`${BASE}/developer/cli-guide/`);
    expect(currentFromPath.markdown_url).toBe(`${BASE}/md/developer/cli-guide.md`);

    // 2. 验证根首页 pathname 匹配（/ails-scheduler-docs/）与 search_docs / get_doc_markdown 路径前缀
    const rootSuite = createAilsWebMcpTools({
      fetcher,
      basePath: BASE,
      getCurrentPathname: () => `${BASE}/`,
    });
    const homePage = (await rootSuite.invoke('get_current_page', {
      include_markdown: true,
    })) as { slug: string; markdown: string };
    expect(homePage.slug).toBe('index');
    expect(homePage.markdown).toContain('首页正文');

    const docRes = (await rootSuite.invoke('get_doc_markdown', {
      slug: 'developer/cli-guide',
      heading: '快速认证',
    })) as { url: string; markdown_url: string; markdown: string };
    expect(docRes.url).toBe(`${BASE}/developer/cli-guide/`);
    expect(docRes.markdown_url).toBe(`${BASE}/md/developer/cli-guide.md`);
    expect(docRes.markdown).toContain('ails auth login');

    const searchRes = (await rootSuite.invoke('search_docs', {
      query: 'ails auth',
    })) as { results: Array<{ url: string; markdown_url: string }> };
    expect(searchRes.results[0].url).toContain(`${BASE}/`);
    expect(searchRes.results[0].markdown_url).toBe(`${BASE}/md/developer/cli-guide.md`);

    // 3. 验证超出子路径的 pathname 返回 NOT_FOUND，而不越权匹配
    const outOfBaseSuite = createAilsWebMcpTools({
      fetcher,
      basePath: BASE,
      getCurrentPathname: () => '/developer/cli-guide/',
    });
    const missing = (await outOfBaseSuite.invoke('get_current_page', {})) as { error: string };
    expect(missing.error).toBe('NOT_FOUND');
  });
});
