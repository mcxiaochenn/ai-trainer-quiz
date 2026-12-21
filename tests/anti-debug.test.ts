import { describe, expect, it } from 'vitest';
import { DEFAULT_ANTI_DEBUG_CONFIG } from '../src/config/anti-debug';
import {
  isBlockedDevtoolsKey,
  isEditableElement,
  isLocalLoopbackHost,
  resolveAntiDebugConfig,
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
});
