import type { Question } from './types';

export type AnswerShortcutAction =
  | { kind: 'judge'; value: boolean }
  | { kind: 'option'; letter: string };

export interface KeyLikeEvent {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

/** 焦点位于文本输入控件内时忽略全局单键快捷键 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = (el.tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function isConfirmKey(e: KeyLikeEvent): boolean {
  return e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter';
}

const CODE_TO_INDEX: Record<string, number> = {
  Digit1: 1,
  Digit2: 2,
  Digit3: 3,
  Digit4: 4,
  Digit5: 5,
  Numpad1: 1,
  Numpad2: 2,
  Numpad3: 3,
  Numpad4: 4,
  Numpad5: 5,
};

const KEY_TO_INDEX: Record<string, number> = {
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
};

const INDEX_TO_LETTER = ['', 'A', 'B', 'C', 'D', 'E'] as const;

/**
 * 解析两套答题快捷键：
 * - 字母键：T / F（判断），A–E（单选/多选）
 * - 数字键（主键盘 + 小键盘 Numpad）：
 *   1 = T 或 A，2 = F 或 B，3 = C，4 = D，5 = E
 */
export function resolveAnswerShortcut(
  e: KeyLikeEvent,
  question: Question,
): AnswerShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;

  const numIdx = (e.code ? CODE_TO_INDEX[e.code] : undefined) ?? KEY_TO_INDEX[e.key];
  const upperKey = (e.key ?? '').toUpperCase();

  if (question.type === 'j') {
    if (numIdx === 1 || upperKey === 'T' || e.code === 'KeyT') {
      return { kind: 'judge', value: true };
    }
    if (numIdx === 2 || upperKey === 'F' || e.code === 'KeyF') {
      return { kind: 'judge', value: false };
    }
    return null;
  }

  let letter: string | undefined;
  if (numIdx && numIdx >= 1 && numIdx <= 5) {
    letter = INDEX_TO_LETTER[numIdx];
  } else if (['A', 'B', 'C', 'D', 'E'].includes(upperKey)) {
    letter = upperKey;
  } else if (e.code && /^Key[A-E]$/.test(e.code)) {
    letter = e.code.slice(3);
  }

  if (letter && question.options && letter in question.options) {
    return { kind: 'option', letter };
  }
  return null;
}
