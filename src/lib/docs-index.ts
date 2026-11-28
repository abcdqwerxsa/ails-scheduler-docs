import {
  DEFAULT_SITE_URL,
  DOC_SECTIONS,
  DOCS_LOCALE,
  MCP_SCHEMA_VERSION,
  getRuntimeBasePath,
  normalizeDocSlug,
  normalizeMarkdownSlug,
  slugifyHeading,
  withBasePath,
  type DocHeading,
  type McpCatalog,
  type McpCatalogDoc,
  type McpCatalogSection,
  type McpSearchIndex,
  type SearchChunk,
  type SectionDefinition,
} from './docs-shared';

export {
  DEFAULT_SITE_URL,
  DOC_SECTIONS,
  DOCS_LOCALE,
  MCP_SCHEMA_VERSION,
  normalizeDocSlug,
  normalizeMarkdownSlug,
  slugifyHeading,
};

export type {
  DocHeading,
  McpCatalog,
  McpCatalogDoc,
  McpCatalogSection,
  McpSearchIndex,
  SearchChunk,
  SectionDefinition,
};

const SECTION_ORDER_MAP = new Map<string, SectionDefinition>(
  DOC_SECTIONS.map((section) => [section.id, section]),
);

export interface RawDocRecord {
  id: string;
  title: string;
  description?: string;
  body: string;
  sidebarOrder?: number;
}

export interface NormalizedDocRecord {
  slug: string;
  markdownSlug: string;
  section: string;
  title: string;
  description: string;
  url: string;
  md_url: string;
  order: number;
  cleanMarkdown: string;
  headings: DocHeading[];
  word_count: number;
}

export function slugToPageUrl(slug: string, basePath?: string): string {
  return withBasePath(slug === 'index' ? '/' : `/${slug}/`, basePath);
}

export function resolveSectionId(slug: string): string {
  if (slug === 'index') return 'root';
  const firstSegment = slug.split('/')[0] ?? '';
  return SECTION_ORDER_MAP.has(firstSegment) ? firstSegment : 'other';
}

/**
 * 判断一行是否为围栏代码块起止标记（``` 或 ~~~），返回围栏字符与长度。
 */
function parseFenceMarker(line: string): { char: '`' | '~'; length: number } | null {
  const match = line.match(/^[ \t]*(`{3,}|~{3,})(.*)$/);
  if (!match) return null;
  const marker = match[1];
  const rest = match[2] ?? '';
  const char = marker[0] as '`' | '~';
  // 反引号围栏的 info string 中不能再包含反引号（CommonMark 规范）
  if (char === '`' && rest.includes('`')) return null;
  return { char, length: marker.length };
}

function isClosingFence(line: string, active: { char: '`' | '~'; length: number }): boolean {
  const match = line.match(/^[ \t]*(`{3,}|~{3,})[ \t]*$/);
  if (!match) return false;
  const marker = match[1];
  return marker[0] === active.char && marker.length >= active.length;
}

/** 读取 JSX 标签属性中的指定字符串字段，例如 title="..." 或 label='...'。 */
function readJsxAttr(tagText: string, attrName: string): string | undefined {
  const regex = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`);
  const match = tagText.match(regex);
  return match?.[1] ?? match?.[2];
}

const KNOWN_MDX_COMPONENTS = new Set([
  'Aside',
  'Badge',
  'Card',
  'CardGrid',
  'Code',
  'FileTree',
  'Icon',
  'LinkButton',
  'LinkCard',
  'ShowcaseImage',
  'ShowcaseText',
  'Steps',
  'TabItem',
  'Tabs',
]);

function transformMdxTagBlock(tagBlock: string): string | null {
  const openOrSelfMatch = tagBlock.match(/^<([A-Z][A-Za-z0-9]*)(?:\s+([\s\S]*?))?(\/?)>$/);
  if (openOrSelfMatch) {
    const [, tagName, rawAttrs = '', selfClose] = openOrSelfMatch;
    if (!KNOWN_MDX_COMPONENTS.has(tagName) && selfClose !== '/') {
      return null;
    }
    if (tagName === 'LinkCard') {
      const title = readJsxAttr(rawAttrs, 'title') ?? '';
      const href = readJsxAttr(rawAttrs, 'href') ?? '';
      const description = readJsxAttr(rawAttrs, 'description') ?? '';
      if (title && href) {
        return description ? `- [${title}](${href}) — ${description}` : `- [${title}](${href})`;
      }
      return '';
    }
    if (tagName === 'Card') {
      const title = readJsxAttr(rawAttrs, 'title');
      return title ? `### ${title}` : '';
    }
    if (tagName === 'TabItem') {
      const label = readJsxAttr(rawAttrs, 'label');
      return label ? `#### ${label}` : '';
    }
    if (tagName === 'Aside') {
      const title = readJsxAttr(rawAttrs, 'title');
      const type = readJsxAttr(rawAttrs, 'type');
      const label = title || (type ? type.toUpperCase() : 'NOTE');
      return `> **${label}**`;
    }
    if (KNOWN_MDX_COMPONENTS.has(tagName) || selfClose === '/') {
      return '';
    }
  }

  const closeMatch = tagBlock.match(/^<\/([A-Z][A-Za-z0-9]*)>$/);
  if (closeMatch && KNOWN_MDX_COMPONENTS.has(closeMatch[1])) {
    return '';
  }

  return null;
}

/**
 * 剥离 MDX 顶层 import/export 声明与常见布局组件标记，输出纯净 UTF-8 Markdown。
 * 围栏代码块内部的 import 语句会被完整保留。
 */
export function stripMdxToCleanMarkdown(
  rawBody: string,
  meta: { title: string; description?: string },
): string {
  const normalized = rawBody.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const output: string[] = [];

  let activeFence: { char: '`' | '~'; length: number } | null = null;
  let inMultilineImport = false;
  let inMdxComment = false;
  let pendingTagLines: string[] | null = null;

  for (const line of lines) {
    if (activeFence) {
      output.push(line);
      if (isClosingFence(line, activeFence)) {
        activeFence = null;
      }
      continue;
    }

    const fence = parseFenceMarker(line);
    if (fence) {
      if (pendingTagLines) {
        output.push(...pendingTagLines);
        pendingTagLines = null;
      }
      activeFence = fence;
      output.push(line);
      continue;
    }

    const trimmed = line.trim();

    if (pendingTagLines) {
      pendingTagLines.push(line);
      if (trimmed.endsWith('>')) {
        const joined = pendingTagLines.map((item) => item.trim()).join(' ');
        const transformed = transformMdxTagBlock(joined);
        if (transformed !== null) {
          output.push(transformed);
        } else {
          output.push(...pendingTagLines);
        }
        pendingTagLines = null;
      }
      continue;
    }

    if (inMdxComment) {
      if (trimmed.includes('*/}')) {
        inMdxComment = false;
      }
      continue;
    }

    if (trimmed.startsWith('{/*')) {
      if (!trimmed.includes('*/}')) {
        inMdxComment = true;
      }
      continue;
    }

    if (inMultilineImport) {
      if (/\bfrom\s+['"][^'"]+['"]\s*;?$/.test(trimmed) || /^['"][^'"]+['"]\s*;?$/.test(trimmed)) {
        inMultilineImport = false;
      }
      continue;
    }

    // 剥离 MDX 顶层 ESM import 声明（含单行与多行块导入）
    if (/^import\s+/.test(trimmed)) {
      const isSingleLine =
        /^import\s+['"][^'"]+['"]\s*;?$/.test(trimmed) ||
        /\bfrom\s+['"][^'"]+['"]\s*;?$/.test(trimmed);
      if (!isSingleLine) {
        inMultilineImport = true;
      }
      continue;
    }

    // 剥离 MDX 顶层 export const / export default 声明
    if (/^export\s+(?:const|let|var|default|function|type|interface)\b/.test(trimmed)) {
      continue;
    }

    const openMultiMatch = trimmed.match(/^<([A-Z][A-Za-z0-9]*)(?:\s+.*)?$/);
    if (openMultiMatch && KNOWN_MDX_COMPONENTS.has(openMultiMatch[1]) && !trimmed.endsWith('>')) {
      pendingTagLines = [line];
      continue;
    }

    const transformedTag = transformMdxTagBlock(trimmed);
    if (transformedTag !== null) {
      output.push(transformedTag);
      continue;
    }

    output.push(line);
  }

  if (pendingTagLines) {
    output.push(...pendingTagLines);
  }

  let body = output
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const headerLines = [`# ${meta.title}`];
  if (meta.description) {
    headerLines.push(`> ${meta.description}`);
  }

  const startsWithTitle = new RegExp(`^#\\s+${escapeRegExp(meta.title)}\\s*(?:\\n|$)`).test(body);
  if (startsWithTitle) {
    return `${body}\n`;
  }

  return body ? `${headerLines.join('\n\n')}\n\n${body}\n` : `${headerLines.join('\n\n')}\n`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 将 Markdown 文本清洗为适合检索索引与 WebMCP 返回的纯文本片段。 */
export function cleanMarkdownToPlainText(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const cleanedLines: string[] = [];
  let activeFence: { char: '`' | '~'; length: number } | null = null;

  for (const line of lines) {
    if (activeFence) {
      if (isClosingFence(line, activeFence)) {
        activeFence = null;
      } else {
        const trimmed = line.trim();
        if (trimmed) cleanedLines.push(trimmed);
      }
      continue;
    }

    const fence = parseFenceMarker(line);
    if (fence) {
      activeFence = fence;
      continue;
    }

    let text = line.trim();
    if (!text) {
      cleanedLines.push('');
      continue;
    }
    // 跳过纯分隔线与表格对齐分隔行
    if (/^([-*_])\1{2,}$/.test(text) || /^\|?(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(text)) {
      continue;
    }

    // 去除标题符号、引用前缀、无序/有序列表前缀
    text = text
      .replace(/^#{1,6}\s+/, '')
      .replace(/^>\s?/, '')
      .replace(/^[-*+]\s+/, '')
      .replace(/^\d+\.\s+/, '');

    // 展开 Markdown 链接与图片，保留可读标签
    text = text
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

    // 表格竖线替换为空格分隔
    if (text.startsWith('|') || text.endsWith('|')) {
      text = text.replace(/\|/g, ' ');
    }

    // 去除行内强调与反引号（保留内部命令/标识符与 <PLACEHOLDER>）
    text = text
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/(^|\s)\*([^*]+)\*(?=\s|$)/g, '$1$2');

    text = text.replace(/\s+/g, ' ').trim();
    if (text) cleanedLines.push(text);
  }

  return cleanedLines
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** 提取用于静态检索的标准化词项（支持英文标识符、命令及中文词段）。 */
export function extractSearchTerms(input: string, maxTerms = 48): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];

  const pushTerm = (token: string) => {
    const normalized = token.trim().toLowerCase();
    if (!normalized || normalized.length < 2 || seen.has(normalized)) return;
    seen.add(normalized);
    terms.push(normalized);
  };

  // 提取英文单词/连字符命令/路径段
  for (const match of input.matchAll(/[A-Za-z0-9][A-Za-z0-9._/-]{1,40}/g)) {
    const raw = match[0];
    pushTerm(raw);
    for (const part of raw.split(/[./_-]+/)) {
      if (part.length >= 2) pushTerm(part);
    }
    if (terms.length >= maxTerms) return terms;
  }

  // 提取连续中文短词块（<= 8 字保留整词，长句拆分为二元词项），提升零后端检索精度
  for (const match of input.matchAll(/[\p{Script=Han}]{2,}/gu)) {
    const segment = match[0];
    if (segment.length <= 8) {
      pushTerm(segment);
    }
    for (let i = 0; i < segment.length - 1 && terms.length < maxTerms; i += 1) {
      pushTerm(segment.slice(i, i + 2));
    }
    if (terms.length >= maxTerms) return terms;
  }

  return terms;
}

const MAX_CHUNK_CHARS = 1200;

function splitOversizedText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const lines = text.split('\n');
  const parts: string[] = [];
  let buffer = '';

  for (const line of lines) {
    if (buffer && buffer.length + line.length + 1 > maxChars) {
      parts.push(buffer.trim());
      buffer = line;
    } else {
      buffer = buffer ? `${buffer}\n${line}` : line;
    }
  }
  if (buffer.trim()) parts.push(buffer.trim());
  return parts;
}

/** 提取标题大纲与按标题切分的纯文本检索分块。 */
export function extractHeadingsAndChunks(
  cleanMarkdown: string,
  doc: Pick<NormalizedDocRecord, 'slug' | 'section' | 'title' | 'url' | 'md_url'>,
): { headings: DocHeading[]; chunks: SearchChunk[] } {
  const lines = cleanMarkdown.replace(/\r\n?/g, '\n').split('\n');
  const headings: DocHeading[] = [];
  const rawSections: Array<{ heading: string; path: string[]; lines: string[] }> = [];

  let activeFence: { char: '`' | '~'; length: number } | null = null;
  let headingStack: Array<{ depth: number; text: string }> = [{ depth: 1, text: doc.title }];
  let currentSection = {
    heading: doc.title,
    path: [doc.title],
    lines: [] as string[],
  };

  for (const line of lines) {
    if (activeFence) {
      currentSection.lines.push(line);
      if (isClosingFence(line, activeFence)) {
        activeFence = null;
      }
      continue;
    }

    const fence = parseFenceMarker(line);
    if (fence) {
      activeFence = fence;
      currentSection.lines.push(line);
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const depth = headingMatch[1].length;
      const text = headingMatch[2].trim();

      if (depth >= 2) {
        headings.push({
          depth,
          text,
          anchor: slugifyHeading(text),
        });
      }

      // 跳过与文档主标题重复的顶层 H1，避免生成空首块
      if (depth === 1 && text === doc.title && currentSection.lines.length === 0) {
        continue;
      }

      if (currentSection.lines.some((l) => l.trim().length > 0)) {
        rawSections.push(currentSection);
      }

      headingStack = headingStack.filter((item) => item.depth < depth);
      headingStack.push({ depth, text });
      currentSection = {
        heading: text,
        path: headingStack.map((item) => item.text),
        lines: [],
      };
      continue;
    }

    currentSection.lines.push(line);
  }

  if (currentSection.lines.some((l) => l.trim().length > 0)) {
    rawSections.push(currentSection);
  }

  const chunks: SearchChunk[] = [];
  let chunkIndex = 0;

  for (const section of rawSections) {
    const plainText = cleanMarkdownToPlainText(section.lines.join('\n'));
    if (!plainText) continue;
    for (const part of splitOversizedText(plainText, MAX_CHUNK_CHARS)) {
      const anchor = slugifyHeading(section.heading);
      const chunkUrl =
        section.heading !== doc.title && anchor ? `${doc.url}#${anchor}` : doc.url;
      chunks.push({
        id: `${doc.slug}#${chunkIndex}`,
        slug: doc.slug,
        section: doc.section,
        title: doc.title,
        heading: section.heading,
        heading_path: section.path,
        url: chunkUrl,
        md_url: doc.md_url,
        markdown_url: doc.md_url,
        text: part,
        terms: extractSearchTerms(`${section.path.join(' ')} ${part}`),
      });
      chunkIndex += 1;
    }
  }

  // 保底：若文档仅有标题/简介而无正文，也生成一条可检索分块
  if (chunks.length === 0) {
    chunks.push({
      id: `${doc.slug}#0`,
      slug: doc.slug,
      section: doc.section,
      title: doc.title,
      heading: doc.title,
      heading_path: [doc.title],
      url: doc.url,
      md_url: doc.md_url,
      markdown_url: doc.md_url,
      text: doc.title,
      terms: extractSearchTerms(doc.title),
    });
  }

  return { headings, chunks };
}

export function normalizeRawDoc(raw: RawDocRecord, basePath?: string): NormalizedDocRecord {
  const resolvedBase = basePath ?? getRuntimeBasePath();
  const slug = normalizeDocSlug(raw.id);
  const markdownSlug = normalizeMarkdownSlug(raw.id);
  const section = resolveSectionId(slug);
  const description = (raw.description ?? '').trim();
  const cleanMarkdown = stripMdxToCleanMarkdown(raw.body, {
    title: raw.title,
    description,
  });
  const url = slugToPageUrl(slug, resolvedBase);
  const md_url = withBasePath(`/md/${markdownSlug}.md`, resolvedBase);
  const { headings } = extractHeadingsAndChunks(cleanMarkdown, {
    slug,
    section,
    title: raw.title,
    url,
    md_url,
  });

  const plainForCount = cleanMarkdownToPlainText(cleanMarkdown);
  const word_count = plainForCount ? plainForCount.replace(/\s+/g, ' ').length : 0;

  return {
    slug,
    markdownSlug,
    section,
    title: raw.title,
    description,
    url,
    md_url,
    order: raw.sidebarOrder ?? 999,
    cleanMarkdown,
    headings,
    word_count,
  };
}

function compareNormalizedDocs(a: NormalizedDocRecord, b: NormalizedDocRecord): number {
  if (a.slug === 'index' && b.slug !== 'index') return -1;
  if (b.slug === 'index' && a.slug !== 'index') return 1;
  const orderA = SECTION_ORDER_MAP.get(a.section)?.order ?? 99;
  const orderB = SECTION_ORDER_MAP.get(b.section)?.order ?? 99;
  if (orderA !== orderB) return orderA - orderB;
  if (a.order !== b.order) return a.order - b.order;
  return a.slug.localeCompare(b.slug);
}

export function buildCatalogFromDocs(
  rawDocs: RawDocRecord[],
  siteUrl = DEFAULT_SITE_URL,
  basePath?: string,
): McpCatalog {
  const resolvedBase = basePath ?? getRuntimeBasePath();
  const normalized = rawDocs
    .map((doc) => normalizeRawDoc(doc, resolvedBase))
    .sort(compareNormalizedDocs);

  const sectionDocsMap = new Map<string, string[]>();
  for (const sec of DOC_SECTIONS) {
    sectionDocsMap.set(sec.id, []);
  }
  for (const doc of normalized) {
    if (sectionDocsMap.has(doc.section)) {
      sectionDocsMap.get(doc.section)!.push(doc.slug);
    }
  }

  const sections: McpCatalogSection[] = DOC_SECTIONS.map((sec) => {
    const docSlugs = sectionDocsMap.get(sec.id) ?? [];
    return {
      id: sec.id,
      label: sec.label,
      order: sec.order,
      doc_count: docSlugs.length,
      docs: docSlugs,
    };
  });

  const docs: McpCatalogDoc[] = normalized.map((doc) => ({
    slug: doc.slug,
    section: doc.section,
    title: doc.title,
    description: doc.description,
    url: doc.url,
    md_url: doc.md_url,
    markdown_url: doc.md_url,
    headings: doc.headings,
    word_count: doc.word_count,
    order: doc.order,
  }));

  return {
    schema_version: MCP_SCHEMA_VERSION,
    site: siteUrl.replace(/\/+$/, ''),
    locale: DOCS_LOCALE,
    llms: {
      index: withBasePath('/llms.txt', resolvedBase),
      small: withBasePath('/llms-small.txt', resolvedBase),
      full: withBasePath('/llms-full.txt', resolvedBase),
      sets: {
        'cli-and-mcp': withBasePath('/_llms-txt/cli-and-mcp.txt', resolvedBase),
        deployment: withBasePath('/_llms-txt/deployment.txt', resolvedBase),
        console: withBasePath('/_llms-txt/console.txt', resolvedBase),
      },
    },
    sections,
    docs,
  };
}

export function buildSearchIndexFromDocs(rawDocs: RawDocRecord[], basePath?: string): McpSearchIndex {
  const resolvedBase = basePath ?? getRuntimeBasePath();
  const normalized = rawDocs
    .map((doc) => normalizeRawDoc(doc, resolvedBase))
    .sort(compareNormalizedDocs);
  const chunks: SearchChunk[] = [];

  for (const doc of normalized) {
    const { chunks: docChunks } = extractHeadingsAndChunks(doc.cleanMarkdown, doc);
    chunks.push(...docChunks);
  }

  return {
    schema_version: MCP_SCHEMA_VERSION,
    locale: DOCS_LOCALE,
    total_docs: normalized.length,
    total_chunks: chunks.length,
    chunks,
  };
}

async function loadRawDocsFromCollection(): Promise<RawDocRecord[]> {
  const { getCollection } = await import('astro:content');
  const entries = await getCollection('docs', (entry) => !entry.data.draft);
  return entries.map((entry) => ({
    id: entry.id,
    title: entry.data.title,
    description: entry.data.description,
    body: entry.body ?? '',
    sidebarOrder: entry.data.sidebar?.order,
  }));
}

export async function getMarkdownDocs(basePath?: string): Promise<NormalizedDocRecord[]> {
  const rawDocs = await loadRawDocsFromCollection();
  const resolvedBase = basePath ?? getRuntimeBasePath();
  return rawDocs
    .map((doc) => normalizeRawDoc(doc, resolvedBase))
    .sort(compareNormalizedDocs);
}

export async function buildMcpCatalog(siteUrl?: string, basePath?: string): Promise<McpCatalog> {
  const rawDocs = await loadRawDocsFromCollection();
  return buildCatalogFromDocs(rawDocs, siteUrl ?? DEFAULT_SITE_URL, basePath);
}

export async function buildMcpSearchIndex(basePath?: string): Promise<McpSearchIndex> {
  const rawDocs = await loadRawDocsFromCollection();
  return buildSearchIndexFromDocs(rawDocs, basePath);
}
