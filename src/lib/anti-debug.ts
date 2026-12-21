import {
  ANTI_DEBUG_ENV_KEYS,
  DEFAULT_ANTI_DEBUG_CONFIG,
  type AntiDebugConfig,
} from '../config/anti-debug';

export interface EnvRecord {
  [key: string]: string | boolean | undefined;
}

export interface ShortcutKeyLike {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

function parseBoolOverride(raw: string | boolean | undefined, fallback: boolean): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return fallback;
  const v = raw.trim().toLowerCase();
  if (v === 'true' || v === '1' || v === 'yes' || v === 'on') return true;
  if (v === 'false' || v === '0' || v === 'no' || v === 'off') return false;
  return fallback;
}

/** 合并默认配置与构建期 PUBLIC_AD_* 环境变量覆盖 */
export function resolveAntiDebugConfig(
  base: AntiDebugConfig = DEFAULT_ANTI_DEBUG_CONFIG,
  env?: EnvRecord,
): AntiDebugConfig {
  const source: EnvRecord =
    env ?? ((import.meta as unknown as { env?: EnvRecord }).env ?? {});
  const next: AntiDebugConfig = { ...base };
  for (const key of Object.keys(ANTI_DEBUG_ENV_KEYS) as (keyof AntiDebugConfig)[]) {
    const envName = ANTI_DEBUG_ENV_KEYS[key];
    next[key] = parseBoolOverride(source[envName], base[key]);
  }
  return next;
}

/** 判定当前访问地址是否为本地回环或本地文件（免触发反调试） */
export function isLocalLoopbackHost(hostname: string, protocol: string = 'http:'): boolean {
  if (protocol === 'file:') return true;
  const raw = hostname.trim().toLowerCase();
  if (!raw) return true;
  const host = raw.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host === '::1' || host === '0:0:0:0:0:0:0:1' || host === '0.0.0.0') return true;
  if (/^127(?:\.\d{1,3}){3}$/.test(host)) return true;
  return false;
}

/** 判定快捷键是否属于被禁止的浏览器调试/源码查看快捷键 */
export function isBlockedDevtoolsKey(e: ShortcutKeyLike): boolean {
  const key = (e.key ?? '').toLowerCase();
  const code = e.code ?? '';
  const ctrl = Boolean(e.ctrlKey);
  const meta = Boolean(e.metaKey);
  const shift = Boolean(e.shiftKey);
  const alt = Boolean(e.altKey);

  // F12
  if (key === 'f12' || code === 'F12') return true;
  // Ctrl+Shift+I / J / C / K (Windows/Linux DevTools & Inspector)
  if (ctrl && shift && ['i', 'j', 'c', 'k'].includes(key)) return true;
  // Cmd+Option+I / J / C / U (macOS Safari/Chrome DevTools)
  if (meta && alt && ['i', 'j', 'c', 'u'].includes(key)) return true;
  // Ctrl+U / Cmd+U (查看源码) & Ctrl+S / Cmd+S (另存网页)
  if ((ctrl || meta) && !alt && (key === 'u' || key === 's')) return true;
  // Ctrl+Shift+U / Cmd+Shift+C
  if (meta && shift && ['c', 'i', 'j'].includes(key)) return true;

  return false;
}

export interface MobileEnvLike {
  userAgent?: string;
  maxTouchPoints?: number;
  coarsePointer?: boolean;
  screenWidth?: number;
}

export interface WindowDimensionMetrics {
  outerWidth: number;
  innerWidth: number;
  outerHeight: number;
  innerHeight: number;
  isMobile: boolean;
}

/**
 * 判定是否为移动端/平板触屏浏览器：
 * 移动浏览器无本地停靠式 DevTools，且状态栏/地址栏/底栏/软键盘、物理像素上报差异
 * 与原生 logcat 控制台桥接极易导致尺寸差和 Console Getter 探针假阳性。
 */
export function isMobileEnvironment(env?: MobileEnvLike): boolean {
  const ua =
    env?.userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (
    /android|iphone|ipad|ipod|mobile|harmonyos|miuibrowser|edga|edgios|crios|fxios|ucbrowser|quark|micromessenger|qqbrowser/i.test(
      ua,
    )
  ) {
    return true;
  }
  const touchPoints =
    env?.maxTouchPoints ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0);
  const coarse =
    env?.coarsePointer ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false);
  const screenWidth =
    env?.screenWidth ??
    (typeof window !== 'undefined'
      ? Math.min(window.screen?.width || 9999, window.innerWidth || 9999)
      : 9999);
  // 兼容在手机/平板上开启「请求桌面版网站」伪装 UA 的场景
  if (coarse && touchPoints > 0 && screenWidth <= 1024) {
    return true;
  }
  return false;
}

/**
 * 窗口内外尺寸差判定（仅桌面端生效）：
 * - 移动端直接返回 false，杜绝手机浏览器工具栏/软键盘/像素比差异误报
 * - 使用有符号差值（outer - inner），避免桌面缩小缩放（inner > outer）误报
 * - 提高阈值至宽 220px / 高 260px，兼容桌面书签栏与常规侧边栏
 */
export function shouldFlagWindowDimensionDiff(m: WindowDimensionMetrics): boolean {
  if (m.isMobile) return false;
  if (m.outerWidth <= 0 || m.outerHeight <= 0 || m.innerWidth <= 0 || m.innerHeight <= 0) {
    return false;
  }
  const wDiff = m.outerWidth - m.innerWidth;
  const hDiff = m.outerHeight - m.innerHeight;
  return wDiff > 220 || hDiff > 260;
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = (el.tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export interface AntiDebugController {
  active: boolean;
  destroy: () => void;
}

const FLOOD_BANNER =
  '⚠️ 检测到浏览器调试工具已打开 — 本站点已启用 Anti-Debug 防护（仅非本地回环域名生效）';

/**
 * 在浏览器端挂载反调试防护模块；返回 destroy() 清理句柄。
 * 本地回环地址或总开关关闭时直接返回 no-op。
 */
export function initAntiDebug(
  config: AntiDebugConfig = resolveAntiDebugConfig(),
): AntiDebugController {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { active: false, destroy: () => {} };
  }
  if (!config.enabled) {
    return { active: false, destroy: () => {} };
  }
  if (config.bypassLocalhost && isLocalLoopbackHost(window.location.hostname, window.location.protocol)) {
    return { active: false, destroy: () => {} };
  }

  const cleanups: (() => void)[] = [];
  const isMobile = isMobileEnvironment();
  let destroyed = false;
  let devtoolsDetected = false;
  let trapRunning = false;
  let overlayEl: HTMLDivElement | null = null;

  const triggerDebugger = () => {
    try {
      // 使用 Function 构造器规避部分静态断点忽略
      // eslint-disable-next-line no-new-func
      new Function('debugger')();
    } catch {
      // ignore CSP restrictions
    }
  };

  const measureDebuggerPause = (): number => {
    if (document.visibilityState !== 'visible') return 0;
    const start = performance.now();
    triggerDebugger();
    if (document.visibilityState !== 'visible') return 0;
    return performance.now() - start;
  };

  const emitConsoleFlood = (burst = 1) => {
    try {
      console.clear();
      for (let i = 0; i < burst; i++) {
        console.log(
          `%c${FLOOD_BANNER}%c\n请关闭开发者工具以正常使用刷题工作台。 [${Date.now()}]`,
          'color:#fff;background:#0d9488;font-size:15px;font-weight:700;padding:6px 12px;border-radius:6px;',
          'color:#ef4444;font-size:12px;font-weight:600;',
        );
      }
    } catch {
      // ignore
    }
  };

  const mountOverlay = () => {
    if (!config.tamperOverlay || overlayEl || !document.body) return;
    const div = document.createElement('div');
    div.id = 'dusk-antidebug-overlay';
    div.setAttribute('role', 'alertdialog');
    div.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:2147483647',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:24px',
      'background:rgba(15,20,22,0.82)',
      'backdrop-filter:blur(22px) saturate(160%)',
      '-webkit-backdrop-filter:blur(22px) saturate(160%)',
      'color:#e6f4f1',
      'font-family:system-ui,-apple-system,sans-serif',
      'text-align:center',
    ].join(';');
    div.innerHTML =
      '<div style="max-width:440px;padding:28px 32px;border-radius:24px;background:rgba(30,30,30,0.88);border:1px solid #42444a;box-shadow:0 20px 56px rgba(0,0,0,0.5)">' +
      '<div style="font-size:32px;margin-bottom:10px">🛡️</div>' +
      '<h2 style="font-size:19px;margin:0 0 10px;color:#5eead4">已触发防调试保护</h2>' +
      '<p style="font-size:14px;line-height:1.7;color:#b8c7c4;margin:0">检测到开发者工具处于打开状态。请先关闭浏览器调试工具后刷新页面继续刷题。</p>' +
      '</div>';
    document.body.appendChild(div);
    overlayEl = div;
  };

  const unmountOverlay = () => {
    if (overlayEl) {
      overlayEl.remove();
      overlayEl = null;
    }
  };

  const enterDebuggerTrap = () => {
    if (trapRunning || destroyed) return;
    trapRunning = true;
    const loop = () => {
      if (destroyed || !devtoolsDetected) {
        trapRunning = false;
        return;
      }
      if (config.consoleFlood) emitConsoleFlood(3);
      if (config.debuggerLoop) triggerDebugger();
      setTimeout(loop, 80);
    };
    loop();
  };

  const onDevtoolsDetected = () => {
    devtoolsDetected = true;
    if (config.consoleFlood) emitConsoleFlood(4);
    if (config.tamperOverlay) mountOverlay();
    if (config.debuggerLoop) enterDebuggerTrap();
  };

  // 1. 禁用 Web 原生鼠标右键
  if (config.disableContextMenu) {
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('contextmenu', onContextMenu, true);
    cleanups.push(() => document.removeEventListener('contextmenu', onContextMenu, true));
  }

  // 2. 禁用 F12 及调试/查看源码快捷键
  if (config.disableDevtoolsShortcuts) {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isBlockedDevtoolsKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        if (config.consoleFlood) emitConsoleFlood(2);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    cleanups.push(() => window.removeEventListener('keydown', onKeyDown, true));
  }

  // 8. 禁止非输入区文本选中、复制、剪切、拖拽
  if (config.disableSelectionAndCopy) {
    const blockIfNonEditable = (e: Event) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    };
    const events: (keyof DocumentEventMap)[] = ['selectstart', 'copy', 'cut', 'dragstart'];
    for (const ev of events) {
      document.addEventListener(ev, blockIfNonEditable, true);
      cleanups.push(() => document.removeEventListener(ev, blockIfNonEditable, true));
    }
  }

  // 4. 控制台持续清屏 + 刷屏（基线周期）
  if (config.consoleFlood) {
    emitConsoleFlood(2);
    const floodTimer = window.setInterval(() => {
      emitConsoleFlood(devtoolsDetected ? 4 : 1);
    }, 1200);
    cleanups.push(() => window.clearInterval(floodTimer));
  }

  // 5. 窗口内外尺寸差检测（仅桌面端停靠式 DevTools；移动端跳过以避免地址栏/底栏/软键盘误报）
  if (config.detectWindowResize && !isMobile) {
    const checkDimensions = () => {
      if (document.visibilityState !== 'visible') return;
      const flagged = shouldFlagWindowDimensionDiff({
        outerWidth: window.outerWidth,
        innerWidth: window.innerWidth,
        outerHeight: window.outerHeight,
        innerHeight: window.innerHeight,
        isMobile,
      });
      if (flagged) {
        // 当启用了 debuggerLoop 时，用断点停顿二次复核，彻底消除桌面端缩放（125%/150%）与 Edge 侧栏假阳性
        if (config.debuggerLoop) {
          if (measureDebuggerPause() >= 80) {
            onDevtoolsDetected();
          }
        } else {
          onDevtoolsDetected();
        }
      } else if (devtoolsDetected) {
        devtoolsDetected = false;
        unmountOverlay();
      }
    };
    const warmupTimer = window.setTimeout(checkDimensions, 800);
    window.addEventListener('resize', checkDimensions);
    const resizeTimer = window.setInterval(checkDimensions, 1200);
    cleanups.push(() => {
      window.clearTimeout(warmupTimer);
      window.removeEventListener('resize', checkDimensions);
      window.clearInterval(resizeTimer);
    });
  }

  // 6. 执行耗时探针（识别独立窗口 DevTools 或手机 USB 远程调试触发的 debugger 停顿）
  // 增加首屏预热、后台切屏忽略与连续 2 次命中防抖，避免单次 GC / 渲染卡顿引发假阳性
  if (config.detectTimingAnomaly && config.debuggerLoop) {
    let consecutiveHits = 0;
    let visibilityInterrupted = false;
    const onVisChange = () => {
      visibilityInterrupted = true;
      consecutiveHits = 0;
    };
    document.addEventListener('visibilitychange', onVisChange);

    let timingTimer: number | null = null;
    const startTimer = window.setTimeout(() => {
      timingTimer = window.setInterval(() => {
        if (destroyed || document.visibilityState !== 'visible') {
          consecutiveHits = 0;
          return;
        }
        visibilityInterrupted = false;
        const elapsed = measureDebuggerPause();
        if (visibilityInterrupted || document.visibilityState !== 'visible') {
          consecutiveHits = 0;
          return;
        }
        if (elapsed >= 180) {
          consecutiveHits += 1;
          if (consecutiveHits >= 2) {
            onDevtoolsDetected();
          }
        } else {
          consecutiveHits = 0;
        }
      }, 1000);
    }, 1500);

    cleanups.push(() => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.clearTimeout(startTimer);
      if (timingTimer !== null) window.clearInterval(timingTimer);
    });
  }

  // 7. Console Getter 探针（仅桌面端启用；移动端 WebView/Edge 原生日志桥接可能自动序列化对象导致误报）
  if (config.detectConsoleGetter && !isMobile) {
    const probeTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      let triggered = false;
      const probe = new Image();
      Object.defineProperty(probe, 'id', {
        get() {
          triggered = true;
          onDevtoolsDetected();
          return 'dusk-probe';
        },
      });
      try {
        console.debug(probe);
      } catch {
        // ignore
      }
      if (triggered) {
        onDevtoolsDetected();
      }
    }, 1500);
    cleanups.push(() => window.clearInterval(probeTimer));
  }

  return {
    active: true,
    destroy: () => {
      destroyed = true;
      devtoolsDetected = false;
      unmountOverlay();
      for (const fn of cleanups) fn();
    },
  };
}
