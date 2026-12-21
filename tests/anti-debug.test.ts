import { describe, expect, it } from 'vitest';
import { DEFAULT_ANTI_DEBUG_CONFIG } from '../src/config/anti-debug';
import {
  isBlockedDevtoolsKey,
  isEditableElement,
  isLocalLoopbackHost,
  isMobileEnvironment,
  resolveAntiDebugConfig,
  shouldFlagWindowDimensionDiff,
} from '../src/lib/anti-debug';

describe('反调试配置与判定纯函数（Anti-Debug Shield）', () => {
  it('默认配置全部开启且支持按项独立环境变量开关', () => {
    for (const val of Object.values(DEFAULT_ANTI_DEBUG_CONFIG)) {
      expect(val).toBe(true);
    }

    // 仅关闭单个功能（例如禁用复制与遮罩）
    const partial = resolveAntiDebugConfig(DEFAULT_ANTI_DEBUG_CONFIG, {
      PUBLIC_AD_DISABLE_COPY: 'false',
      PUBLIC_AD_TAMPER_OVERLAY: '0',
    });
    expect(partial.enabled).toBe(true);
    expect(partial.disableContextMenu).toBe(true);
    expect(partial.debuggerLoop).toBe(true);
    expect(partial.consoleFlood).toBe(true);
    expect(partial.disableSelectionAndCopy).toBe(false);
    expect(partial.tamperOverlay).toBe(false);

    // 关闭总开关
    const off = resolveAntiDebugConfig(DEFAULT_ANTI_DEBUG_CONFIG, {
      PUBLIC_AD_ENABLED: 'false',
    });
    expect(off.enabled).toBe(false);
  });

  it('精准识别本地回环地址与非回环生产域名', () => {
    expect(isLocalLoopbackHost('localhost')).toBe(true);
    expect(isLocalLoopbackHost('LOCALHOST')).toBe(true);
    expect(isLocalLoopbackHost('app.localhost')).toBe(true);
    expect(isLocalLoopbackHost('127.0.0.1')).toBe(true);
    expect(isLocalLoopbackHost('127.0.1.8')).toBe(true);
    expect(isLocalLoopbackHost('::1')).toBe(true);
    expect(isLocalLoopbackHost('[::1]')).toBe(true);
    expect(isLocalLoopbackHost('0.0.0.0')).toBe(true);
    expect(isLocalLoopbackHost('', 'file:')).toBe(true);

    expect(isLocalLoopbackHost('quiz.mcxiaochen.top', 'https:')).toBe(false);
    expect(isLocalLoopbackHost('mcxiaochenn.github.io', 'https:')).toBe(false);
    expect(isLocalLoopbackHost('192.168.1.10', 'http:')).toBe(false);
    expect(isLocalLoopbackHost('127.example.com', 'https:')).toBe(false);
  });

  it('拦截 F12 及常见调试/查看源码快捷键，放行正常按键', () => {
    expect(isBlockedDevtoolsKey({ key: 'F12', code: 'F12' })).toBe(true);
    expect(isBlockedDevtoolsKey({ key: 'I', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(isBlockedDevtoolsKey({ key: 'j', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(isBlockedDevtoolsKey({ key: 'C', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(isBlockedDevtoolsKey({ key: 'u', ctrlKey: true })).toBe(true);
    expect(isBlockedDevtoolsKey({ key: 's', ctrlKey: true })).toBe(true);
    expect(isBlockedDevtoolsKey({ key: 'i', metaKey: true, altKey: true })).toBe(true);

    // 正常刷题快捷键放行
    expect(isBlockedDevtoolsKey({ key: '1', code: 'Numpad1' })).toBe(false);
    expect(isBlockedDevtoolsKey({ key: 'k', ctrlKey: true })).toBe(false);
    expect(isBlockedDevtoolsKey({ key: 'Enter' })).toBe(false);
  });

  it('可编辑输入框免受防选中复制拦截', () => {
    expect(isEditableElement({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableElement({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isEditableElement({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isEditableElement({ tagName: 'ARTICLE' } as unknown as EventTarget)).toBe(false);
  });

  it('精准识别移动端浏览器（含 Android Edge、iOS 与桌面模式伪装），避免移动端假阳性', () => {
    // Android Edge（小米手机实测场景）
    expect(
      isMobileEnvironment({
        userAgent:
          'Mozilla/5.0 (Linux; Android 15; 24129PN74C) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36 EdgA/134.0.3124.51',
      }),
    ).toBe(true);
    // iOS Edge / Safari
    expect(
      isMobileEnvironment({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/134.0 Mobile/15E148 Safari/605.1.15',
      }),
    ).toBe(true);
    // 手机开启「请求桌面版网站」伪装 UA，通过粗指针 + 触控 + 视口宽度兜底识别
    expect(
      isMobileEnvironment({
        userAgent:
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Edg/134.0.0.0',
        coarsePointer: true,
        maxTouchPoints: 5,
        screenWidth: 412,
      }),
    ).toBe(true);
    // 正常桌面 Edge（Windows）
    expect(
      isMobileEnvironment({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Edg/134.0.0.0',
        coarsePointer: false,
        maxTouchPoints: 0,
        screenWidth: 1920,
      }),
    ).toBe(false);
  });

  it('窗口尺寸差判定屏蔽移动端、桌面缩小缩放与常规书签栏，仅识别明显桌面停靠面板', () => {
    // 手机 Edge 上下地址栏/底栏导致 outerHeight - innerHeight > 200：不触发
    expect(
      shouldFlagWindowDimensionDiff({
        outerWidth: 412,
        innerWidth: 412,
        outerHeight: 915,
        innerHeight: 690,
        isMobile: true,
      }),
    ).toBe(false);
    // 手机部分机型 outerHeight 上报物理像素：不触发
    expect(
      shouldFlagWindowDimensionDiff({
        outerWidth: 1200,
        innerWidth: 400,
        outerHeight: 2670,
        innerHeight: 720,
        isMobile: true,
      }),
    ).toBe(false);
    // 桌面正常书签栏（高差 170px）：不触发
    expect(
      shouldFlagWindowDimensionDiff({
        outerWidth: 1920,
        innerWidth: 1904,
        outerHeight: 1040,
        innerHeight: 870,
        isMobile: false,
      }),
    ).toBe(false);
    // 桌面页面缩小至 80%（inner > outer）：不触发
    expect(
      shouldFlagWindowDimensionDiff({
        outerWidth: 1920,
        innerWidth: 2400,
        outerHeight: 1040,
        innerHeight: 1200,
        isMobile: false,
      }),
    ).toBe(false);
    // 桌面打开右侧停靠 DevTools（宽差 460px）：正确识别
    expect(
      shouldFlagWindowDimensionDiff({
        outerWidth: 1920,
        innerWidth: 1460,
        outerHeight: 1040,
        innerHeight: 920,
        isMobile: false,
      }),
    ).toBe(true);
    // 桌面打开底部停靠 DevTools（高差 380px）：正确识别
    expect(
      shouldFlagWindowDimensionDiff({
        outerWidth: 1920,
        innerWidth: 1904,
        outerHeight: 1040,
        innerHeight: 660,
        isMobile: false,
      }),
    ).toBe(true);
  });
});
