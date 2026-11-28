import { withBasePath } from '../docs-shared';
import { createAilsWebMcpTools } from './tools';
import type {
  AilsWebMcpHandle,
  BrowserModelContext,
  ModelContextApiSource,
  WebMcpDebugToolMeta,
  WebMcpRuntimeDependencies,
  WebMcpToolDefinition,
} from './types';

export type WebMcpBadgeState = 'initializing' | 'ready' | 'unsupported' | 'degraded';

export interface RegisterWebMcpOptions extends WebMcpRuntimeDependencies {
  windowObj?: Window;
  documentObj?: Document;
  navigatorObj?: Navigator;
}

const WEBMCP_BADGE_ID = 'ails-webmcp-badge';
const WEBMCP_BADGE_HREF = '/ai-docs/webmcp-and-llms/';

interface RegistrationState {
  controller: AbortController;
  api: BrowserModelContext | null;
  toolNames: string[];
  handle: AilsWebMcpHandle;
  targetWindow: Window;
  pagehideListener: (event: Event) => void;
  domReadyListener?: () => void;
  pageLoadListener?: () => void;
  targetDocument?: Document;
}

let activeRegistration: RegistrationState | null = null;

function resolveBadgeText(state: WebMcpBadgeState, toolCount: number): {
  stateText: string;
  description: string;
} {
  switch (state) {
    case 'ready':
      return {
        stateText: toolCount > 0 ? `RO · ${toolCount} TOOLS` : 'READ-ONLY',
        description: `WebMCP 已就绪：已注册 ${toolCount} 个只读文档检索工具（readOnlyHint: true），点击查看协议说明`,
      };
    case 'degraded':
      return {
        stateText: 'DEGRADED',
        description: 'WebMCP 工具注册受限，文档正文、搜索与 /llms.txt 仍可正常访问',
      };
    case 'initializing':
      return {
        stateText: 'INIT',
        description: '正在检测浏览器 WebMCP 支持并注册只读文档工具',
      };
    case 'unsupported':
    default:
      return {
        stateText: 'N/A',
        description: '当前浏览器未启用 WebMCP (modelContext) 接口，文档阅读与站内搜索不受影响',
      };
  }
}

/**
 * 幂等在 `footer > .meta`（降级 `footer`）挂载轻量只读 WebMCP 状态微标（DESIGN.md §6）。
 */
export function mountWebMcpFooterBadge(
  doc: Document | undefined,
  state: WebMcpBadgeState,
  toolCount = 0,
  basePath?: string,
): HTMLElement | null {
  if (!doc || typeof doc.querySelector !== 'function') return null;
  const host = doc.querySelector('footer > .meta') ?? doc.querySelector('footer');
  if (!host) return null;

  const { stateText, description } = resolveBadgeText(state, toolCount);
  let badge = doc.getElementById?.(WEBMCP_BADGE_ID) ?? null;

  if (!badge && typeof doc.createElement === 'function') {
    const anchor = doc.createElement('a');
    anchor.id = WEBMCP_BADGE_ID;
    anchor.className = 'ails-webmcp-badge';
    anchor.setAttribute('href', withBasePath(WEBMCP_BADGE_HREF, basePath));
    anchor.setAttribute('role', 'status');
    anchor.setAttribute('aria-live', 'polite');

    const dot = doc.createElement('span');
    dot.className = 'ails-webmcp-badge__dot';
    dot.setAttribute('aria-hidden', 'true');

    const label = doc.createElement('span');
    label.className = 'ails-webmcp-badge__label';
    label.textContent = 'WEBMCP';

    const sep = doc.createElement('span');
    sep.className = 'ails-webmcp-badge__sep';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '·';

    const stateEl = doc.createElement('span');
    stateEl.className = 'ails-webmcp-badge__state';

    anchor.appendChild(dot);
    anchor.appendChild(label);
    anchor.appendChild(sep);
    anchor.appendChild(stateEl);
    host.appendChild(anchor);
    badge = anchor;
  }

  if (!badge) return null;

  badge.setAttribute('data-webmcp-state', state);
  badge.setAttribute('title', description);
  badge.setAttribute('aria-label', description);
  const stateNode = badge.querySelector?.('.ails-webmcp-badge__state');
  if (stateNode) {
    stateNode.textContent = stateText;
  }

  return badge;
}

/** 按 `document.modelContext ?? navigator.modelContext` 探测浏览器 WebMCP 宿主接口。 */
export function resolveModelContextApi(
  documentObj?: Pick<Document, 'modelContext'>,
  navigatorObj?: Pick<Navigator, 'modelContext'>,
): { api: BrowserModelContext | null; apiSource: ModelContextApiSource } {
  if (documentObj?.modelContext && typeof documentObj.modelContext.registerTool === 'function') {
    return {
      api: documentObj.modelContext,
      apiSource: 'document.modelContext',
    };
  }
  if (navigatorObj?.modelContext && typeof navigatorObj.modelContext.registerTool === 'function') {
    return {
      api: navigatorObj.modelContext,
      apiSource: 'navigator.modelContext',
    };
  }
  return {
    api: null,
    apiSource: 'none',
  };
}

function registerSingleTool(
  api: BrowserModelContext,
  tool: WebMcpToolDefinition<Record<string, unknown>, unknown>,
  signal: AbortSignal,
): void {
  try {
    api.registerTool(tool, { signal });
  } catch (err) {
    // 若旧版实现拒绝第二个 options 参数，则降级为单参数 registerTool(tool)
    if (err instanceof TypeError || err instanceof RangeError) {
      api.registerTool(tool);
      return;
    }
    throw err;
  }
}

/** 注销当前页面已注册的 WebMCP 工具并中止绑定信号。 */
export function cleanupAilsWebMcp(): void {
  if (!activeRegistration) return;

  const {
    controller,
    api,
    toolNames,
    targetWindow,
    pagehideListener,
    domReadyListener,
    pageLoadListener,
    targetDocument,
  } = activeRegistration;
  activeRegistration = null;

  try {
    targetWindow.removeEventListener('pagehide', pagehideListener);
    if (domReadyListener && targetDocument?.removeEventListener) {
      targetDocument.removeEventListener('DOMContentLoaded', domReadyListener);
    }
    if (pageLoadListener && targetDocument?.removeEventListener) {
      targetDocument.removeEventListener('astro:page-load', pageLoadListener);
    }
  } catch {
    // 忽略测试环境 mock window 无 removeEventListener 异常
  }

  if (!controller.signal.aborted) {
    controller.abort();
  }

  if (api && typeof api.unregisterTool === 'function') {
    for (const name of toolNames) {
      try {
        api.unregisterTool(name);
      } catch {
        // 忽略宿主在信号中止后自动回收导致的重复注销错误
      }
    }
  }
}

/**
 * 幂等注册 4 个只读 WebMCP 文档工具，并挂载只读调试句柄 `window.__ailsWebMCP` 与页脚微标。
 * 浏览器不支持 modelContext 时静默降级（零报错）。
 */
export function registerAilsWebMcp(options: RegisterWebMcpOptions = {}): AilsWebMcpHandle {
  const win = options.windowObj ?? (typeof globalThis.window !== 'undefined' ? globalThis.window : undefined);
  const doc =
    options.documentObj ?? (typeof globalThis.document !== 'undefined' ? globalThis.document : undefined);
  const nav =
    options.navigatorObj ??
    (typeof globalThis.navigator !== 'undefined' ? globalThis.navigator : undefined);

  // 页面级幂等防重：若当前页面句柄已有效注册且未中止，直接复用
  if (
    activeRegistration &&
    !activeRegistration.controller.signal.aborted &&
    win &&
    activeRegistration.targetWindow === win
  ) {
    return activeRegistration.handle;
  }

  // 若存在上一轮残余状态，先干净回收
  if (activeRegistration) {
    cleanupAilsWebMcp();
  }

  const getCurrentSlug =
    options.getCurrentSlug ??
    (() =>
      doc?.querySelector?.('meta[name="ails-doc-slug"]')?.getAttribute('content') ?? null);

  const getCurrentPathname =
    options.getCurrentPathname ??
    (() => win?.location?.pathname ?? globalThis.location?.pathname ?? null);

  const suite = createAilsWebMcpTools({
    fetcher: options.fetcher,
    basePath: options.basePath,
    getCurrentSlug,
    getCurrentPathname,
  });

  const { api, apiSource } = resolveModelContextApi(doc, nav);
  const controller = new AbortController();
  const registeredNames: string[] = [];

  if (api) {
    for (const tool of suite.tools) {
      try {
        registerSingleTool(api, tool, controller.signal);
        registeredNames.push(tool.name);
      } catch {
        // 严格保证任何宿主兼容性异常不中断页面渲染
      }
    }
  }

  const badgeState: WebMcpBadgeState =
    apiSource === 'none'
      ? 'unsupported'
      : registeredNames.length === suite.tools.length
        ? 'ready'
        : 'degraded';

  const syncFooterBadge = () => {
    mountWebMcpFooterBadge(doc, badgeState, registeredNames.length, options.basePath);
  };

  // 若 footer 尚未解析，挂载到 DOMContentLoaded；Astro 客户端导航兼容 astro:page-load
  syncFooterBadge();
  let domReadyListener: (() => void) | undefined;
  let pageLoadListener: (() => void) | undefined;
  if (doc && typeof doc.addEventListener === 'function') {
    if (doc.readyState === 'loading') {
      domReadyListener = () => syncFooterBadge();
      doc.addEventListener('DOMContentLoaded', domReadyListener, { once: true });
    }
    pageLoadListener = () => syncFooterBadge();
    doc.addEventListener('astro:page-load', pageLoadListener);
  }

  const toolMetas: readonly WebMcpDebugToolMeta[] = Object.freeze(
    suite.tools.map((tool) =>
      Object.freeze({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: tool.annotations,
      }),
    ),
  );

  const handle: AilsWebMcpHandle = Object.freeze({
    apiSource,
    tools: toolMetas,
    invoke: (name: string, args: Record<string, unknown> = {}) => suite.invoke(name, args),
  });

  const pagehideListener = (event: Event) => {
    if ((event as PageTransitionEvent).persisted) return;
    cleanupAilsWebMcp();
  };

  if (win) {
    try {
      Object.defineProperty(win, '__ailsWebMCP', {
        value: handle,
        writable: false,
        configurable: true,
        enumerable: true,
      });
    } catch {
      // 忽略不可配置全局对象上的赋值受限
    }

    if (typeof win.addEventListener === 'function') {
      win.addEventListener('pagehide', pagehideListener);
    }

    activeRegistration = {
      controller,
      api,
      toolNames: registeredNames,
      handle,
      targetWindow: win,
      pagehideListener,
      domReadyListener,
      pageLoadListener,
      targetDocument: doc,
    };
  }

  return handle;
}

// 浏览器页面加载时自动执行注册（Vitest/SSR 环境不触发无 window 执行）
if (typeof globalThis.window !== 'undefined' && typeof globalThis.document !== 'undefined') {
  registerAilsWebMcp();
}
