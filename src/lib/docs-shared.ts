export const MCP_SCHEMA_VERSION = '1.0.0';
export const DOCS_LOCALE = 'zh-CN';
export const DEFAULT_SITE_URL = 'https://abcdqwerxsa.github.io';

/** 规范化站点子路径前缀：根部署返回 `''`，子路径统一规范为 `'/subpath'`（无尾斜杠）。 */
export function normalizeBasePath(rawBase?: string): string {
  const trimmed = (rawBase ?? '').trim();
  if (!trimmed || trimmed === '/') return '';
  const cleaned = trimmed.replace(/^\/+|\/+$/g, '');
  return cleaned ? `/${cleaned}` : '';
}

/** 读取当前运行时（Astro/Vite/Vitest）注入的 BASE_URL，并规范化。 */
export function getRuntimeBasePath(): string {
  const rawBase =
    typeof import.meta !== 'undefined' && typeof import.meta.env !== 'undefined'
      ? import.meta.env.BASE_URL
      : '/';
  return normalizeBasePath(rawBase);
}

/** 为站内绝对路径幂等拼接部署子路径前缀；外链与同前缀路径保持原样。 */
export function withBasePath(path: string, rawBase?: string): string {
  if (/^(?:https?:|mailto:|tel:|\/\/)/i.test(path)) return path;
  const base = rawBase !== undefined ? normalizeBasePath(rawBase) : getRuntimeBasePath();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!base) return normalizedPath;
  if (normalizedPath === base || normalizedPath.startsWith(`${base}/`)) {
    return normalizedPath;
  }
  return normalizedPath === '/' ? `${base}/` : `${base}${normalizedPath}`;
}

/** 从站内路径剥离部署子路径前缀，还原相对站点根的路径（以 `/` 开头）。 */
export function stripBasePath(pathname: string, rawBase?: string): string {
  const base = rawBase !== undefined ? normalizeBasePath(rawBase) : getRuntimeBasePath();
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`;
  if (!base) return normalized;
  if (normalized === base) return '/';
  if (normalized.startsWith(`${base}/`)) {
    return normalized.slice(base.length);
  }
  return normalized;
}

/** 将浏览器 location.pathname（兼容子路径前缀与 index.html）解析为文档 slug。 */
export function slugFromPathname(pathname: string, rawBase?: string): string | null {
  const base = rawBase !== undefined ? normalizeBasePath(rawBase) : getRuntimeBasePath();
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`;
  let relative = normalized;
  if (base) {
    if (normalized === base || normalized === `${base}/`) {
      relative = '/';
    } else if (normalized.startsWith(`${base}/`)) {
      relative = normalized.slice(base.length);
    } else {
      return null;
    }
  }
  let trimmed = relative.replace(/^\/+|\/+$/g, '');
  if (trimmed.endsWith('/index.html')) {
    trimmed = trimmed.slice(0, -'/index.html'.length);
  } else if (trimmed === 'index.html') {
    trimmed = '';
  } else if (trimmed.endsWith('.html')) {
    trimmed = trimmed.slice(0, -'.html'.length);
  }
  return trimmed === '' ? 'index' : trimmed;
}

export interface SectionDefinition {
  id: string;
  label: string;
  order: number;
}

export const DOC_SECTIONS: readonly SectionDefinition[] = [
  { id: 'getting-started', label: '快速入门', order: 1 },
  { id: 'architecture', label: '架构与调度', order: 2 },
  { id: 'console', label: '控制台指南', order: 3 },
  { id: 'administration', label: '平台治理', order: 4 },
  { id: 'developer', label: '开发者与 CLI / MCP', order: 5 },
  { id: 'operations', label: '部署与运维', order: 6 },
  { id: 'ai-docs', label: 'AI 文档与 WebMCP', order: 7 },
];

export interface DocHeading {
  depth: number;
  text: string;
  anchor: string;
}

export interface McpCatalogSection {
  id: string;
  label: string;
  order: number;
  doc_count: number;
  docs: string[];
}

export interface McpCatalogDoc {
  slug: string;
  section: string;
  title: string;
  description: string;
  url: string;
  md_url: string;
  markdown_url: string;
  headings: DocHeading[];
  word_count: number;
  order: number;
}

export interface McpCatalog {
  schema_version: string;
  site: string;
  locale: string;
  llms: {
    index: string;
    small: string;
    full: string;
    sets: Record<string, string>;
  };
  sections: McpCatalogSection[];
  docs: McpCatalogDoc[];
}

export interface SearchChunk {
  id: string;
  slug: string;
  section: string;
  title: string;
  heading: string;
  heading_path: string[];
  url: string;
  md_url: string;
  markdown_url: string;
  text: string;
  terms: string[];
}

export interface McpSearchIndex {
  schema_version: string;
  locale: string;
  total_docs: number;
  total_chunks: number;
  chunks: SearchChunk[];
}

/** 规范化文档 slug（用于页面 URL 与目录归属）。 */
export function normalizeDocSlug(rawId: string): string {
  const cleaned = rawId.replace(/^\/+|\/+$/g, '');
  if (!cleaned || cleaned === 'index') return 'index';
  if (cleaned.endsWith('/index')) return cleaned.slice(0, -'/index'.length);
  return cleaned;
}

/** 规范化静态 Markdown 端点路由 slug（确保根首页输出为 /md/index.md）。 */
export function normalizeMarkdownSlug(rawId: string): string {
  const cleaned = rawId.replace(/^\/+|\/+$/g, '');
  if (!cleaned || cleaned === 'index') return 'index';
  return cleaned;
}

export function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[`*~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/ /g, '-');
}
