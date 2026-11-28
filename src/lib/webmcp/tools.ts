import {
  getRuntimeBasePath,
  normalizeBasePath,
  slugFromPathname,
  slugifyHeading,
  stripBasePath,
  withBasePath,
} from '../docs-shared';
import { createSearchIndexLoader, executeSearchOnIndex } from './search';
import type {
  DocSuggestion,
  FetchLike,
  GetCurrentPageArgs,
  GetCurrentPageResult,
  GetDocMarkdownArgs,
  GetDocMarkdownResult,
  ListSectionsArgs,
  ListSectionsResult,
  McpCatalog,
  McpCatalogDoc,
  SearchDocsArgs,
  SearchDocsResult,
  WebMcpAnnotations,
  WebMcpRuntimeDependencies,
  WebMcpToolDefinition,
} from './types';

export const CATALOG_URL = '/mcp-catalog.json';
export const MIN_DOC_MAX_CHARS = 500;
export const MAX_DOC_MAX_CHARS = 32_000;
export const DEFAULT_DOC_MAX_CHARS = 16_000;
export const DEFAULT_CURRENT_PAGE_MAX_CHARS = 12_000;
const FETCH_TIMEOUT_MS = 10_000;

const READ_ONLY_ANNOTATIONS: WebMcpAnnotations = {
  readOnlyHint: true,
  consequentialHint: false,
};

const SAFE_MARKDOWN_PATH_RE = /^\/md\/[a-z0-9/_-]+\.md$/i;

export function clampDocMaxChars(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.trunc(value);
  return Math.min(MAX_DOC_MAX_CHARS, Math.max(MIN_DOC_MAX_CHARS, rounded));
}

function resolveCatalogMarkdownUrl(doc: McpCatalogDoc): string {
  return doc.markdown_url ?? doc.md_url;
}

/** 校验并规范化待查询的文档 slug，阻断路径穿越与非法 URL/查询串。 */
function extractSafeSlugCandidate(rawSlug: unknown): string | null {
  if (typeof rawSlug !== 'string') return null;
  const trimmed = rawSlug.trim();
  if (!trimmed) return null;
  if (
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes(':') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    trimmed.includes('%') ||
    /\s/.test(trimmed)
  ) {
    return null;
  }

  const normalized = trimmed.replace(/^\/+|\/+$/g, '');
  return normalized === '' ? 'index' : normalized;
}

/** 从白名单目录中匹配最相近的推荐文档。 */
function buildSlugSuggestions(rawSlug: string, docs: McpCatalogDoc[], limit = 5): DocSuggestion[] {
  const probe = rawSlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, ' ');
  const tokens = probe.split(/[\s/_-]+/).filter((token) => token.length >= 2);

  const scored = docs.map((doc) => {
    const haystack = `${doc.slug} ${doc.title} ${doc.section}`.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 1;
    }
    return { doc, score };
  });

  return scored
    .toSorted((a, b) => b.score - a.score || a.doc.order - b.doc.order)
    .slice(0, limit)
    .map(({ doc }) => ({
      slug: doc.slug,
      title: doc.title,
      section: doc.section,
      url: doc.url,
    }));
}

/** 按指定标题（文本或锚点）截取 Markdown 对应章节内容（支持代码块跳过）。 */
export function sliceMarkdownByHeading(
  markdown: string,
  headingQuery: string,
): { heading: string; content: string } | null {
  const normalizedTarget = headingQuery.trim().toLowerCase();
  if (!normalizedTarget) return null;
  const normalizedAnchor = slugifyHeading(headingQuery);

  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  let activeFence: { char: '`' | '~'; length: number } | null = null;

  interface HeadingPosition {
    lineIndex: number;
    depth: number;
    text: string;
    anchor: string;
  }

  const headings: HeadingPosition[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (activeFence) {
      const closeMatch = line.match(/^[ \t]*(`{3,}|~{3,})[ \t]*$/);
      if (
        closeMatch &&
        closeMatch[1][0] === activeFence.char &&
        closeMatch[1].length >= activeFence.length
      ) {
        activeFence = null;
      }
      continue;
    }

    const fenceMatch = line.match(/^[ \t]*(`{3,}|~{3,})(.*)$/);
    if (fenceMatch && !(fenceMatch[1][0] === '`' && (fenceMatch[2] ?? '').includes('`'))) {
      activeFence = { char: fenceMatch[1][0] as '`' | '~', length: fenceMatch[1].length };
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const text = headingMatch[2].trim();
      headings.push({
        lineIndex: i,
        depth: headingMatch[1].length,
        text,
        anchor: slugifyHeading(text),
      });
    }
  }

  const exactMatch =
    headings.find(
      (h) =>
        h.text.toLowerCase() === normalizedTarget ||
        (normalizedAnchor !== '' && h.anchor === normalizedAnchor),
    ) ?? headings.find((h) => h.text.toLowerCase().includes(normalizedTarget));

  if (!exactMatch) return null;

  const startIdx = exactMatch.lineIndex;
  let endIdx = lines.length;
  for (const candidate of headings) {
    if (candidate.lineIndex > startIdx && candidate.depth <= exactMatch.depth) {
      endIdx = candidate.lineIndex;
      break;
    }
  }

  return {
    heading: exactMatch.text,
    content: lines.slice(startIdx, endIdx).join('\n').trim() + '\n',
  };
}

/** 按最大字符上限安全截断 Markdown（保证返回值严格 <= maxChars）。 */
export function truncateMarkdown(
  markdown: string,
  maxChars: number,
): { markdown: string; truncated: boolean; totalChars: number; returnedChars: number } {
  const totalChars = markdown.length;
  if (totalChars <= maxChars) {
    return {
      markdown,
      truncated: false,
      totalChars,
      returnedChars: totalChars,
    };
  }

  const suffix = '\n\n...[truncated]';
  const budget = Math.max(0, maxChars - suffix.length);
  let sliceEnd = budget;

  // 若末尾 20% 区间内存在换行边界，优先在换行处截断，避免破坏词句
  const lastNewline = markdown.lastIndexOf('\n', budget);
  if (lastNewline > Math.floor(budget * 0.8)) {
    sliceEnd = lastNewline;
  }

  const truncatedText = `${markdown.slice(0, sliceEnd).trimEnd()}${suffix}`;
  return {
    markdown: truncatedText,
    truncated: true,
    totalChars,
    returnedChars: truncatedText.length,
  };
}

function createCatalogLoader(fetcher?: FetchLike, basePath?: string) {
  let cachedCatalog: McpCatalog | null = null;
  let pendingPromise: Promise<McpCatalog> | null = null;
  const catalogUrl = withBasePath(CATALOG_URL, basePath);

  return {
    async load(): Promise<McpCatalog> {
      if (cachedCatalog) return cachedCatalog;
      if (pendingPromise) return pendingPromise;

      const fetchImpl: FetchLike = fetcher ?? ((input, init) => globalThis.fetch(input, init));
      pendingPromise = (async () => {
        try {
          const response = await fetchImpl(catalogUrl, {
            credentials: 'same-origin',
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          });
          if (!response.ok) {
            throw new Error(`Failed to fetch ${catalogUrl}: HTTP ${response.status}`);
          }
          const data = (await response.json()) as McpCatalog;
          cachedCatalog = data;
          return data;
        } catch (err) {
          throw new Error(`Unable to load MCP catalog from ${catalogUrl}`, {
            cause: err,
          });
        } finally {
          pendingPromise = null;
        }
      })();

      return pendingPromise;
    },
    reset(): void {
      cachedCatalog = null;
      pendingPromise = null;
    },
  };
}

export interface AilsWebMcpToolSuite {
  tools: WebMcpToolDefinition<Record<string, unknown>, unknown>[];
  invoke: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
  resetCaches: () => void;
}

/** 创建 4 个只读零后端 WebMCP 文档工具实例。 */
export function createAilsWebMcpTools(
  deps: WebMcpRuntimeDependencies = {},
): AilsWebMcpToolSuite {
  const fetchImpl: FetchLike = deps.fetcher ?? ((input, init) => globalThis.fetch(input, init));
  const effectiveBase =
    deps.basePath !== undefined ? normalizeBasePath(deps.basePath) : getRuntimeBasePath();
  const catalogLoader = createCatalogLoader(fetchImpl, effectiveBase);
  const searchLoader = createSearchIndexLoader(fetchImpl, effectiveBase);
  const markdownCache = new Map<string, string>();

  async function fetchSameOriginMarkdown(doc: McpCatalogDoc): Promise<string> {
    const markdownUrl = resolveCatalogMarkdownUrl(doc);
    if (typeof markdownUrl !== 'string' || !markdownUrl) {
      throw new Error(`Refusing unsafe markdown URL from catalog: ${String(markdownUrl)}`);
    }
    const matchesBase = !effectiveBase || markdownUrl.startsWith(`${effectiveBase}/`);
    const relativeMdPath = stripBasePath(markdownUrl, effectiveBase);
    if (!matchesBase || !SAFE_MARKDOWN_PATH_RE.test(relativeMdPath) || markdownUrl.includes('..')) {
      throw new Error(`Refusing unsafe markdown URL from catalog: ${markdownUrl}`);
    }

    const cached = markdownCache.get(markdownUrl);
    if (cached !== undefined) return cached;

    try {
      const response = await fetchImpl(markdownUrl, {
        credentials: 'same-origin',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch ${markdownUrl}: HTTP ${response.status}`);
      }
      const text = await response.text();
      markdownCache.set(markdownUrl, text);
      return text;
    } catch (err) {
      throw new Error(`Unable to load Markdown document at ${markdownUrl}`, {
        cause: err,
      });
    }
  }

  async function listSections(rawArgs: ListSectionsArgs = {}): Promise<ListSectionsResult> {
    const catalog = await catalogLoader.load();
    const sectionFilter =
      typeof rawArgs.section === 'string' && rawArgs.section.trim()
        ? rawArgs.section.trim()
        : null;
    const includeHeadings = rawArgs.include_headings === true;

    const sections = sectionFilter
      ? catalog.sections.filter((sec) => sec.id === sectionFilter)
      : catalog.sections;

    const docs = catalog.docs
      .filter((doc) => (!sectionFilter ? true : doc.section === sectionFilter))
      .map((doc) => ({
        slug: doc.slug,
        section: doc.section,
        title: doc.title,
        description: doc.description,
        url: doc.url,
        markdown_url: resolveCatalogMarkdownUrl(doc),
        word_count: doc.word_count,
        ...(includeHeadings ? { headings: doc.headings } : {}),
      }));

    return {
      schema_version: catalog.schema_version,
      locale: catalog.locale,
      section_filter: sectionFilter,
      sections,
      docs,
      ...(sectionFilter && sections.length === 0 && docs.length === 0
        ? { available_sections: catalog.sections.map((sec) => sec.id) }
        : {}),
    };
  }

  async function searchDocs(rawArgs: SearchDocsArgs): Promise<SearchDocsResult> {
    const query = typeof rawArgs?.query === 'string' ? rawArgs.query : '';
    if (!query.trim()) {
      return executeSearchOnIndex(
        { schema_version: '1.0.0', locale: 'zh-CN', total_docs: 0, total_chunks: 0, chunks: [] },
        { query: '', section: rawArgs?.section, limit: rawArgs?.limit },
      );
    }

    const index = await searchLoader.load();
    return executeSearchOnIndex(index, {
      query,
      section: rawArgs?.section,
      limit: rawArgs?.limit,
    });
  }

  async function getDocMarkdown(rawArgs: GetDocMarkdownArgs): Promise<GetDocMarkdownResult> {
    const catalog = await catalogLoader.load();
    const rawSlug = typeof rawArgs?.slug === 'string' ? rawArgs.slug : '';
    const candidate = extractSafeSlugCandidate(rawSlug);
    const doc = candidate ? catalog.docs.find((entry) => entry.slug === candidate) : undefined;

    if (!doc) {
      return {
        error: 'NOT_FOUND',
        message: `Document slug "${rawSlug}" is not in the catalog whitelist.`,
        suggestions: buildSlugSuggestions(rawSlug, catalog.docs),
      };
    }

    const rawMarkdown = await fetchSameOriginMarkdown(doc);
    let selectedMarkdown = rawMarkdown;
    let matchedHeading: string | null = null;

    if (typeof rawArgs?.heading === 'string' && rawArgs.heading.trim()) {
      const sliced = sliceMarkdownByHeading(rawMarkdown, rawArgs.heading);
      if (!sliced) {
        return {
          error: 'HEADING_NOT_FOUND',
          slug: doc.slug,
          heading: rawArgs.heading.trim(),
          message: `Heading "${rawArgs.heading.trim()}" was not found in "${doc.slug}".`,
          available_headings: doc.headings.map((h) => h.text),
        };
      }
      selectedMarkdown = sliced.content;
      matchedHeading = sliced.heading;
    }

    const maxChars = clampDocMaxChars(rawArgs?.max_chars, DEFAULT_DOC_MAX_CHARS);
    const { markdown, truncated, totalChars, returnedChars } = truncateMarkdown(
      selectedMarkdown,
      maxChars,
    );

    return {
      slug: doc.slug,
      section: doc.section,
      title: doc.title,
      description: doc.description,
      url: doc.url,
      markdown_url: resolveCatalogMarkdownUrl(doc),
      heading: matchedHeading,
      markdown,
      truncated,
      total_chars: totalChars,
      returned_chars: returnedChars,
    };
  }

  async function getCurrentPage(rawArgs: GetCurrentPageArgs = {}): Promise<GetCurrentPageResult> {
    const catalog = await catalogLoader.load();
    const rawMetaSlug = deps.getCurrentSlug
      ? deps.getCurrentSlug()
      : typeof globalThis.document !== 'undefined'
        ? globalThis.document
            .querySelector('meta[name="ails-doc-slug"]')
            ?.getAttribute('content') ?? null
        : null;

    const rawPathname = deps.getCurrentPathname
      ? deps.getCurrentPathname()
      : typeof globalThis.location !== 'undefined'
        ? globalThis.location.pathname
        : null;

    const metaCandidate = extractSafeSlugCandidate(rawMetaSlug);
    const pathnameCandidate = rawPathname
      ? extractSafeSlugCandidate(slugFromPathname(rawPathname, effectiveBase) ?? '')
      : null;
    const normalizedPathnameUrl = rawPathname
      ? rawPathname.endsWith('/') || rawPathname.endsWith('.html')
        ? rawPathname
        : `${rawPathname}/`
      : null;

    const doc =
      (metaCandidate ? catalog.docs.find((entry) => entry.slug === metaCandidate) : undefined) ??
      (pathnameCandidate
        ? catalog.docs.find((entry) => entry.slug === pathnameCandidate)
        : undefined) ??
      (normalizedPathnameUrl
        ? catalog.docs.find((entry) => entry.url === normalizedPathnameUrl)
        : undefined);

    if (!doc) {
      return {
        error: 'NOT_FOUND',
        message: 'Current page slug metadata is missing or not listed in the catalog.',
        suggestions: buildSlugSuggestions(rawMetaSlug ?? rawPathname ?? '', catalog.docs),
      };
    }

    const includeMarkdown = rawArgs.include_markdown !== false;
    const basePayload = {
      slug: doc.slug,
      section: doc.section,
      title: doc.title,
      description: doc.description,
      url: doc.url,
      markdown_url: resolveCatalogMarkdownUrl(doc),
      headings: doc.headings,
    };

    if (!includeMarkdown) {
      return basePayload;
    }

    const rawMarkdown = await fetchSameOriginMarkdown(doc);
    const maxChars = clampDocMaxChars(rawArgs.max_chars, DEFAULT_CURRENT_PAGE_MAX_CHARS);
    const { markdown, truncated, totalChars, returnedChars } = truncateMarkdown(
      rawMarkdown,
      maxChars,
    );

    return {
      ...basePayload,
      markdown,
      truncated,
      total_chars: totalChars,
      returned_chars: returnedChars,
    };
  }

  const tools: WebMcpToolDefinition<Record<string, unknown>, unknown>[] = [
    {
      name: 'list_sections',
      description:
        '列出 AILS Scheduler 文档站的知识分区与页面目录，可按 section 过滤并选择是否返回标题大纲。',
      inputSchema: {
        type: 'object',
        properties: {
          section: {
            type: 'string',
            description:
              '可选，过滤指定分区 ID（如 getting-started、console、team、tools）。',
          },
          include_headings: {
            type: 'boolean',
            description: '可选，是否在返回的文档条目中包含 headings 大纲数组，默认 false。',
            default: false,
          },
        },
        additionalProperties: false,
      },
      annotations: READ_ONLY_ANNOTATIONS,
      execute: (args) => listSections(args as ListSectionsArgs),
    },
    {
      name: 'search_docs',
      description:
        '在静态构建的文档检索索引中执行中英文加权检索，返回命中段落的精确摘要（<= 300 字符）与页面定位。',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: '检索关键词（支持中文短语、英文 CLI 命令与混合查询）。',
          },
          section: {
            type: 'string',
            description: '可选，仅在指定分区内检索。',
          },
          limit: {
            type: 'integer',
            description: '可选，返回最大结果数，范围 1~15，默认 5。',
            minimum: 1,
            maximum: 15,
            default: 5,
          },
        },
        required: ['query'],
        additionalProperties: false,
      },
      annotations: READ_ONLY_ANNOTATIONS,
      execute: (args) => searchDocs(args as unknown as SearchDocsArgs),
    },
    {
      name: 'get_doc_markdown',
      description:
        '按白名单 slug 获取纯净 UTF-8 Markdown 文档正文，支持按章节 heading 切片与 max_chars 安全截断。',
      inputSchema: {
        type: 'object',
        properties: {
          slug: {
            type: 'string',
            description: '目标文档 slug（必须命中目录白名单，如 tools/cli-guide）。',
          },
          heading: {
            type: 'string',
            description: '可选，仅提取匹配的标题章节及其子章节。',
          },
          max_chars: {
            type: 'integer',
            description: '可选，返回最大字符数，范围 500~32000，默认 16000。',
            minimum: 500,
            maximum: 32000,
            default: 16000,
          },
        },
        required: ['slug'],
        additionalProperties: false,
      },
      annotations: READ_ONLY_ANNOTATIONS,
      execute: (args) => getDocMarkdown(args as unknown as GetDocMarkdownArgs),
    },
    {
      name: 'get_current_page',
      description:
        '读取当前浏览文档页面的元信息与对应 Markdown 正文（基于 <meta name="ails-doc-slug">）。',
      inputSchema: {
        type: 'object',
        properties: {
          include_markdown: {
            type: 'boolean',
            description: '可选，是否同时拉取当前页面 Markdown 正文，默认 true。',
            default: true,
          },
          max_chars: {
            type: 'integer',
            description: '可选，正文最大字符数，范围 500~32000，默认 12000。',
            minimum: 500,
            maximum: 32000,
            default: 12000,
          },
        },
        additionalProperties: false,
      },
      annotations: READ_ONLY_ANNOTATIONS,
      execute: (args) => getCurrentPage(args as GetCurrentPageArgs),
    },
  ];

  const toolMap = new Map(tools.map((tool) => [tool.name, tool]));

  return {
    tools,
    async invoke(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
      const tool = toolMap.get(name);
      if (!tool) {
        return {
          error: 'UNKNOWN_TOOL',
          message: `Unknown WebMCP tool "${name}".`,
          available_tools: tools.map((item) => item.name),
        };
      }
      return tool.execute(args);
    },
    resetCaches(): void {
      catalogLoader.reset();
      searchLoader.reset();
      markdownCache.clear();
    },
  };
}
