import type {
  DocHeading,
  McpCatalog,
  McpCatalogDoc,
  McpCatalogSection,
  McpSearchIndex,
  SearchChunk,
} from '../docs-shared';

export type {
  DocHeading,
  McpCatalog,
  McpCatalogDoc,
  McpCatalogSection,
  McpSearchIndex,
  SearchChunk,
};

export type ModelContextApiSource = 'document.modelContext' | 'navigator.modelContext' | 'none';

export interface WebMcpAnnotations {
  readOnlyHint: boolean;
  consequentialHint: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface JsonSchemaProperty {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description?: string;
  enum?: readonly string[];
  minimum?: number;
  maximum?: number;
  default?: unknown;
}

export interface WebMcpInputSchema {
  type: 'object';
  properties: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface WebMcpTextContent {
  type: 'text';
  text: string;
}

export interface WebMcpCallToolResult {
  content: WebMcpTextContent[];
}

export interface WebMcpExecutionContext {
  signal?: AbortSignal;
}

export interface WebMcpToolDefinition<
  TArgs extends Record<string, unknown> = Record<string, unknown>,
  TResult = unknown,
> {
  name: string;
  description: string;
  inputSchema: WebMcpInputSchema;
  execute: (args: TArgs, context?: WebMcpExecutionContext | unknown) => Promise<TResult>;
  annotations: WebMcpAnnotations;
}

export interface BrowserModelContext {
  registerTool: (
    tool: WebMcpToolDefinition<Record<string, unknown>, unknown>,
    options?: { signal?: AbortSignal; exposedTo?: string[] },
  ) => void | Promise<void>;
  unregisterTool?: (name: string) => void;
}

export interface ListSectionsArgs {
  section?: string;
  include_headings?: boolean;
}

export interface ListSectionsDocSummary {
  slug: string;
  section: string;
  title: string;
  description: string;
  url: string;
  markdown_url: string;
  word_count: number;
  headings?: DocHeading[];
}

export interface ListSectionsResult {
  schema_version: string;
  locale: string;
  section_filter: string | null;
  sections: McpCatalogSection[];
  docs: ListSectionsDocSummary[];
  available_sections?: string[];
}

export interface SearchDocsArgs {
  query: string;
  section?: string;
  limit?: number;
}

export interface SearchDocHit {
  slug: string;
  section: string;
  title: string;
  heading: string;
  heading_path: string[];
  url: string;
  markdown_url: string;
  score: number;
  snippet: string;
}

export interface SearchDocsResult {
  query: string;
  section: string | null;
  limit: number;
  total_matches: number;
  results: SearchDocHit[];
  error?: 'INVALID_ARGUMENT';
  message?: string;
}

export interface GetDocMarkdownArgs {
  slug: string;
  heading?: string;
  max_chars?: number;
}

export interface DocSuggestion {
  slug: string;
  title: string;
  section: string;
  url: string;
}

export interface GetDocMarkdownSuccess {
  slug: string;
  section: string;
  title: string;
  description: string;
  url: string;
  markdown_url: string;
  heading: string | null;
  markdown: string;
  truncated: boolean;
  total_chars: number;
  returned_chars: number;
}

export interface GetDocMarkdownNotFound {
  error: 'NOT_FOUND';
  message: string;
  suggestions: DocSuggestion[];
}

export interface GetDocMarkdownHeadingNotFound {
  error: 'HEADING_NOT_FOUND';
  slug: string;
  heading: string;
  message: string;
  available_headings: string[];
}

export type GetDocMarkdownResult =
  | GetDocMarkdownSuccess
  | GetDocMarkdownNotFound
  | GetDocMarkdownHeadingNotFound;

export interface GetCurrentPageArgs {
  include_markdown?: boolean;
  max_chars?: number;
}

export interface GetCurrentPageSuccess {
  slug: string;
  section: string;
  title: string;
  description: string;
  url: string;
  markdown_url: string;
  headings: DocHeading[];
  markdown?: string;
  truncated?: boolean;
  total_chars?: number;
  returned_chars?: number;
}

export type GetCurrentPageResult = GetCurrentPageSuccess | GetDocMarkdownNotFound;

export interface WebMcpDebugToolMeta {
  name: string;
  description: string;
  inputSchema: WebMcpInputSchema;
  annotations: WebMcpAnnotations;
}

export interface AilsWebMcpHandle {
  readonly apiSource: ModelContextApiSource;
  readonly tools: readonly WebMcpDebugToolMeta[];
  invoke: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface WebMcpRuntimeDependencies {
  fetcher?: FetchLike;
  getCurrentSlug?: () => string | null;
  getCurrentPathname?: () => string | null;
  basePath?: string;
}

declare global {
  interface Document {
    modelContext?: BrowserModelContext;
  }

  interface Navigator {
    modelContext?: BrowserModelContext;
  }

  interface Window {
    readonly __ailsWebMCP?: AilsWebMcpHandle;
  }
}
