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
const WEBMCP_BADGE_HREF = '/tools/ai-docs/';
const RETRY_PROBE_DELAYS_MS = [250, 800, 2000] as const;

interface RegistrationState {
  controller: AbortController;
  api: BrowserModelContext | null;
  apiSource: ModelContextApiSource;
  toolNames: string[];
  handle: AilsWebMcpHandle;
  targetWindow: Window;
  pagehideListener: (event: Event) => void;
  domReadyListener?: () => void;
  loadListener?: () => void;
  pageLoadListener?: () => void;
  targetDocument?: Document;
  retryTimerIds: ReturnType<typeof setTimeout>[];
  tryProbe: () => void;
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
        description: `文档助手已就绪：支持只读检索 ${toolCount} 项文档内容（不会修改任何数据），点击查看使用说明`,
      };
    case 'degraded':
      return {
        stateText: 'DEGRADED',
        description: '文档助手部分功能受限，所有页面内容与 /llms.txt 文档汇总仍可正常使用',
      };
    case 'initializing':
      return {
        stateText: 'INIT',
        description: '正在检测浏览器文档助手能力并加载只读检索功能',
      };
    case 'unsupported':
    default:
      return {
        stateText: 'N/A',
        description: '当前浏览器未开启网页文档助手扩展，不影响网页阅读与站内搜索',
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
  const swallowAsync = (result: void | Promise<void>, allowFallback: boolean) => {
    if (!result || typeof (result as PromiseLike<unknown>).then !== 'function') {
      return;
    }
    void Promise.resolve(result).catch((err) => {
      if (allowFallback && !signal.aborted && (err instanceof TypeError || err instanceof RangeError)) {
        try {
          const fallback = api.registerTool(tool);
          swallowAsync(fallback, false);
        } catch {
          // 忽略旧版单参降级异常
        }
      }
    });
  };

  try {
    swallowAsync(api.registerTool(tool, { signal }), true);
  } catch (err) {
    // 若旧版实现拒绝第二个 options 参数，则降级为单参数 registerTool(tool)
    if (err instanceof TypeError || err instanceof RangeError) {
      swallowAsync(api.registerTool(tool), false);
      return;
    }
    throw err;
  }
}

function registerToolsOnApi(
  api: BrowserModelContext,
  tools: readonly WebMcpToolDefinition<Record<string, unknown>, unknown>[],
  signal: AbortSignal,
): string[] {
  const registeredNames: string[] = [];
  for (const tool of tools) {
    try {
      registerSingleTool(api, tool, signal);
      registeredNames.push(tool.name);
    } catch {
      // 严格保证任何宿主兼容性异常不中断页面渲染
    }
  }
  return registeredNames;
}

function buildDebugHandle(
  apiSource: ModelContextApiSource,
  tools: readonly WebMcpDebugToolMeta[],
  invokeFn: (name: string, args?: Record<string, unknown>) => Promise<unknown>,
): AilsWebMcpHandle {
  return Object.freeze({
    apiSource,
    tools,
    invoke: invokeFn,
  });
}

function defineDebugHandle(win: Window | undefined, handle: AilsWebMcpHandle): void {
  if (!win) return;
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
}

function clearDelayedProbes(state: RegistrationState): void {
  for (const timerId of state.retryTimerIds) {
    globalThis.clearTimeout(timerId);
  }
  state.retryTimerIds = [];

  if (state.loadListener) {
    try {
      state.targetWindow.removeEventListener('load', state.loadListener);
    } catch {
      // 忽略测试环境 mock window 无 removeEventListener 异常
    }
    state.loadListener = undefined;
  }
}

/** 注销当前页面已注册的 WebMCP 工具、延迟探测监听器与定时器，并中止绑定信号。 */
export function cleanupAilsWebMcp(): void {
  if (!activeRegistration) return;

  const state = activeRegistration;
  activeRegistration = null;

  clearDelayedProbes(state);

  const {
    controller,
    api,
    toolNames,
    targetWindow,
    pagehideListener,
    domReadyListener,
    pageLoadListener,
    targetDocument,
  } = state;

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
 * 支持兼容浏览器扩展（如 Muse）在 load 或其后延迟注入 `navigator.modelContext` / `document.modelContext`；
 * 浏览器不支持时静默降级（零报错）。
 */
export function registerAilsWebMcp(options: RegisterWebMcpOptions = {}): AilsWebMcpHandle {
  const win = options.windowObj ?? (typeof globalThis.window !== 'undefined' ? globalThis.window : undefined);
  const doc =
    options.documentObj ?? (typeof globalThis.document !== 'undefined' ? globalThis.document : undefined);
  const nav =
    options.navigatorObj ??
    (typeof globalThis.navigator !== 'undefined' ? globalThis.navigator : undefined);

  // 页面级幂等防重：若当前页面句柄已有效注册且未中止，直接复用（若此前未检测到扩展则顺带补探一次）
  if (
    activeRegistration &&
    !activeRegistration.controller.signal.aborted &&
    win &&
    activeRegistration.targetWindow === win
  ) {
    if (!activeRegistration.api) {
      activeRegistration.tryProbe();
    }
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

  const invokeTool = (name: string, args: Record<string, unknown> = {}) => suite.invoke(name, args);

  const initialResolved = resolveModelContextApi(doc, nav);
  const controller = new AbortController();
  const initialRegisteredNames = initialResolved.api
    ? registerToolsOnApi(initialResolved.api, suite.tools, controller.signal)
    : [];

  const initialHandle = buildDebugHandle(initialResolved.apiSource, toolMetas, invokeTool);

  const resolveBadgeState = (
    apiSource: ModelContextApiSource,
    registeredCount: number,
  ): WebMcpBadgeState =>
    apiSource === 'none'
      ? 'unsupported'
      : registeredCount === suite.tools.length
        ? 'ready'
        : 'degraded';

  const pagehideListener = (event: Event) => {
    if ((event as PageTransitionEvent).persisted) return;
    cleanupAilsWebMcp();
  };

  if (!win) {
    mountWebMcpFooterBadge(
      doc,
      resolveBadgeState(initialResolved.apiSource, initialRegisteredNames.length),
      initialRegisteredNames.length,
      options.basePath,
    );
    return initialHandle;
  }

  defineDebugHandle(win, initialHandle);

  const state: RegistrationState = {
    controller,
    api: initialResolved.api,
    apiSource: initialResolved.apiSource,
    toolNames: initialRegisteredNames,
    handle: initialHandle,
    targetWindow: win,
    pagehideListener,
    targetDocument: doc,
    retryTimerIds: [],
    tryProbe: () => {
      if (activeRegistration !== state || state.controller.signal.aborted || state.api) {
        return;
      }
      const nextResolved = resolveModelContextApi(doc, nav);
      if (!nextResolved.api) return;

      clearDelayedProbes(state);
      const nextRegistered = registerToolsOnApi(
        nextResolved.api,
        suite.tools,
        state.controller.signal,
      );
      state.api = nextResolved.api;
      state.apiSource = nextResolved.apiSource;
      state.toolNames = nextRegistered;
      state.handle = buildDebugHandle(nextResolved.apiSource, toolMetas, invokeTool);
      defineDebugHandle(win, state.handle);
      syncFooterBadge();
    },
  };

  const syncFooterBadge = () => {
    mountWebMcpFooterBadge(
      doc,
      resolveBadgeState(state.apiSource, state.toolNames.length),
      state.toolNames.length,
      options.basePath,
    );
  };

  activeRegistration = state;
  syncFooterBadge();

  // 若 footer 尚未解析，挂载到 DOMContentLoaded；Astro 客户端导航兼容 astro:page-load
  if (doc && typeof doc.addEventListener === 'function') {
    if (doc.readyState === 'loading') {
      state.domReadyListener = () => {
        if (!state.api) state.tryProbe();
        syncFooterBadge();
      };
      doc.addEventListener('DOMContentLoaded', state.domReadyListener, { once: true });
    }
    state.pageLoadListener = () => {
      if (!state.api) state.tryProbe();
      syncFooterBadge();
    };
    doc.addEventListener('astro:page-load', state.pageLoadListener);
  }

  if (typeof win.addEventListener === 'function') {
    win.addEventListener('pagehide', pagehideListener);
  }

  // 若首次未检测到 modelContext，兼容浏览器扩展在 load 或之后异步注入的时序
  if (!state.api) {
    if (typeof win.addEventListener === 'function') {
      state.loadListener = () => {
        state.tryProbe();
      };
      win.addEventListener('load', state.loadListener, { once: true });
    }
    for (const delayMs of RETRY_PROBE_DELAYS_MS) {
      const timerId = globalThis.setTimeout(() => {
        state.tryProbe();
      }, delayMs);
      state.retryTimerIds.push(timerId);
    }
  }

  return state.handle;
}

// 浏览器页面加载时自动执行注册（Vitest/SSR 环境不触发无 window 执行）
if (typeof globalThis.window !== 'undefined' && typeof globalThis.document !== 'undefined') {
  registerAilsWebMcp();
}
