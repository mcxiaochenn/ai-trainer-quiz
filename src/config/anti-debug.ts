/**
 * 构建前反调试防护开关配置（Anti-Debug Shield）
 * ─────────────────────────────────────────────────────────
 * 默认全开，仅在非本地回环地址（非 localhost / 127.* / [::1] / 0.0.0.0）生效。
 * 支持两种方式在构建前关闭总闸或单独开关某一项：
 *   1. 直接修改下方 DEFAULT_ANTI_DEBUG_CONFIG 中对应布尔值；
 *   2. 构建时传入环境变量 PUBLIC_AD_*（"true" / "false" / "1" / "0"），优先级高于默认值。
 *
 * 详细说明与环境变量对照表见：docs/ANTI_DEBUG.md
 */

export interface AntiDebugConfig {
  /** 总开关：设为 false 时整套反调试在运行时直接短路 */
  enabled: boolean;
  /** 本地回环白名单：true 时 localhost / 127.* / [::1] / 0.0.0.0 / *.localhost / file: 自动放行 */
  bypassLocalhost: boolean;
  /** 1. 禁用 Web 原生鼠标右键菜单（contextmenu） */
  disableContextMenu: boolean;
  /** 2. 禁用 F12、Ctrl+Shift+I/J/C、Ctrl+U、Ctrl+S、Cmd+Option+I/J/C/U */
  disableDevtoolsShortcuts: boolean;
  /** 3. 打开浏览器调试工具时进入高频 debugger 断点死循环 */
  debuggerLoop: boolean;
  /** 4. 控制台持续清屏 + 彩色警告刷屏 */
  consoleFlood: boolean;
  /** 5. 窗口内外尺寸差检测（识别停靠式 DevTools） */
  detectWindowResize: boolean;
  /** 6. debugger 执行耗时探针检测（识别独立窗口式 DevTools） */
  detectTimingAnomaly: boolean;
  /** 7. 控制台对象 Getter 探针检测（Console 展开/求值时触发） */
  detectConsoleGetter: boolean;
  /** 8. 禁用非输入区文本选中、复制、剪切与拖拽（自动放行 input / textarea） */
  disableSelectionAndCopy: boolean;
  /** 9. 检测到调试工具激活时挂载全屏毛玻璃拦截遮罩 */
  tamperOverlay: boolean;
}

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
  disableSelectionAndCopy: true,
  tamperOverlay: true,
};

export const ANTI_DEBUG_ENV_KEYS: Readonly<Record<keyof AntiDebugConfig, string>> = {
  enabled: 'PUBLIC_AD_ENABLED',
  bypassLocalhost: 'PUBLIC_AD_BYPASS_LOCALHOST',
  disableContextMenu: 'PUBLIC_AD_DISABLE_CONTEXT_MENU',
  disableDevtoolsShortcuts: 'PUBLIC_AD_DISABLE_SHORTCUTS',
  debuggerLoop: 'PUBLIC_AD_DEBUGGER_LOOP',
  consoleFlood: 'PUBLIC_AD_CONSOLE_FLOOD',
  detectWindowResize: 'PUBLIC_AD_DETECT_RESIZE',
  detectTimingAnomaly: 'PUBLIC_AD_DETECT_TIMING',
  detectConsoleGetter: 'PUBLIC_AD_DETECT_CONSOLE',
  disableSelectionAndCopy: 'PUBLIC_AD_DISABLE_COPY',
  tamperOverlay: 'PUBLIC_AD_TAMPER_OVERLAY',
};
