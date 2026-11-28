# AILS Scheduler 文档站 — 视觉与交互设计规范（`DESIGN.md`）

> **Single Source of Truth**：本规范定义 `ails-scheduler-docs`（`Astro + @astrojs/starlight + starlight-theme-black + WebMCP`）文档站的视觉定调、CSS 级联层令牌映射、中英混排字体栈、Splash 首页信息密度、WebMCP 轻量只读标识及组件扩展红线。供 `frontend_engineer` 在 T4 直接落地。
>
> **品牌溯源**：严格对齐主产品控制台 `ails-scheduler/DESIGN.md`（参考路径 `/home/nilpo/ails-scheduler/DESIGN.md`）的 **Swiss Industrial Silicon Blueprint（瑞士工业级算力蓝图系统）** 语言与 **Silicon Vermilion**（`#f97316` / `#ea580c` / `#c2410c`）品牌强调色。

---

## 1. 视觉定位与 Anti-Slop 审美红线

主控制台面对的是高频运维操作（Operate），文档站面对的是长文阅读、架构检索与命令复制（Read + Operate）。因此文档站采用 **Swiss Industrial Silicon Blueprint — Editorial Docs Edition**：

1. **双模式单色蓝图基底 + ≤ 5% 硅朱红强调**：
   - **暗色模式（Obsidian Wafer）**：深碳晶圆画布 `#090a0d` + 石墨面板 `#101217` + 暴露 `1px` 精密结构细线 `#262b36`。
   - **亮色模式（Drafting Paper）**：暖本色工程绘图纸 `#f4f4f0` + 纯白结构面板 `#ffffff` + 石灰蓝图细线 `#d0cec4`。
   - **唯一强调色（Silicon Vermilion）**：仅用于主 CTA 按钮、侧栏/目录当前项指示、顶角注册刻线（`24×2px`）、正文链接悬停与键盘焦点环（`:focus-visible`）。
2. **瑞士工业锐角几何**：
   - 继承主控制台 `xs/sm/md: 2px`、`lg: 4px` 工业锐角，收紧 `starlight-theme-black` 默认偏软的 `10px–18px` 消费级大圆角。
3. **Anti-Slop 硬性红线（严禁出现）**：
   - 严禁蓝紫高饱和渐变、Hero 背景光晕球、毛玻璃霓虹描边、AI 星星/机器人装饰图标；
   - 严禁卡片套卡片（优先用 `1px` 细线与留白节奏划分层级）；
   - 严禁为每张导航卡片强行附加彩色圆角图标块（覆写中和 `starlight-theme-black` 默认四色卡片图标底色）；
   - 严禁保留主题自带的荧光绿（`#adfa1d`）或默认蓝色（`#3b82f6`）徽标点；
   - 严禁外链第三方字体 CDN（如 Google Fonts），保障主权算力内网/离线环境零阻塞首屏渲染。

---

## 2. 架构约束红线：禁止覆写受保护组件与唯一扩展面

### 2.1 严禁覆写的 Starlight 组件清单

为避免破坏 `starlight-theme-black` 布局骨架、搜索抽屉、暗亮切换与后续版本升级兼容，**严禁在 `astro.config.mjs` 的 `starlight({ components: { ... } })` 中覆写以下组件**：

- **`starlight-theme-black` 经典接管的 16 个核心组件（全量禁改）**：
  1. `ThemeSelect`
  2. `PageFrame`
  3. `Header`
  4. `SiteTitle`
  5. `Sidebar`
  6. `TwoColumnContent`
  7. `ContentPanel`
  8. `PageTitle`
  9. `MarkdownContent`
  10. `Hero`
  11. `Footer`
  12. `SocialIcons`
  13. `Pagination`
  14. `Search`
  15. `TableOfContents`
  16. `PageSidebar`
- **当前仓库实装版本补充保护项（`starlight-theme-black@^0.7.2` + `@astrojs/starlight@^0.43.2`）**：
  17. `MobileMenuToggle`（`0.7.2` 以 CSS-first 架构将覆写收口为 8 个组件：`Head`、`Hero`、`MobileMenuToggle`、`PageTitle`、`Pagination`、`Sidebar`、`SiteTitle`、`ThemeSelect`，其余布局组件经由 `@layer black` 接管样式；上述 16 + 1 个非 `Head` 组件**一律禁止覆写**）。

> **配置优先原则**：顶栏导航链接（`navLinks`）、侧栏分组折叠（`sidebar.useDropdowns`）与文档页顶栏 Markdown Actions（`docs.showMarkdownActions`，如内网部署需关闭外部 ChatGPT/Claude/v0/Scira 快捷跳转时）必须全部通过 `astro.config.mjs` 的 `starlightThemeBlack({ ... })` 配置项声明，不得覆写 `Header`、`Sidebar` 或 `PageTitle`。

### 2.2 唯一允许的两个扩展面

| 扩展文件 | 注册方式 | 允许职责 | 关键约束 |
| :--- | :--- | :--- | :--- |
| `src/styles/custom.css` | `starlight({ customCss: ['./src/styles/custom.css'] })` | `@layer ails-overrides` 全部视觉令牌、排版校准、工业锐角、Splash 网格微调、WebMCP 微标样式 | 首行必须声明 `@layer starlight, black, ails-overrides;`；严禁滥用 `!important` |
| `src/components/Head.astro` | `starlight({ components: { Head: './src/components/Head.astro' } })` | 站点元信息、轻量渐进增强脚本（WebMCP 工具注册与只读微标挂载） | **实装红线（针对 `0.7.2`）**：因 `starlight-theme-black@0.7.2` 自身在 `overrides/Head.astro` 中注入了 `<Font cssVariable="--font-geist" preload />` 与 `<Font cssVariable="--font-geist-mono" preload />`，自定义 `Head.astro` **MUST** 包装透传 `starlight-theme-black/overrides/Head.astro`，**严禁**改为引入 `@astrojs/starlight/components/Head.astro`（否则 Geist 本地字体预加载失效） |

`src/components/Head.astro` 最小合法透传结构参考：

```astro
---
import ThemeHead from 'starlight-theme-black/overrides/Head.astro';
---

<ThemeHead {...Astro.props}><slot /></ThemeHead>
<!-- 仅在此追加元信息与 WebMCP 轻量只读状态脚本 -->
```

---

## 3. `@layer ails-overrides` CSS 变量映射（明暗双模式 + WCAG AA）

### 3.1 级联层加载机制与避坑红线

1. **级联顺序锁定**：`starlight-theme-black` 插件会将 `starlight-theme-black/styles/{layers,theme,base}` 追加在用户 `customCss` 之后。在 `src/styles/custom.css` 第 1 行声明：
   ```css
   @layer starlight, black, ails-overrides;
   ```
   即可在浏览器解析 CSSOM 时永久锁定层优先级（`starlight < black < ails-overrides`），所有写在 `@layer ails-overrides { ... }` 内的令牌与规则天然覆盖主题默认样式。
2. **`--accent` 语义避坑（极其关键）**：`starlight-theme-black` 沿用 shadcn/ui 命名，`--accent` 表示**中性悬停/选中背景面**（用于侧栏当前项、搜索按钮 hover、次级/幽灵按钮 hover），**绝对不是**品牌橘红！品牌 Silicon Vermilion 只能映射到 `--primary`、`--ails-accent*`、`--sl-color-text-accent` 与 `--ring`。
3. **补齐上游 `0.7.2` 缺失变量**：实测 `starlight-theme-black@0.7.2` 的 `styles/base.css` 引用了 `--gray-8`（给 `--input` 与 `--mark-background`）且 `SidebarSublist.astro` 引用了 `--sidebar-accent-foreground`，但 `theme.css` 未定义这两项；必须在 `@layer ails-overrides` 中显式补全。

### 3.2 明暗双模式核心令牌与 WCAG AA 对比度审计表

以下全部色值源自 `/home/nilpo/ails-scheduler/DESIGN.md` 注册色盘（亮色 CTA/文本强调分离采用控制台已注册的 `accentHover: #c2410c` 及深朱红 hover `#9a3412` 以严格通过 WCAG AA 4.5:1），并经相对亮度公式精确验证：

#### 暗色模式：Obsidian Wafer（`[data-theme='dark']` 及默认 `:root`）

| Token / 角色 | 色值 | 对应控制台语义 | 对比度审计（背景基准） |
| :--- | :--- | :--- | :--- |
| `--background` / `--sl-color-bg` | `#090a0d` | `bgCanvas` | 主画布基底 |
| `--card` / `--code-background` | `#101217` | `bgSurface` | 卡片、代码块、只读微标面板 |
| `--popover-background` / `--muted` | `#161920` | `bgElevated` | 浮层、行内代码、次级块底色 |
| `--secondary` / `--accent`（悬停面） | `#1c2029` | `bgSubtle` / `bgHover` | 按钮次级底、侧栏选中/悬停底 |
| `--border` / `--sl-color-hairline` | `#262b36` | `borderDefault` | 1px 暴露结构细线 |
| `--ails-border-subtle` / `--gray-7` | `#1e222b` | `borderSubtle` | 内部分割线、浅框线 |
| `--input` / `--ails-border-strong` | `#363d4d` | `borderStrong` | 输入框边框、强调框线 |
| `--foreground` / `--sl-color-text` | `#f3f4f6` | `textPrimary` | `17.99:1`（AAA on `#090a0d`）/ `17.02:1`（AAA on `#101217`） |
| `--markdown-foreground` | `#d8dce3` | 长文柔化亮灰 | `14.1:1`（AAA on `#090a0d`，降低暗底纯白眩光） |
| `--muted-foreground` | `#9ca3af` | `textSecondary` | `7.80:1`（AAA on `#090a0d`）/ `6.42:1`（AA on `#1c2029`）⚠️ 禁止改用 `#6b7280`（仅 `4.09:1` 不达标） |
| `--primary` / `--ails-accent-brand` | `#f97316` | `accent` | 文本/链接 `7.06:1`（AAA on `#090a0d`）/ `6.68:1`（AA on `#101217`） |
| `--primary-foreground` | `#090a0d` | 深碳反白墨色 | `7.06:1`（AAA on `#f97316`）⚠️ 禁止用 `#ffffff`（仅 `2.80:1` FAIL） |
| `--ails-primary-hover` | `#fb923c` | `accentHover` | `#090a0d` on `#fb923c` = `8.75:1`（AAA） |
| `--sl-color-accent-low` | `#2a160c` | 暗硅朱红浅底 | 搭 `#fb923c` = `7.61:1`（AAA）；搭 `#f3f4f6` = `15.66:1`（AAA） |
| `--ring` | `#f97316` | 键盘焦点环 | `7.06:1`（通过 WCAG 1.4.11 ≥ 3:1） |
| `--ails-status-ready` | `#10b981` | `success` | `7.80:1`（AAA on `#090a0d`）/ `7.39:1`（AAA on `#101217`） |
| `--ails-status-warn` | `#f59e0b` | `warning` | `8.72:1`（AAA on `#101217`） |

#### 亮色模式：Drafting Paper（`[data-theme='light']`）

| Token / 角色 | 色值 | 对应控制台语义 | 对比度审计（背景基准） |
| :--- | :--- | :--- | :--- |
| `--background` / `--sl-color-bg` | `#f4f4f0` | `bgCanvas` | 暖本色工程图纸基底 |
| `--card` / `--code-background` | `#ffffff` | `bgSurface` | 卡片、代码块（确保语法高亮清晰）、浮层白板 |
| `--muted` / `--secondary` | `#ebeae4` | `bgSubtle` | 行内代码、次级按钮、浅灰标签底 |
| `--accent`（悬停面） | `#e2e0d8` | `bgHover` | 侧栏当前项/悬停底、幽灵按钮 hover |
| `--border` / `--sl-color-hairline` | `#d0cec4` | `borderDefault` | 1px 图纸结构边框 |
| `--ails-border-subtle` | `#e2e0d8` | `borderSubtle` | 内部分割细线 |
| `--input` / `--ails-border-strong` | `#a8a598` | `borderStrong` | 输入框/聚焦态强调边 |
| `--foreground` / `--sl-color-text` | `#111318` | `textPrimary` | `16.85:1`（AAA on `#f4f4f0`）/ `18.58:1`（AAA on `#ffffff`） |
| `--markdown-foreground` | `#1f2430` | 长文炭墨正色 | `13.8:1`（AAA on `#f4f4f0`） |
| `--muted-foreground` | `#4b5563` | `textSecondary` | `6.85:1`（AA on `#f4f4f0`）/ `6.27:1`（AA on `#ebeae4`）⚠️ 禁止用 `#6b7280`（仅 `4.38:1` 略低于 AA） |
| `--ails-accent-brand`（图形/刻线色） | `#ea580c` | `accent` (Light) | `3.23:1`（on `#f4f4f0`）/ `3.56:1`（on `#ffffff`）✅ 仅用于 ≥ 3:1 UI 刻线、指示条与非正文图形 |
| `--primary` / `--sl-color-text-accent` | `#c2410c` | `accentHover` (Light) | 文本 `4.70:1`（AA on `#f4f4f0`）/ `5.18:1`（AA on `#ffffff`）；白字 CTA `5.18:1`（AA） |
| `--primary-foreground` | `#ffffff` | `textOnAccent` | `5.18:1`（AA on `#c2410c`）⚠️ 禁止白字配 `#ea580c`（仅 `3.56:1` FAIL） |
| `--ails-primary-hover` | `#9a3412` | 深朱红悬停 | `#ffffff` on `#9a3412` = `7.31:1`（AAA） |
| `--sl-color-accent-low` | `#fff1e6` | 暖朱红图纸浅底 | 搭 `#9a3412` = `6.60:1`（AA）；搭 `#111318` = `16.79:1`（AAA） |
| `--ring` | `#ea580c` | 键盘焦点环 | `3.23:1`（on `#f4f4f0`）/ `3.56:1`（on `#ffffff`，通过 WCAG 1.4.11 ≥ 3:1） |
| `--ails-status-ready` | `#059669` | `success` (Light) | 圆点图形 `3.77:1`（on `#ffffff`，通过 UI ≥ 3:1）；文字如用绿须升至 `#047857`（`4.97:1` AA） |
| `--ails-status-warn` | `#b45309` | `warning` 加深 | `5.02:1`（AA on `#ffffff`） |

### 3.3 直接可落地的 `src/styles/custom.css` 参考蓝图

> 下列样式片段为完整的设计令牌契约，T4 可直接落盘至 `src/styles/custom.css` 并做微调验收。

```css
@layer starlight, black, ails-overrides;

@layer ails-overrides {
  /* =========================================================
   * 1. 全局字体栈与瑞士工业几何（2px / 4px 锐角）
   * ========================================================= */
  :root,
  :root[data-theme='dark'],
  :root[data-theme='light'] {
    --sl-font:
      var(--font-geist),
      'IBM Plex Sans SC',
      'PingFang SC',
      'Hiragino Sans GB',
      'Noto Sans CJK SC',
      'Source Han Sans SC',
      'Microsoft YaHei UI',
      'Microsoft YaHei',
      system-ui,
      sans-serif;

    --sl-font-mono:
      var(--font-geist-mono),
      'JetBrains Mono',
      'SFMono-Regular',
      ui-monospace,
      'Cascadia Mono',
      'Sarasa Mono SC',
      'Noto Sans Mono CJK SC',
      'PingFang SC',
      'Microsoft YaHei UI',
      Menlo,
      Consolas,
      monospace;

    --radius: 0.25rem; /* 4px: 令 calc(var(--radius) - 2px) 精确落回 2px 工业锐角 */
    --ails-radius-sm: 2px;
    --ails-radius-md: 4px;
    --sl-content-width: 42rem; /* ~38–42 汉字/行，黄金技术阅读行宽 */
    --sl-line-height: 1.75;
    --sl-line-height-headings: 1.25;
  }

  /* =========================================================
   * 2. Dark Mode: Obsidian Wafer（默认）
   * ========================================================= */
  :root,
  :root[data-theme='dark'] {
    --background: #090a0d;
    --foreground: #f3f4f6;
    --markdown-foreground: #d8dce3;

    --gray-1: #f3f4f6;
    --gray-2: #d8dce3;
    --gray-3: #9ca3af;
    --gray-4: #868e9c;
    --gray-5: #363d4d;
    --gray-6: #262b36;
    --gray-7: #101217;
    --gray-8: #1c2029; /* 补齐 starlight-theme-black@0.7.2 上游未定义令牌 */

    --card: #101217;
    --card-foreground: #f3f4f6;
    --popover-background: #161920;
    --popover-foreground: #f3f4f6;
    --code-background: #101217;
    --mark-background: #2a160c;

    --muted: #161920;
    --muted-foreground: #9ca3af;
    --secondary: #1c2029;
    --secondary-foreground: #f3f4f6;
    --accent: #1c2029; /* 中性悬停/选中底色，严禁改为橘红 */
    --accent-foreground: #f3f4f6;
    --sidebar-accent-foreground: #f3f4f6; /* 补齐 0.7.2 SidebarSublist 引用 */

    --border: #262b36;
    --input: #363d4d;
    --ring: #f97316;

    /* 品牌强调色 Silicon Vermilion */
    --primary: #f97316;
    --primary-foreground: #090a0d;
    --ails-accent-brand: #f97316;
    --ails-primary-hover: #fb923c;
    --ails-border-subtle: #1e222b;
    --ails-border-strong: #363d4d;
    --ails-dot: #1e222b;

    /* Starlight 语义映射 */
    --sl-color-bg: var(--background);
    --sl-color-bg-nav: var(--background);
    --sl-color-bg-sidebar: var(--background);
    --sl-color-bg-inline-code: var(--muted);
    --sl-color-text: var(--foreground);
    --sl-color-text-accent: #f97316;
    --sl-color-accent-low: #2a160c;
    --sl-color-accent: #f97316;
    --sl-color-accent-high: #fb923c;
    --sl-color-hairline: var(--border);
    --sl-color-hairline-light: var(--ails-border-subtle);
    --sl-color-banner-bg: #161920;
    --sl-color-banner-text: #f3f4f6;

    /* 语义状态与反选 */
    --ails-status-ready: #10b981;
    --ails-status-warn: #f59e0b;
    --ails-status-muted: #9ca3af;
    --selection: #2a160c;
    --selection-foreground: #f3f4f6;
  }

  /* =========================================================
   * 3. Light Mode: Drafting Paper
   * ========================================================= */
  :root[data-theme='light'] {
    --background: #f4f4f0;
    --foreground: #111318;
    --markdown-foreground: #1f2430;

    --gray-1: #111318;
    --gray-2: #1f2430;
    --gray-3: #4b5563;
    --gray-4: #4b5563;
    --gray-5: #a8a598;
    --gray-6: #d0cec4;
    --gray-7: #ebeae4;
    --gray-8: #e2e0d8;

    --card: #ffffff;
    --card-foreground: #111318;
    --popover-background: #ffffff;
    --popover-foreground: #111318;
    --code-background: #ffffff;
    --mark-background: #fff1e6;

    --muted: #ebeae4;
    --muted-foreground: #4b5563;
    --secondary: #ebeae4;
    --secondary-foreground: #111318;
    --accent: #e2e0d8; /* 中性悬停/选中底色 */
    --accent-foreground: #111318;
    --sidebar-accent-foreground: #111318;

    --border: #d0cec4;
    --input: #a8a598;
    --ring: #ea580c;

    /* 品牌强调色：图形/刻线用 #ea580c，正文链接与主 CTA 用 #c2410c 保 AA 4.5:1 */
    --primary: #c2410c;
    --primary-foreground: #ffffff;
    --ails-accent-brand: #ea580c;
    --ails-primary-hover: #9a3412;
    --ails-border-subtle: #e2e0d8;
    --ails-border-strong: #a8a598;
    --ails-dot: #d0cec4;

    /* Starlight 语义映射 */
    --sl-color-bg: var(--background);
    --sl-color-bg-nav: var(--background);
    --sl-color-bg-sidebar: var(--background);
    --sl-color-bg-inline-code: var(--muted);
    --sl-color-text: var(--foreground);
    --sl-color-text-accent: #c2410c;
    --sl-color-accent-low: #fff1e6;
    --sl-color-accent: #ea580c;
    --sl-color-accent-high: #9a3412;
    --sl-color-hairline: var(--border);
    --sl-color-hairline-light: var(--ails-border-subtle);
    --sl-color-banner-bg: #ebeae4;
    --sl-color-banner-text: #111318;

    /* 语义状态与反选 */
    --ails-status-ready: #059669;
    --ails-status-warn: #b45309;
    --ails-status-muted: #4b5563;
    --selection: #fff1e6;
    --selection-foreground: #111318;
  }

  /* =========================================================
   * 4. CJK 排版精调与结构细线（中和 0.7.2 通配符与圆角）
   * ========================================================= */
  body {
    font-feature-settings: 'cv02', 'cv03', 'cv04', 'cv11';
  }

  :focus-visible {
    outline: 2px solid var(--ring);
    outline-offset: 2px;
  }

  header.header {
    border-bottom: 1px solid var(--border);
  }

  .sl-markdown-content {
    color: var(--markdown-foreground);
    line-height: 1.75;
    text-wrap: pretty;
  }

  /* 避免 0.7.2 .sl-markdown-content * { font-size: 15px } 破坏代码与微标字号 */
  .sl-markdown-content :is(p, li, td, th, blockquote) {
    font-size: 0.96875rem; /* 15.5px 兼顾高密度中文与西文可读性 */
    line-height: 1.75;
  }

  .sl-markdown-content :is(h1, h2, h3, h4, h5, h6),
  .page-title-header h1,
  .hero h1 {
    letter-spacing: -0.015em; /* 替代英文 -0.05em，避免汉字粘连 */
    text-wrap: balance;
  }

  .sl-markdown-content h2 {
    border-bottom: 1px solid var(--ails-border-subtle);
    padding-bottom: 0.5rem;
  }

  .sl-markdown-content a:not([class]) {
    color: var(--foreground);
    text-decoration-color: var(--ails-accent-brand);
    text-underline-offset: 0.22em;
    transition: color 150ms ease, text-decoration-color 150ms ease;
  }

  .sl-markdown-content a:not([class]):hover {
    color: var(--sl-color-text-accent);
    text-decoration-color: currentColor;
  }

  .sl-markdown-content :not(pre) > code {
    font-family: var(--sl-font-mono);
    font-size: 0.85em;
    font-weight: 500;
    padding: 0.125rem 0.375rem;
    border: 1px solid var(--border);
    border-radius: var(--ails-radius-sm);
    background: var(--muted);
    color: var(--foreground);
  }

  .sl-markdown-content table {
    font-variant-numeric: tabular-nums;
  }

  /* Expressive Code 锐角与细线描边对齐 */
  .expressive-code .frame {
    border: 1px solid var(--border);
    border-radius: var(--ails-radius-md);
  }

  /* 主/次按钮（严格锁定双模式 hover 对比度） */
  .sl-link-button {
    border-radius: var(--ails-radius-sm);
  }

  .sl-link-button.primary:hover {
    background-color: var(--ails-primary-hover);
    color: var(--primary-foreground);
  }

  /* 侧栏当前项左刻线 + 中和 0.7.2 默认蓝点 */
  .sidebar-content a[aria-current='page'] {
    border-radius: var(--ails-radius-sm);
    box-shadow: inset 2px 0 0 var(--ails-accent-brand);
  }

  .sidebar-content .entry-badge {
    background: var(--ails-accent-brand);
  }

  /* 目录（TOC）当前项高亮 */
  starlight-toc a[aria-current='true'] {
    color: var(--sl-color-text-accent);
    font-weight: 500;
  }

  /* 中和 Starlight Aside 过大圆角与左色条 */
  .sl-markdown-content .starlight-aside {
    border-radius: var(--ails-radius-md);
    border-inline-start-width: 2px;
  }

  /* 中和默认彩虹卡片，统一为瑞士工业蓝图卡 + 悬停硅朱红顶角刻线 */
  .sl-markdown-content :is(.card, .sl-link-card) {
    position: relative;
    border: 1px solid var(--border);
    border-radius: var(--ails-radius-sm);
    background-color: var(--card);
    transition: border-color 150ms ease, background-color 150ms ease;
  }

  .sl-markdown-content :is(.card, .sl-link-card)::before {
    content: '';
    position: absolute;
    top: -1px;
    left: -1px;
    width: 24px;
    height: 2px;
    background-color: var(--ails-border-strong);
    transition: background-color 150ms ease;
    pointer-events: none;
  }

  .sl-markdown-content :is(.card, .sl-link-card):hover {
    border-color: var(--ails-border-strong);
    background-color: var(--card);
  }

  .sl-markdown-content :is(.card, .sl-link-card):hover::before {
    background-color: var(--ails-accent-brand);
  }

  .sl-markdown-content .card:nth-child(n) {
    --card-icon-background: var(--secondary);
  }

  /* =========================================================
   * 5. Splash 首页蓝图底面与 01–06 瑞士等宽编号
   * ========================================================= */
  :root[data-theme] .main-pane:has(.hero) .hero {
    position: relative;
    padding: 2.25rem 1.5rem 2rem;
    border: 1px solid var(--border);
    border-radius: var(--ails-radius-sm);
    background-color: var(--card);
    background-image: radial-gradient(var(--ails-dot) 1px, transparent 1px);
    background-size: 24px 24px;
  }

  :root[data-theme] .main-pane:has(.hero) .hero::before {
    content: '';
    position: absolute;
    top: -1px;
    left: -1px;
    width: 32px;
    height: 2px;
    background-color: var(--ails-accent-brand);
  }

  .hero .announcement {
    border: 1px solid var(--border);
    border-radius: var(--ails-radius-sm);
    font-family: var(--sl-font-mono);
    font-size: 0.75rem;
  }

  .hero .tagline {
    color: var(--muted-foreground);
    font-weight: 400;
    line-height: 1.7;
  }

  .main-pane:has(.hero) .card-grid {
    counter-reset: ails-card;
    gap: 1rem;
  }

  @media (min-width: 64rem) {
    .main-pane:has(.hero) .card-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  .main-pane:has(.hero) .sl-link-card {
    counter-increment: ails-card;
    padding: 1.25rem;
  }

  .main-pane:has(.hero) .sl-link-card .stack::before {
    content: counter(ails-card, decimal-leading-zero);
    display: inline-block;
    margin-bottom: 0.25rem;
    font-family: var(--sl-font-mono);
    font-size: 0.6875rem;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.08em;
    color: var(--muted-foreground);
  }

  .main-pane:has(.hero) .sl-link-card:hover .stack::before {
    color: var(--sl-color-text-accent);
  }

  /* =========================================================
   * 6. Footer 元信息带与 WebMCP 轻量只读状态微标
   * ========================================================= */
  footer > .meta {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1.5rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--border);
  }

  footer > .meta > :first-child {
    margin-left: 0;
  }

  .ails-webmcp-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    height: 1.5rem;
    padding: 0 0.5rem;
    border: 1px solid var(--border);
    border-radius: var(--ails-radius-sm);
    background-color: var(--card);
    color: var(--foreground);
    font-family: var(--sl-font-mono);
    font-size: 0.6875rem;
    font-variant-numeric: tabular-nums;
    line-height: 1;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    text-decoration: none;
    white-space: nowrap;
    transition: border-color 150ms ease;
  }

  .ails-webmcp-badge:hover {
    border-color: var(--ails-border-strong);
  }

  .ails-webmcp-badge__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
    background-color: var(--ails-status-muted);
  }

  .ails-webmcp-badge__state {
    color: var(--muted-foreground);
  }

  .ails-webmcp-badge[data-webmcp-state='ready'] .ails-webmcp-badge__dot {
    background-color: var(--ails-status-ready);
  }

  .ails-webmcp-badge[data-webmcp-state='unsupported'] .ails-webmcp-badge__dot {
    background-color: transparent;
    border: 1px solid var(--ails-status-muted);
  }

  .ails-webmcp-badge[data-webmcp-state='degraded'] .ails-webmcp-badge__dot {
    background-color: var(--ails-status-warn);
  }

  @media print {
    .ails-webmcp-badge {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      transition-duration: 0.01ms !important;
      animation-duration: 0.01ms !important;
    }
  }
}
```

---

## 4. 中文正文 + 等宽代码字体栈与排版规范

### 4.1 字体栈选型（离线内网优先，零外部 CDN）

- **中文正文与界面栈（`--sl-font`）**：
  - 优先复用 `starlight-theme-black@0.7.2` 通过 Astro Font API 本地打包预加载的 `var(--font-geist)` 渲染西文、缩写与数字（摒弃平庸的 Inter 预设），中文字符按平台高质量现代黑体顺序回退：
    `'IBM Plex Sans SC', 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans CJK SC', 'Source Han Sans SC', 'Microsoft YaHei UI', 'Microsoft YaHei', system-ui, sans-serif`。
  - **严禁**在 `Head.astro` 引入外部 Google Fonts 链接；如未来需要自托管 CJK 字体，仅允许子集化 `400`/`600` 两档字重并声明 `font-display: swap`。
- **等宽代码与遥测栈（`--sl-font-mono`）**：
  - 本地 `var(--font-geist-mono)` 主导 CLI 命令、API 路径、YAML/Helm 键名与数字表格（清晰区分 `0/O`、`1/l/I`），补齐 `'JetBrains Mono', 'SFMono-Regular', ui-monospace, 'Cascadia Mono', 'Sarasa Mono SC', 'Noto Sans Mono CJK SC', 'PingFang SC', 'Microsoft YaHei UI', Menlo, Consolas, monospace`，确保代码块内中文注释不跌落至难看的衬线默认体。

### 4.2 CJK 排版层级与可读性规则

| 角色 | 字号 / 行高 | 字重 / 字距 | 规范要求 |
| :--- | :--- | :--- | :--- |
| 文档页 `H1`（`PageTitle`） | `30px` / `1.2` | `600` / `-0.015em` | `text-wrap: balance`，禁用英文过紧的 `-0.05em` |
| 节标题 `H2` | `20px` / `1.4` | `600` / `-0.015em` | 底部 `1px solid var(--ails-border-subtle)` 分隔，上留白 `48px` |
| 子标题 `H3` / `H4` | `18px` / `16px` | `600` / `-0.01em` | 层级拉开不与正文混淆 |
| 正文与列表（`p` / `li`） | `15.5px` / `1.75` | `400` / `0` | 单栏宽度锁定 `42rem`（`~38–42` 汉字/行），段落采用 `text-wrap: pretty` |
| 行内代码（`:not(pre) > code`） | `0.85em` / `inherit` | `500` | `1px` 细边框 + `2px` 圆角 + `--muted` 底，避免粗体黑块破坏中英文混排节奏 |
| 围栏代码块（Expressive Code） | `14px` / `1.6` | `400` | 沿用 `vesper`（暗）/ `github-light-default`（亮）搭配 `#101217` / `#ffffff` 面板与 `1px` 外框 |
| 表格数值、版本号、索引号 | `14px` / `11px` | `400–500` | 强制 `font-variant-numeric: tabular-nums` 垂直对齐 |

---

## 5. Splash 首页（`index.mdx`）版式与信息密度规范

Splash 首页复用 `starlight-theme-black@0.7.2` 原生 `Hero.astro` 与 Starlight 内置 `<CardGrid>` / `<LinkCard>`，不写任何自定义页面组件，严格遵循以下结构与密度红线：

### 5.1 Hero 区（`frontmatter.hero`）

- **版式选型**：推荐 `layout: banner`（`≥ 1024px` 呈现瑞士双栏不对称编辑版式：左列公告芯片 + 标题，右列副标题 + 双操作按钮，左对齐稳重克制；窄屏自动单列堆叠）或 `layout: centered`（须控制在 `≤ 300px` 高度内）。
- **蓝图签名质感**：仅在 Splash `.hero` 容器内铺设 `24px` 坐标点阵与左上 `32×2px` Silicon Vermilion 注册刻线（文档阅读页保持纯粹无点阵，降低长文视觉疲劳）；**不配置装饰性 Hero 大插画**。
- **文案与操作预算**：
  - `announcement`（可选，最多 1 条）：指向 `/ai-docs/webmcp-and-llms/`，≤ 18 汉字，单行直角微标。
  - `title`：≤ 18 字符（如 `AILS Scheduler` 或 `AILS 算力调度平台文档`）。
  - `tagline`：1–2 句克制工程定义，≤ 55 汉字，明确核心范围（NVIDIA GPU / 昇腾 Ascend NPU 调度、推理网关、CLI & MCP）。
  - `actions`：严格 **2 个按钮**：
    1. 主动作（`variant: primary`，Silicon Vermilion 实底）：`快速开始` → `/getting-started/overview/`（`icon: right-arrow`）；
    2. 次动作（`variant: secondary`，中性细线按钮）：`CLI & MCP 指南` → `/developer/cli-guide/`（**注意**：站内路径不得使用 `icon: external`，避免误导为外站跳转）。

### 5.2 主体三段式结构与视口密度红线

1. **Band 1 · 文档导航分区矩阵（核心首屏）**：
   - 使用 `<CardGrid>` + **6 张** `<LinkCard>`（桌面 `≥ 1024px` 固定 **3×2** 网格，平板 2×3，手机单列），直接对齐 `astro.config.mjs` 的 6 大工程分区（`快速入门`、`架构与调度`、`控制台指南`、`平台治理`、`开发者与 CLI / MCP`、`部署与运维`；`AI 文档与 WebMCP` 由顶栏与 Hero 公告直达，不在矩阵中凑成不对称第 7 张卡）。
   - 每张卡由纯 CSS 自动生成 `01`–`06` 瑞士等宽编号与顶角注册刻线；标题 ≤ 10 汉字，描述 ≤ 32 汉字（严格 2 行内扫读）。
2. **Band 2 · 极简 CLI / AI 协议速查带（可选，≤ 1 屏的 35%）**：
   - 若在分区矩阵下方补充速查区块，仅放 **1 组**脱敏可复制命令（例如 `curl -fsSL https://<AILS_ORIGIN>/v1/cli/install.sh | sh` 与 `/llms.txt` / `/mcp-catalog.json` 静态端点入口），严禁出现真实内网 IP、密钥或 Token。
3. **Band 3 · 页脚与 WebMCP 只读遥测带**：
   - 由原生 `Footer` 承载，末尾挂载 WebMCP 轻量只读微标（见第 6 章）。

### 5.3 首页密度门禁

| 约束维度 | 硬性指标 |
| :--- | :--- |
| 首屏可见内容（`1440×900`） | 顶栏（`64px`）+ Hero（`≤ 280px`）+ Band 1 导航矩阵第一行（`01`–`03`）必须同屏首现 |
| 整页滚动长度（`1440×900`） | `≤ 2.2` 视口高度 |
| 卡片与主 CTA 数量上限 | 卡片 `≤ 6` 张；全页 `primary` 实底按钮 `= 1` 个 |
| 禁止内容 | 营销口号墙、虚构数字 KPI 计数器、客户 Logo 墙、订阅邮箱表单、特性勾选矩阵 |

---

## 6. WebMCP 轻量只读状态标识规范

### 6.1 设计原则与零覆写挂载方案

- **定位**：向开发者与支持浏览器 `navigator.modelContext` / `document.modelContext` 的 AI Agent 客观透明地暴露「当前文档站是否已注册只读 WebMCP 检索工具（`readOnlyHint: true`）」，属于被动只读工程遥测标签，**不是**聊天入口或营销浮窗。
- **挂载策略（零组件覆写）**：
  - 由 `src/components/Head.astro` 内联/引入的轻量脚本在 `DOMContentLoaded`（兼容 `astro:page-load`）时执行；
  - 查询现有 DOM 中的 `footer > .meta`（若当前页无 `.meta` 则降级挂载到 `footer`），幂等插入单一锚点元素：
    ```html
    <a
      id="ails-webmcp-badge"
      class="ails-webmcp-badge"
      href="/ai-docs/webmcp-and-llms/"
      role="status"
      aria-live="polite"
      data-webmcp-state="unsupported"
      title="当前浏览器未启用 WebMCP (modelContext)，静态文档与站内搜索可正常使用"
    >
      <span class="ails-webmcp-badge__dot" aria-hidden="true"></span>
      <span class="ails-webmcp-badge__label">WEBMCP</span>
      <span class="ails-webmcp-badge__sep" aria-hidden="true">·</span>
      <span class="ails-webmcp-badge__state">N/A</span>
    </a>
    ```
  - **为何落在 `footer > .meta` 而非固定悬浮右下角**：`footer > .meta` 在 `doc` 与 `splash` 页、桌面与移动端均稳定存在，零遮挡正文与代码块复制按钮，零布局抖动（CLS = 0），且天然与控制台页脚遥测条（`PKCE · S256 · PAT`）视觉同源。

### 6.2 四态状态机与视觉/无障碍规范

颜色**绝不作为唯一信息载体**，每个状态均由「圆点形态 + 等宽状态文本 + `title`/`aria-label` 说明」三重表达：

| `data-webmcp-state` | 圆点样式（`6×6px`） | 展示文案（`11px` 等宽大写） | Tooltip / `aria-label` 语义 |
| :--- | :--- | :--- | :--- |
| `ready` | 实心绿点（暗 `#10b981` / 亮 `#059669`，**禁止呼吸闪烁动画**） | `WEBMCP · RO · N TOOLS`（无计数时 `WEBMCP · READ-ONLY`） | `WebMCP 已就绪：已注册 N 个只读文档检索工具（readOnlyHint: true），点击查看协议说明` |
| `unsupported` | `1px` 空心圆环（暗 `#9ca3af` / 亮 `#4b5563`） | `WEBMCP · N/A` | `当前浏览器未启用 WebMCP (modelContext) 接口，文档阅读与站内搜索不受影响` |
| `initializing` | 实心中性点（`--ails-status-muted`） | `WEBMCP · INIT` | `正在检测浏览器 WebMCP 支持并注册只读文档工具` |
| `degraded` | 实心琥珀点（暗 `#f59e0b` / 亮 `#b45309`，不用刺眼警示红） | `WEBMCP · DEGRADED` | `WebMCP 工具注册受限，文档正文、搜索与 /llms.txt 仍可正常访问` |

### 6.3 WebMCP 标识 Anti-Slop 红线

- ❌ 严禁使用发光阴影、脉冲呼吸动画、霓虹渐变描边或 AI 星星/机器人图标；
- ❌ 严禁点击弹出对话抽屉、模态调试面板或悬浮气泡（点击仅普通跳转至 `/ai-docs/webmcp-and-llms/` 说明页）；
- ❌ 严禁把状态文案放到低对比度彩色文字上——文字主体始终保持高对比单色墨水（暗 `#f3f4f6`/`#9ca3af` ≥ `7.38:1` AAA；亮 `#111318`/`#4b5563` ≥ `7.56:1` AAA），仅 `6×6px` 指示点承担语义色。

---

## 7. T4 落地验收检查清单（分层质量门禁）

`frontend_engineer` 完成样式与 `Head.astro` 集成后，须按以下三层门禁逐项验证：

1. **Floor（底线门禁 — 必过）**：
   - [ ] `pnpm build` 与 `astro check` 零错误，构建日志中**无** `starlight-theme-black` 非法组件覆写警告（仅允许 `Head` 透传 `starlight-theme-black/overrides/Head.astro`）；
   - [ ] 明暗双模式正文、次级文本、主/次按钮（默认 + hover）、行内代码、侧栏/TOC 激活项与 WebMCP 微标全部满足 WCAG AA（正文 ≥ 4.5:1，UI/焦环 ≥ 3.0:1）；
   - [ ] 键盘 `Tab` 遍历全页焦点环清晰可见（Silicon Vermilion `2px` 轮廓）；
   - [ ] 浏览器 DevTools Network 确认**零外部字体 CDN 请求**（离线/内网可完整渲染）；
   - [ ] `1440px`、`768px`、`375px` 三档视口均无横向滚动条、无文字裁切、无 WebMCP 微标遮挡正文。
2. **Reflex（反惯性门禁）**：
   - [ ] 全站已彻底清除默认 `10px–18px` 大圆角、彩虹卡片底色、荧光绿/蓝点徽标与 Splash 站内链接误用的 `external` 图标；
   - [ ] 严禁存在真实内网 IP、密码、Token 或未脱敏凭据。
3. **Finish（打磨门禁）**：
   - [ ] Splash 首页在 `1440×900` 下首屏呈现 Hero + 3×2 分区卡第一行（含 `01`–`06` 等宽编号与悬停硅朱红顶角刻线）；
   - [ ] 文档正文页中英混排节奏疏密得当（标题不粘连、行内 `<code>` 不发黑发重、代码块与正文留白均匀）；
   - [ ] WebMCP 微标在 `ready` 与 `unsupported` 态均可平滑渲染、打印视图自动隐藏、开启系统减少动效时禁用过渡动画。
