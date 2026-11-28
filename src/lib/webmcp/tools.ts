import {
  DOC_SECTIONS,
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
  WebMcpCallToolResult,
  WebMcpInputSchema,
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

export function formatWebMcpToolResult(result: unknown): WebMcpCallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(result) }],
  };
}

export interface AilsWebMcpToolSuite {
  tools: WebMcpToolDefinition<Record<string, unknown>, WebMcpCallToolResult>[];
  invoke: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
  resetCaches: () => void;
}

function asArgsRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function extractExecutionSignal(context: unknown): AbortSignal | undefined {
  if (!context || typeof context !== 'object') return undefined;
  if (typeof AbortSignal !== 'undefined' && context instanceof AbortSignal) {
    return context;
  }
  if ('signal' in context) {
    const candidate = (context as { signal?: unknown }).signal;
    if (candidate && typeof candidate === 'object' && 'aborted' in candidate) {
      return candidate as AbortSignal;
    }
  }
  return undefined;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  if (typeof signal.throwIfAborted === 'function') {
    signal.throwIfAborted();
  }
  throw signal.reason ?? new Error('Tool execution was aborted');
}

async function awaitWithAbort<T>(promise: Promise<T>, execSignal?: AbortSignal): Promise<T> {
  throwIfAborted(execSignal);
  if (!execSignal) return promise;

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(execSignal.reason ?? new Error('Tool execution was aborted'));
    };
    execSignal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        execSignal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        execSignal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

function combineAbortSignals(
  execSignal?: AbortSignal,
  timeoutMs = FETCH_TIMEOUT_MS,
): { signal: AbortSignal; dispose: () => void } {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!execSignal) {
    return { signal: timeoutSignal, dispose: () => {} };
  }
  if (typeof AbortSignal.any === 'function') {
    return { signal: AbortSignal.any([execSignal, timeoutSignal]), dispose: () => {} };
  }

  const controller = new AbortController();
  const onExecAbort = () => controller.abort(execSignal.reason);
  const onTimeoutAbort = () => controller.abort(timeoutSignal.reason);
  if (execSignal.aborted) {
    controller.abort(execSignal.reason);
  } else {
    execSignal.addEventListener('abort', onExecAbort, { once: true });
    timeoutSignal.addEventListener('abort', onTimeoutAbort, { once: true });
  }
  return {
    signal: controller.signal,
    dispose: () => {
      execSignal.removeEventListener('abort', onExecAbort);
      timeoutSignal.removeEventListener('abort', onTimeoutAbort);
    },
  };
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
  const sectionEnum = DOC_SECTIONS.map((sec) => sec.id);

  async function fetchSameOriginMarkdown(
    doc: McpCatalogDoc,
    execSignal?: AbortSignal,
  ): Promise<string> {
    throwIfAborted(execSignal);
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

    const { signal, dispose } = combineAbortSignals(execSignal, FETCH_TIMEOUT_MS);
    try {
      const response = await fetchImpl(markdownUrl, {
        credentials: 'same-origin',
        signal,
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch ${markdownUrl}: HTTP ${response.status}`);
      }
      const text = await response.text();
      if (!execSignal?.aborted) {
        markdownCache.set(markdownUrl, text);
      }
      return text;
    } catch (err) {
      if (execSignal?.aborted) {
        throw err;
      }
      throw new Error(`Unable to load Markdown document at ${markdownUrl}`, {
        cause: err,
      });
    } finally {
      dispose();
    }
  }

  async function listSections(
    rawArgs: ListSectionsArgs = {},
    execSignal?: AbortSignal,
  ): Promise<ListSectionsResult> {
    const safeArgs = asArgsRecord(rawArgs) as ListSectionsArgs;
    const catalog = await awaitWithAbort(catalogLoader.load(), execSignal);
    const sectionFilter =
      typeof safeArgs.section === 'string' && safeArgs.section.trim()
        ? safeArgs.section.trim()
        : null;
    const includeHeadings = safeArgs.include_headings === true;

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

  async function searchDocs(
    rawArgs: SearchDocsArgs,
    execSignal?: AbortSignal,
  ): Promise<SearchDocsResult> {
    const safeArgs = asArgsRecord(rawArgs) as unknown as SearchDocsArgs;
    const query = typeof safeArgs.query === 'string' ? safeArgs.query : '';
    if (!query.trim()) {
      return executeSearchOnIndex(
        { schema_version: '1.0.0', locale: 'zh-CN', total_docs: 0, total_chunks: 0, chunks: [] },
        { query: '', section: safeArgs.section, limit: safeArgs.limit },
      );
    }

    const index = await awaitWithAbort(searchLoader.load(), execSignal);
    return executeSearchOnIndex(index, {
      query,
      section: safeArgs.section,
      limit: safeArgs.limit,
    });
  }

  async function getDocMarkdown(
    rawArgs: GetDocMarkdownArgs,
    execSignal?: AbortSignal,
  ): Promise<GetDocMarkdownResult> {
    const safeArgs = asArgsRecord(rawArgs) as unknown as GetDocMarkdownArgs;
    const catalog = await awaitWithAbort(catalogLoader.load(), execSignal);
    const rawSlug = typeof safeArgs.slug === 'string' ? safeArgs.slug : '';
    const candidate = extractSafeSlugCandidate(rawSlug);
    const doc = candidate ? catalog.docs.find((entry) => entry.slug === candidate) : undefined;

    if (!doc) {
      return {
        error: 'NOT_FOUND',
        message: `Document slug "${rawSlug}" is not in the catalog whitelist.`,
        suggestions: buildSlugSuggestions(rawSlug, catalog.docs),
      };
    }

    const rawMarkdown = await fetchSameOriginMarkdown(doc, execSignal);
    let selectedMarkdown = rawMarkdown;
    let matchedHeading: string | null = null;

    if (typeof safeArgs.heading === 'string' && safeArgs.heading.trim()) {
      const sliced = sliceMarkdownByHeading(rawMarkdown, safeArgs.heading);
      if (!sliced) {
        return {
          error: 'HEADING_NOT_FOUND',
          slug: doc.slug,
          heading: safeArgs.heading.trim(),
          message: `Heading "${safeArgs.heading.trim()}" was not found in "${doc.slug}".`,
          available_headings: doc.headings.map((h) => h.text),
        };
      }
      selectedMarkdown = sliced.content;
      matchedHeading = sliced.heading;
    }

    const maxChars = clampDocMaxChars(safeArgs.max_chars, DEFAULT_DOC_MAX_CHARS);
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

  async function getCurrentPage(
    rawArgs: GetCurrentPageArgs = {},
    execSignal?: AbortSignal,
  ): Promise<GetCurrentPageResult> {
    const safeArgs = asArgsRecord(rawArgs) as GetCurrentPageArgs;
    const catalog = await awaitWithAbort(catalogLoader.load(), execSignal);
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

    const includeMarkdown = safeArgs.include_markdown !== false;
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

    const rawMarkdown = await fetchSameOriginMarkdown(doc, execSignal);
    const maxChars = clampDocMaxChars(safeArgs.max_chars, DEFAULT_CURRENT_PAGE_MAX_CHARS);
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

  interface InternalWebMcpToolEntry {
    name: string;
    description: string;
    inputSchema: WebMcpInputSchema;
    run: (args: Record<string, unknown>, execSignal?: AbortSignal) => Promise<unknown>;
  }

  const toolEntries: InternalWebMcpToolEntry[] = [
    {
      name: 'list_sections',
      description:
        '列出 AILS Scheduler 用户文档站的知识分区与页面目录。当你需要总览文档结构、查找页面路径或读取标题大纲时调用。',
      inputSchema: {
        type: 'object',
        properties: {
          section: {
            type: 'string',
            enum: sectionEnum,
            description: '目标知识分区的标识。',
          },
          include_headings: {
            type: 'boolean',
            description: '是否在每篇文档摘要中附带章节标题大纲。',
            default: false,
          },
        },
        additionalProperties: false,
      },
      run: (args, execSignal) => listSections(args as ListSectionsArgs, execSignal),
    },
    {
      name: 'search_docs',
      description:
        '在 AILS Scheduler 用户文档站中检索中英文关键词，返回匹配段落摘要及定位链接。当用户询问具体功能、故障或命令行用法时调用。',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: '检索关键词或短语，支持中文问句、英文命令名与混合检索。',
          },
          section: {
            type: 'string',
            enum: sectionEnum,
            description: '将检索范围限定在特定知识分区内。',
          },
          limit: {
            type: 'integer',
            description: '期望返回的最大结果条数。',
            minimum: 1,
            maximum: 15,
            default: 5,
          },
        },
        required: ['query'],
        additionalProperties: false,
      },
      run: (args, execSignal) => searchDocs(args as unknown as SearchDocsArgs, execSignal),
    },
    {
      name: 'get_doc_markdown',
      description:
        '获取指定文档页面的纯净 Markdown 正文内容，可用于阅读完整步骤或按小节标题截取。',
      inputSchema: {
        type: 'object',
        properties: {
          slug: {
            type: 'string',
            description: '文档页面路径标识，例如 tools/cli-guide；可先从目录或搜索结果获取。',
          },
          heading: {
            type: 'string',
            description: '目标小节标题文本或锚点，用于仅返回该小节及其子章节内容。',
          },
          max_chars: {
            type: 'integer',
            description: '返回正文内容的最大字符上限。',
            minimum: 500,
            maximum: 32000,
            default: 16000,
          },
        },
        required: ['slug'],
        additionalProperties: false,
      },
      run: (args, execSignal) => getDocMarkdown(args as unknown as GetDocMarkdownArgs, execSignal),
    },
    {
      name: 'get_current_page',
      description:
        '读取用户当前正在浏览文档页面的元信息与对应 Markdown 正文。当用户针对本页内容提问或要求总结当前页面时调用。',
      inputSchema: {
        type: 'object',
        properties: {
          include_markdown: {
            type: 'boolean',
            description: '是否在返回结果中附带页面 Markdown 正文。',
            default: true,
          },
          max_chars: {
            type: 'integer',
            description: '返回正文内容的最大字符上限。',
            minimum: 500,
            maximum: 32000,
            default: 12000,
          },
        },
        additionalProperties: false,
      },
      run: (args, execSignal) => getCurrentPage(args as GetCurrentPageArgs, execSignal),
    },
  ];

  // 遵循 WebMCP 工具定义结构（annotations 置于 execute 之后），并将非中止运行时错误收敛为结构化载荷返回给 Agent
  const tools: WebMcpToolDefinition<Record<string, unknown>, WebMcpCallToolResult>[] =
    toolEntries.map((entry) => ({
      name: entry.name,
      description: entry.description,
      inputSchema: entry.inputSchema,
      execute: async (args, context) => {
        const execSignal = extractExecutionSignal(context);
        try {
          throwIfAborted(execSignal);
          const result = await entry.run(asArgsRecord(args), execSignal);
          return formatWebMcpToolResult(result);
        } catch (err) {
          if (execSignal?.aborted) {
            throw err;
          }
          return formatWebMcpToolResult({
            error: 'EXECUTION_ERROR',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      },
      annotations: READ_ONLY_ANNOTATIONS,
    }));

  const rawToolMap = new Map(toolEntries.map((entry) => [entry.name, entry]));

  return {
    tools,
    async invoke(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
      const entry = rawToolMap.get(name);
      if (!entry) {
        return {
          error: 'UNKNOWN_TOOL',
          message: `Unknown WebMCP tool "${name}".`,
          available_tools: toolEntries.map((item) => item.name),
        };
      }
      return entry.run(asArgsRecord(args));
    },
    resetCaches(): void {
      catalogLoader.reset();
      searchLoader.reset();
      markdownCache.clear();
    },
  };
}
