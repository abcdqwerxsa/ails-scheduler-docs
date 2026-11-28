import { withBasePath } from '../docs-shared';
import type {
  FetchLike,
  McpSearchIndex,
  SearchChunk,
  SearchDocHit,
  SearchDocsResult,
} from './types';

export const SEARCH_INDEX_URL = '/mcp-search-index.json';
export const DEFAULT_SEARCH_LIMIT = 5;
export const MIN_SEARCH_LIMIT = 1;
export const MAX_SEARCH_LIMIT = 15;
export const MAX_SNIPPET_CHARS = 300;
const FETCH_TIMEOUT_MS = 10_000;

export interface TokenizedQuery {
  normalizedQuery: string;
  asciiTokens: string[];
  cjkPhrases: string[];
  cjkBigrams: string[];
}

export interface SearchIndexLoader {
  load: () => Promise<McpSearchIndex>;
  reset: () => void;
}

/** 限制检索条数范围在 [1, 15]，默认 5。 */
export function clampSearchLimit(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_SEARCH_LIMIT;
  }
  const rounded = Math.trunc(value);
  return Math.min(MAX_SEARCH_LIMIT, Math.max(MIN_SEARCH_LIMIT, rounded));
}

/** 创建懒加载并带并发去重与内存缓存的检索索引加载器。 */
export function createSearchIndexLoader(
  fetcher?: FetchLike,
  basePath?: string,
): SearchIndexLoader {
  let cachedIndex: McpSearchIndex | null = null;
  let pendingPromise: Promise<McpSearchIndex> | null = null;
  const searchIndexUrl = withBasePath(SEARCH_INDEX_URL, basePath);

  return {
    async load(): Promise<McpSearchIndex> {
      if (cachedIndex) return cachedIndex;
      if (pendingPromise) return pendingPromise;

      const fetchImpl: FetchLike = fetcher ?? ((input, init) => globalThis.fetch(input, init));
      pendingPromise = (async () => {
        try {
          const response = await fetchImpl(searchIndexUrl, {
            credentials: 'same-origin',
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          });
          if (!response.ok) {
            throw new Error(`Failed to fetch ${searchIndexUrl}: HTTP ${response.status}`);
          }
          const data = (await response.json()) as McpSearchIndex;
          cachedIndex = data;
          return data;
        } catch (err) {
          throw new Error(`Unable to load MCP search index from ${searchIndexUrl}`, {
            cause: err,
          });
        } finally {
          pendingPromise = null;
        }
      })();

      return pendingPromise;
    },
    reset(): void {
      cachedIndex = null;
      pendingPromise = null;
    },
  };
}

/** 将用户查询拆分为 ASCII 标识词项、中文整词与 CJK bigram。 */
export function tokenizeQuery(rawQuery: string): TokenizedQuery {
  const normalizedQuery = rawQuery.trim().toLowerCase();
  const asciiSet = new Set<string>();
  const phraseSet = new Set<string>();
  const bigramSet = new Set<string>();

  for (const match of normalizedQuery.matchAll(/[a-z0-9][a-z0-9._/-]*/g)) {
    const token = match[0];
    if (token.length >= 1) asciiSet.add(token);
    for (const part of token.split(/[./_-]+/)) {
      if (part.length >= 2) asciiSet.add(part);
    }
  }

  for (const match of normalizedQuery.matchAll(/[\p{Script=Han}]+/gu)) {
    const segment = match[0];
    if (segment.length >= 2) {
      phraseSet.add(segment);
      for (let i = 0; i < segment.length - 1; i += 1) {
        bigramSet.add(segment.slice(i, i + 2));
      }
    } else if (segment.length === 1) {
      phraseSet.add(segment);
    }
  }

  return {
    normalizedQuery,
    asciiTokens: [...asciiSet],
    cjkPhrases: [...phraseSet],
    cjkBigrams: [...bigramSet],
  };
}

/** 计算单条分块的中英文加权匹配分值。 */
export function scoreSearchChunk(chunk: SearchChunk, query: TokenizedQuery): number {
  if (!query.normalizedQuery) return 0;

  const titleLower = chunk.title.toLowerCase();
  const headingLower = chunk.heading.toLowerCase();
  const pathLower = chunk.heading_path.join(' ').toLowerCase();
  const textLower = chunk.text.toLowerCase();
  const termsSet = new Set(chunk.terms.map((t) => t.toLowerCase()));

  let score = 0;

  // 完整短语精确加权
  if (query.normalizedQuery.length >= 2) {
    if (titleLower.includes(query.normalizedQuery)) score += 14;
    if (headingLower.includes(query.normalizedQuery)) score += 12;
    if (pathLower.includes(query.normalizedQuery)) score += 8;
    if (textLower.includes(query.normalizedQuery)) score += 7;
  }

  // ASCII 标识符 / CLI / 协议词项加权
  for (const token of query.asciiTokens) {
    let matched = false;
    if (titleLower.includes(token)) {
      score += 6;
      matched = true;
    }
    if (headingLower.includes(token)) {
      score += 5;
      matched = true;
    }
    if (termsSet.has(token)) {
      score += 3.5;
      matched = true;
    }
    if (textLower.includes(token)) {
      score += 2.5;
      matched = true;
    }
    if (matched && token.length >= 4) {
      score += 0.5;
    }
  }

  // 中文连续词组加权
  for (const phrase of query.cjkPhrases) {
    if (titleLower.includes(phrase)) score += 8;
    if (headingLower.includes(phrase)) score += 6.5;
    if (termsSet.has(phrase)) score += 4;
    if (textLower.includes(phrase)) score += 3.5;
  }

  // CJK 二元切片召回与加权
  for (const bigram of query.cjkBigrams) {
    if (titleLower.includes(bigram)) score += 2.5;
    if (headingLower.includes(bigram)) score += 2;
    if (termsSet.has(bigram)) score += 1.5;
    if (textLower.includes(bigram)) score += 1;
  }

  return Number(score.toFixed(2));
}

/** 围绕最佳命中位置裁剪 <= 300 字符的可读摘要。 */
export function buildSnippet(
  text: string,
  query: TokenizedQuery,
  maxChars = MAX_SNIPPET_CHARS,
): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxChars) return compact;

  const lower = compact.toLowerCase();
  const candidates = [
    query.normalizedQuery,
    ...query.cjkPhrases,
    ...query.asciiTokens,
    ...query.cjkBigrams,
  ].filter((item) => item.length >= 1);

  let matchIndex = -1;
  for (const needle of candidates) {
    const idx = lower.indexOf(needle);
    if (idx !== -1) {
      matchIndex = idx;
      break;
    }
  }

  const budget = Math.max(10, maxChars - 3);
  if (matchIndex <= 40) {
    return `${compact.slice(0, budget).trimEnd()}...`;
  }

  const halfWindow = Math.floor((maxChars - 6) / 2);
  const start = Math.max(0, matchIndex - halfWindow);
  const end = Math.min(compact.length, start + (start > 0 ? maxChars - 6 : budget));
  const prefix = start > 0 ? '...' : '';
  const suffix = end < compact.length ? '...' : '';
  const slice = compact.slice(start, end).trim();
  const combined = `${prefix}${slice}${suffix}`;

  return combined.length <= maxChars ? combined : `${combined.slice(0, maxChars - 3)}...`;
}

/** 在给定索引数据上执行中英文加权检索。 */
export function executeSearchOnIndex(
  index: McpSearchIndex,
  options: { query: string; section?: string; limit?: number },
): SearchDocsResult {
  const rawQuery = typeof options.query === 'string' ? options.query.trim() : '';
  const limit = clampSearchLimit(options.limit);
  const sectionFilter =
    typeof options.section === 'string' && options.section.trim()
      ? options.section.trim()
      : null;

  if (!rawQuery) {
    return {
      query: '',
      section: sectionFilter,
      limit,
      total_matches: 0,
      results: [],
      error: 'INVALID_ARGUMENT',
      message: 'Query string must be a non-empty string.',
    };
  }

  const tokenized = tokenizeQuery(rawQuery);
  const scored: SearchDocHit[] = [];

  for (const chunk of index.chunks) {
    if (sectionFilter && chunk.section !== sectionFilter) {
      continue;
    }
    const score = scoreSearchChunk(chunk, tokenized);
    if (score <= 0) continue;

    scored.push({
      slug: chunk.slug,
      section: chunk.section,
      title: chunk.title,
      heading: chunk.heading,
      heading_path: chunk.heading_path,
      url: chunk.url,
      markdown_url: chunk.md_url,
      score,
      snippet: buildSnippet(chunk.text, tokenized, MAX_SNIPPET_CHARS),
    });
  }

  const sorted = scored.toSorted((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
  return {
    query: rawQuery,
    section: sectionFilter,
    limit,
    total_matches: sorted.length,
    results: sorted.slice(0, limit),
  };
}
