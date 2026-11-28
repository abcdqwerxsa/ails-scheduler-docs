import { afterEach, describe, expect, it, vi } from 'vitest';
import type { McpCatalog, McpSearchIndex } from '../src/lib/docs-index';
import { cleanupAilsWebMcp, registerAilsWebMcp } from '../src/lib/webmcp/register';
import { createAilsWebMcpTools } from '../src/lib/webmcp/tools';
import type { BrowserModelContext, WebMcpToolDefinition } from '../src/lib/webmcp/types';

const SAMPLE_CATALOG: McpCatalog = {
  schema_version: '1.0.0',
  site: 'https://abcdqwerxsa.github.io',
  locale: 'zh-CN',
  llms: {
    index: '/llms.txt',
    small: '/llms-small.txt',
    full: '/llms-full.txt',
    sets: {
      'user-guide': '/_llms-txt/user-guide.txt',
      'cli-and-ai': '/_llms-txt/cli-and-ai.txt',
    },
  },
  sections: [
    {
      id: 'getting-started',
      label: '快速开始',
      order: 1,
      doc_count: 1,
      docs: ['getting-started/overview'],
    },
    {
      id: 'tools',
      label: '命令行与 AI 助手',
      order: 4,
      doc_count: 1,
      docs: ['tools/cli-guide'],
    },
  ],
  docs: [
    {
      slug: 'getting-started/overview',
      section: 'getting-started',
      title: '平台简介',
      description: '1 分钟了解 AILS 平台核心研发能力。',
      url: '/getting-started/overview/',
      md_url: '/md/getting-started/overview.md',
      markdown_url: '/md/getting-started/overview.md',
      headings: [{ depth: 2, text: '三种使用方式', anchor: '三种使用方式' }],
      word_count: 120,
      order: 1,
    },
    {
      slug: 'tools/cli-guide',
      section: 'tools',
      title: '命令行工具快速上手',
      description: '安装 ails 命令行工具与常用命令速查。',
      url: '/tools/cli-guide/',
      md_url: '/md/tools/cli-guide.md',
      markdown_url: '/md/tools/cli-guide.md',
      headings: [
        { depth: 2, text: '登录与切换默认项目', anchor: '登录与切换默认项目' },
        { depth: 2, text: '6 类高频日常命令速查', anchor: '6-类高频日常命令速查' },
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
      title: '平台简介',
      heading: '三种使用方式',
      heading_path: ['平台简介', '三种使用方式'],
      url: '/getting-started/overview/#三种使用方式',
      md_url: '/md/getting-started/overview.md',
      markdown_url: '/md/getting-started/overview.md',
      text: 'AILS Scheduler 是一站式云端算力调度与模型微调推理平台，支持网页控制台、命令行与 AI 助手。',
      terms: ['ails', 'scheduler', '网页', '控制台', '命令行', '调度', '微调', '推理'],
    },
    {
      id: 'tools/cli-guide#0',
      slug: 'tools/cli-guide',
      section: 'tools',
      title: '命令行工具快速上手',
      heading: '登录与切换默认项目',
      heading_path: ['命令行工具快速上手', '登录与切换默认项目'],
      url: '/tools/cli-guide/#登录与切换默认项目',
      md_url: '/md/tools/cli-guide.md',
      markdown_url: '/md/tools/cli-guide.md',
      text: `执行 ails auth login --no-browser 通过短码授权完成远程终端登录。${LONG_FILLER}`,
      terms: ['ails', 'auth', 'login', 'cli', '终端', '短码', '登录'],
    },
  ],
};

const SAMPLE_CLI_MARKDOWN = `# 命令行工具快速上手

> 安装 ails 命令行工具与常用命令速查。

## 登录与切换默认项目

执行以下命令登录：

\`\`\`sh
ails auth login --no-browser
\`\`\`

### 环境变量与配置文件

优先使用命令行登录，避免泄露个人令牌。

## 6 类高频日常命令速查

1. 查看算力额度：\`ails pools quotas\`
2. 体检自查：\`ails doctor\`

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
    if (input === '/md/tools/cli-guide.md') {
      return new Response(SAMPLE_CLI_MARKDOWN, {
        status: 200,
        headers: { 'Content-Type': 'text/markdown' },
      });
    }
    if (input === '/md/getting-started/overview.md') {
      return new Response('# 平台简介\n\n> 平台介绍。\n\n## 三种使用方式\n\n网页控制台为主。\n', {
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

function createMockWindowEnv(slug: string | null = 'tools/cli-guide', withFooter = false) {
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

    const { target, mockWin, mockDoc } = createMockWindowEnv('tools/cli-guide');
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

    const { target, mockWin, mockDoc } = createMockWindowEnv('tools/cli-guide');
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
    const { mockWin, mockDoc } = createMockWindowEnv('tools/cli-guide');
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

  it('mounts idempotent WebMCP status badge inside footer > .meta linking to /tools/ai-docs/', () => {
    const readyEnv = createMockWindowEnv('tools/cli-guide', true);
    readyEnv.mockDoc.modelContext = { registerTool: vi.fn() };
    registerAilsWebMcp({
      windowObj: readyEnv.mockWin,
      documentObj: readyEnv.mockDoc,
      navigatorObj: {} as Navigator,
      fetcher: createMockFetcher(),
    });

    const readyBadge = readyEnv.footerMeta?.children[0];
    expect(readyBadge?.id).toBe('ails-webmcp-badge');
    expect(readyBadge?.getAttribute('href')).toBe('/tools/ai-docs/');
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
      getCurrentSlug: () => 'tools/cli-guide',
    });

    const compact = (await suite.invoke('list_sections', {
      section: 'tools',
      include_headings: false,
    })) as { docs: Array<{ slug: string; headings?: unknown[] }> };

    expect(compact.docs).toHaveLength(1);
    expect(compact.docs[0].slug).toBe('tools/cli-guide');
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
      query: 'ails 短码登录',
      limit: 5,
    })) as { results: Array<{ slug: string; snippet: string }> };

    expect(first.results.length).toBeGreaterThan(0);
    expect(first.results[0].slug).toBe('tools/cli-guide');
    expect(first.results[0].snippet.length).toBeLessThanOrEqual(300);

    // 再次检索复用内存缓存，不重复 fetch /mcp-search-index.json
    const clamped = (await suite.invoke('search_docs', {
      query: '微调',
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
      'tools/cli-guide?x=1',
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
      slug: 'tools/cli-guide',
      heading: '登录与切换默认项目',
    })) as { heading: string; markdown: string; truncated: boolean };

    expect(sliced.heading).toBe('登录与切换默认项目');
    expect(sliced.markdown).toContain('### 环境变量与配置文件');
    expect(sliced.markdown).not.toContain('## 6 类高频日常命令速查');
    expect(sliced.truncated).toBe(false);

    // 截断上限下界夹紧到 500 字符并验证返回值长度 <= 500
    const truncated = (await suite.invoke('get_doc_markdown', {
      slug: 'tools/cli-guide',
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
      getCurrentSlug: () => 'tools/cli-guide',
    });

    const metaOnly = (await suite.invoke('get_current_page', {
      include_markdown: false,
    })) as { slug: string; markdown?: string };

    expect(metaOnly.slug).toBe('tools/cli-guide');
    expect(metaOnly.markdown).toBeUndefined();

    const full = (await suite.invoke('get_current_page', {
      max_chars: 600,
    })) as { slug: string; markdown: string; truncated: boolean };

    expect(full.slug).toBe('tools/cli-guide');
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
          'user-guide': `${BASE}/_llms-txt/user-guide.txt`,
          'cli-and-ai': `${BASE}/_llms-txt/cli-and-ai.txt`,
        },
      },
      sections: [...SAMPLE_CATALOG.sections],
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
      if (input === `${BASE}/md/tools/cli-guide.md`) {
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
      pathname: `${BASE}/tools/cli-guide/`,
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
    expect(badge?.getAttribute('href')).toBe(`${BASE}/tools/ai-docs/`);

    const currentFromPath = (await handle.invoke('get_current_page', {
      include_markdown: false,
    })) as { slug: string; url: string; markdown_url: string };
    expect(currentFromPath.slug).toBe('tools/cli-guide');
    expect(currentFromPath.url).toBe(`${BASE}/tools/cli-guide/`);
    expect(currentFromPath.markdown_url).toBe(`${BASE}/md/tools/cli-guide.md`);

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
      slug: 'tools/cli-guide',
      heading: '登录与切换默认项目',
    })) as { url: string; markdown_url: string; markdown: string };
    expect(docRes.url).toBe(`${BASE}/tools/cli-guide/`);
    expect(docRes.markdown_url).toBe(`${BASE}/md/tools/cli-guide.md`);
    expect(docRes.markdown).toContain('ails auth login');

    const searchRes = (await rootSuite.invoke('search_docs', {
      query: 'ails auth',
    })) as { results: Array<{ url: string; markdown_url: string }> };
    expect(searchRes.results[0].url).toContain(`${BASE}/`);
    expect(searchRes.results[0].markdown_url).toBe(`${BASE}/md/tools/cli-guide.md`);

    // 3. 验证超出子路径的 pathname 返回 NOT_FOUND，而不越权匹配
    const outOfBaseSuite = createAilsWebMcpTools({
      fetcher,
      basePath: BASE,
      getCurrentPathname: () => '/tools/cli-guide/',
    });
    const missing = (await outOfBaseSuite.invoke('get_current_page', {})) as { error: string };
    expect(missing.error).toBe('NOT_FOUND');
  });

  it('rejects malformed catalog entries missing markdown_url/md_url with a controlled error instead of TypeError', async () => {
    const malformedCatalog: McpCatalog = {
      ...SAMPLE_CATALOG,
      docs: [
        {
          ...SAMPLE_CATALOG.docs[0],
          md_url: undefined as unknown as string,
          markdown_url: undefined as unknown as string,
        },
      ],
    };

    const fetcher = vi.fn(async (input: string) => {
      if (input === '/mcp-catalog.json') {
        return new Response(JSON.stringify(malformedCatalog), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Unexpected fetch', { status: 500 });
    });

    const suite = createAilsWebMcpTools({ fetcher });
    await expect(
      suite.invoke('get_doc_markdown', { slug: 'getting-started/overview' }),
    ).rejects.toThrow('Refusing unsafe markdown URL from catalog');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('wraps registerTool execute() results as MCP text content blocks while keeping __ailsWebMCP.invoke() raw', async () => {
    const registered: Array<{ def: WebMcpToolDefinition; signal?: AbortSignal }> = [];
    const navMc: BrowserModelContext = {
      registerTool: vi.fn((def, options) => {
        registered.push({ def, signal: options?.signal });
      }),
    };

    const { mockWin, mockDoc } = createMockWindowEnv('tools/cli-guide');
    const mockNav = { modelContext: navMc } as unknown as Navigator;

    const handle = registerAilsWebMcp({
      windowObj: mockWin,
      documentObj: mockDoc,
      navigatorObj: mockNav,
      fetcher: createMockFetcher(),
    });

    expect(registered).toHaveLength(4);

    const callInputs: Record<string, Record<string, unknown>> = {
      list_sections: { section: 'tools' },
      search_docs: { query: 'ails 短码登录' },
      get_doc_markdown: { slug: 'getting-started/overview' },
      get_current_page: { include_markdown: false },
    };

    for (const { def } of registered) {
      const args = callInputs[def.name] ?? {};
      const mcpRes = (await def.execute(args)) as {
        content: Array<{ type: string; text: string }>;
      };
      expect(mcpRes).toEqual({
        content: [{ type: 'text', text: expect.any(String) }],
      });
      const parsed = JSON.parse(mcpRes.content[0].text) as unknown;
      const rawRes = await handle.invoke(def.name, args);
      expect(parsed).toEqual(rawRes);
    }
  });

  it('auto-registers when navigator.modelContext is injected late on window load and updates badge & handle', () => {
    const registered: string[] = [];
    const unregistered: string[] = [];
    const { target, mockWin, mockDoc, footerMeta } = createMockWindowEnv('tools/cli-guide', true);
    const mockNav: { modelContext?: BrowserModelContext } = {};

    const initialHandle = registerAilsWebMcp({
      windowObj: mockWin,
      documentObj: mockDoc,
      navigatorObj: mockNav as Navigator,
      fetcher: createMockFetcher(),
    });

    expect(initialHandle.apiSource).toBe('none');
    expect(mockWin.__ailsWebMCP?.apiSource).toBe('none');
    expect(footerMeta?.children[0]?.getAttribute('data-webmcp-state')).toBe('unsupported');
    expect(footerMeta?.children[0]?.querySelector('.ails-webmcp-badge__state')?.textContent).toBe('N/A');

    // 模拟浏览器扩展（如 Muse）在 window.load 时才注入 navigator.modelContext
    mockNav.modelContext = {
      registerTool: vi.fn((def) => {
        registered.push(def.name);
      }),
      unregisterTool: vi.fn((name) => {
        unregistered.push(name);
      }),
    };

    target.dispatchEvent(new Event('load'));

    expect(registered).toEqual([
      'list_sections',
      'search_docs',
      'get_doc_markdown',
      'get_current_page',
    ]);
    expect(mockWin.__ailsWebMCP?.apiSource).toBe('navigator.modelContext');
    expect(footerMeta?.children[0]?.getAttribute('data-webmcp-state')).toBe('ready');
    expect(footerMeta?.children[0]?.querySelector('.ails-webmcp-badge__state')?.textContent).toBe(
      'RO · 4 TOOLS',
    );

    // pagehide 后应完整注销延迟补注册的 4 个工具
    target.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: false }));
    expect(unregistered).toEqual([
      'list_sections',
      'search_docs',
      'get_doc_markdown',
      'get_current_page',
    ]);
  });

  it('auto-registers via retry timers for async extension injection and cancels pending timers on success or cleanup', () => {
    vi.useFakeTimers();
    try {
      const registered: string[] = [];
      const { target, mockWin, mockDoc, footerMeta } = createMockWindowEnv('tools/cli-guide', true);
      const mockNav: { modelContext?: BrowserModelContext } = {};

      registerAilsWebMcp({
        windowObj: mockWin,
        documentObj: mockDoc,
        navigatorObj: mockNav as Navigator,
        fetcher: createMockFetcher(),
      });

      // 250ms 时扩展尚未注入，仍处于降级状态
      vi.advanceTimersByTime(250);
      expect(mockWin.__ailsWebMCP?.apiSource).toBe('none');
      expect(registered).toHaveLength(0);

      // 在 800ms 定时器触发前扩展异步挂载了 navigator.modelContext
      mockNav.modelContext = {
        registerTool: vi.fn((def) => {
          registered.push(def.name);
        }),
      };

      vi.advanceTimersByTime(550);
      expect(registered).toHaveLength(4);
      expect(mockWin.__ailsWebMCP?.apiSource).toBe('navigator.modelContext');
      expect(footerMeta?.children[0]?.getAttribute('data-webmcp-state')).toBe('ready');
      expect(footerMeta?.children[0]?.querySelector('.ails-webmcp-badge__state')?.textContent).toBe(
        'RO · 4 TOOLS',
      );

      // 后续 2000ms 定时器已被清除，不应重复注册
      vi.advanceTimersByTime(2000);
      expect(registered).toHaveLength(4);

      cleanupAilsWebMcp();

      // 验证在扩展始终未注入的场景下调用 pagehide / cleanup 会取消所有未触发定时器
      const lateRegistered: string[] = [];
      const secondEnv = createMockWindowEnv('getting-started/overview', true);
      const secondNav: { modelContext?: BrowserModelContext } = {};
      registerAilsWebMcp({
        windowObj: secondEnv.mockWin,
        documentObj: secondEnv.mockDoc,
        navigatorObj: secondNav as Navigator,
        fetcher: createMockFetcher(),
      });

      secondEnv.target.dispatchEvent(new Event('pagehide'));
      secondNav.modelContext = {
        registerTool: vi.fn((def) => {
          lateRegistered.push(def.name);
        }),
      };
      vi.advanceTimersByTime(5000);
      expect(lateRegistered).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('honors per-execution AbortSignal, rejects async registerTool rejections safely, and returns structured errors on non-abort network errors', async () => {
    const asyncRejectApi: BrowserModelContext = {
      registerTool: vi.fn((_def, options) => {
        if (options !== undefined) {
          return Promise.reject(new TypeError('Async options unsupported'));
        }
        return Promise.resolve();
      }),
    };

    const { mockWin, mockDoc } = createMockWindowEnv('getting-started/overview');
    registerAilsWebMcp({
      windowObj: mockWin,
      documentObj: mockDoc,
      navigatorObj: { modelContext: asyncRejectApi } as unknown as Navigator,
      fetcher: createMockFetcher(),
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(asyncRejectApi.registerTool).toHaveBeenCalledTimes(8); // 4 次 options 异步拒绝后各回退 1 次单参

    cleanupAilsWebMcp();

    // 验证 execute(args, { signal }) 透传并响应取消信号（中止时重新抛出；非中止网络错误结构化返回）
    const failingFetch = vi.fn(async (_input: string, init?: RequestInit) => {
      if (init?.signal?.aborted) {
        throw new Error('Aborted before fetch');
      }
      return new Response('Server Error', { status: 500 });
    });

    const suite = createAilsWebMcpTools({ fetcher: failingFetch });
    const getDocTool = suite.tools.find((t) => t.name === 'get_doc_markdown')!;

    // 验证 inputSchema 声明了 enum 且不重复默认值/上下限到 description
    const listSectionsTool = suite.tools.find((t) => t.name === 'list_sections')!;
    expect(listSectionsTool.inputSchema.properties.section.enum).toEqual([
      'getting-started',
      'console',
      'team',
      'tools',
    ]);
    expect(getDocTool.inputSchema.properties.max_chars.description).not.toMatch(/500|32000|16000/);

    // 1. 非中止的 HTTP 500 错误：结构化返回 { error: "EXECUTION_ERROR", message } 而非 throw
    const structuredErr = (await getDocTool.execute(null as unknown as Record<string, unknown>)) as {
      content: Array<{ type: string; text: string }>;
    };
    const parsedErr = JSON.parse(structuredErr.content[0].text) as { error: string; message: string };
    expect(parsedErr.error).toBe('EXECUTION_ERROR');
    expect(parsedErr.message).toContain('Unable to load MCP catalog');

    // 2. 执行级 AbortSignal 已中止：按 WebMCP 规范重新抛出异常，不吞掉取消态
    const execController = new AbortController();
    execController.abort(new Error('Agent cancelled execution'));
    await expect(
      getDocTool.execute({ slug: 'getting-started/overview' }, { signal: execController.signal }),
    ).rejects.toThrow('Agent cancelled execution');
  });
});
