# Anti-Debug 防护体系说明（构建前可精细开关）

本项目在生产部署环境下内置了一套模块化前端反调试防护体系（Anti-Debug Shield），用于对公开托管的题库静态页面提供基础防抄题与防调试干扰；同时在本地回环开发地址默认全自动豁免，并允许在**构建前**单独开关总闸或任意子模块。

---

## 一、触发条件与本地回环豁免

核心判定位于 [src/lib/anti-debug.ts](../src/lib/anti-debug.ts) 中的 `isLocalLoopbackHost()`：

- **默认自动豁免（不触发反调试）**：
  - `localhost` 及任意 `*.localhost`
  - `127.0.0.1` 及任意 `127.x.x.x` IPv4 回环地址
  - `::1` / `[::1]` / `0:0:0:0:0:0:0:1` IPv6 回环地址
  - `0.0.0.0`
  - `file:` 本地文件协议
- **自动生效**：当页面部署到非本地回环域名（如自定义域名、`*.github.io`、`*.pages.dev`、EdgeOne 域名或局域网非回环 IP）且总开关开启时，在 `BaseLayout.astro` 加载阶段第一时间自动初始化。

---

## 二、全部 9 项独立功能开关（默认全开）

集中配置位于 **[src/config/anti-debug.ts](../src/config/anti-debug.ts)**。每一项均默认为 `true`，可在构建前独立关闭或开启：

| 配置字段 | 环境变量覆盖键 | 默认值 | 功能说明 |
|---|---|---|---|
| `enabled` | `PUBLIC_AD_ENABLED` | `true` | **总开关**：设为 `false` 时整套反调试直接短路不挂载 |
| `bypassLocalhost` | `PUBLIC_AD_BYPASS_LOCALHOST` | `true` | **本地回环豁免**：`false` 时即使在 `localhost` / `127.0.0.1` 也会启用（供本地联调测试） |
| `disableContextMenu` | `PUBLIC_AD_DISABLE_CONTEXT_MENU` | `true` | 禁用 Web 原生鼠标右键菜单（捕获阶段拦截 `contextmenu`） |
| `disableDevtoolsShortcuts` | `PUBLIC_AD_DISABLE_SHORTCUTS` | `true` | 禁用 `F12`、`Ctrl+Shift+I/J/C/K`、`Ctrl+U`、`Ctrl+S` 及 macOS `Cmd+Option+I/J/C/U` |
| `debuggerLoop` | `PUBLIC_AD_DEBUGGER_LOOP` | `true` | 检测到 DevTools 打开时进入高频 `Function('debugger')()` 断点死循环 |
| `consoleFlood` | `PUBLIC_AD_CONSOLE_FLOOD` | `true` | 定时调用 `console.clear()` 并输出彩色警告刷屏，检测到调试器后加速刷屏 |
| `detectWindowResize` | `PUBLIC_AD_DETECT_RESIZE` | `true` | 监听窗口 `outerWidth - innerWidth` / `outerHeight - innerHeight` 差值（阈值 160px）识别停靠式 DevTools |
| `detectTimingAnomaly` | `PUBLIC_AD_DETECT_TIMING` | `true` | 周期性测量 `debugger` 语句执行耗时（> 120ms），识别独立窗口式 DevTools |
| `detectConsoleGetter` | `PUBLIC_AD_DETECT_CONSOLE` | `true` | 通过带自定义 `getter` 的探针对象检测 Console 面板展开/求值行为 |
| `disableSelectionAndCopy` | `PUBLIC_AD_DISABLE_COPY` | `true` | 禁止非输入区的 `selectstart` / `copy` / `cut` / `dragstart`（**自动放行 `<input>`、`<textarea>`、`<select>` 与可编辑区**，不破坏搜索框与错题笔记输入） |
| `tamperOverlay` | `PUBLIC_AD_TAMPER_OVERLAY` | `true` | 触发调试器检测时在 `document.body` 顶层挂载全屏 Dusklight 毛玻璃警告遮罩，遮蔽题库 DOM |

---

## 三、构建前如何修改开关

### 方式 1：直接修改源码配置（推荐用于长期定型）

编辑 [src/config/anti-debug.ts](../src/config/anti-debug.ts) 中的 `DEFAULT_ANTI_DEBUG_CONFIG`，将任意不需要的单项改为 `false` 后重新 `pnpm build`：

```ts
export const DEFAULT_ANTI_DEBUG_CONFIG: Readonly<AntiDebugConfig> = {
  enabled: true,
  bypassLocalhost: true,
  disableContextMenu: true,
  disableDevtoolsShortcuts: true,
  debuggerLoop: true,
  consoleFlood: true,
  detectWindowResize: true,
  detectTimingAnomaly: true,
  detectConsoleGetter: true,
  disableSelectionAndCopy: false, // 示例：仅允许页面文字选中与复制
  tamperOverlay: true,
};
```

### 方式 2：构建时通过环境变量按项覆盖（推荐用于 CI / 临时构建）

Astro 会将 `PUBLIC_*` 环境变量在构建期静态内联；优先级高于 `DEFAULT_ANTI_DEBUG_CONFIG`。支持 `"true"` / `"false"` / `"1"` / `"0"`：

```powershell
# 示例 1：临时关闭全部反调试构建
$env:PUBLIC_AD_ENABLED = "false"
pnpm build

# 示例 2：只关闭断点死循环与遮罩，保留禁右键、禁 F12 和控制台刷屏
$env:PUBLIC_AD_DEBUGGER_LOOP = "false"
$env:PUBLIC_AD_TAMPER_OVERLAY = "false"
pnpm build

# 示例 3：本地开发时强制取消 localhost 豁免，用于实测反调试效果
$env:PUBLIC_AD_BYPASS_LOCALHOST = "false"
pnpm dev
```

在 GitHub Actions（[.github/workflows/deploy-pages.yml](../.github/workflows/deploy-pages.yml)）中，也可以在 `Build static site` 步骤的 `env:` 里直接配置任意 `PUBLIC_AD_*` 变量，或在仓库 `Settings → Secrets and variables → Actions → Variables` 中统一管理。

---

## 四、设计边界提醒

- 前端反调试本质上是**提高普通访客与入门爬虫打开 DevTools / 复制 DOM 的门槛**，无法对抗 curl / 抓包或反编译静态 JS 的高级逆向者；请勿在客户端存放任何私钥或敏感凭据。
- 所有纯逻辑判定（回环地址白名单、禁用快捷键集合、环境变量覆盖合并）均已在 [tests/anti-debug.test.ts](../tests/anti-debug.test.ts) 中覆盖单元测试。
