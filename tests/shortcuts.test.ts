import { describe, expect, it } from 'vitest';
import { QUESTION_BY_ID } from '../src/lib/bank';
import {
  isConfirmKey,
  isTypingTarget,
  resolveAnswerShortcut,
} from '../src/lib/shortcuts';

describe('双套答题快捷键解析（字母键 + 主键盘数字 + 小键盘 Numpad）', () => {
  const judgeQ = QUESTION_BY_ID['j-1'];
  const singleQ = QUESTION_BY_ID['s-1']; // 4 选项 A-D
  const multiQ = QUESTION_BY_ID['m-1'];  // 5 选项 A-E

  it('判断题支持 T/F 与 1/2（含小键盘 Numpad1/Numpad2）', () => {
    expect(resolveAnswerShortcut({ key: 't', code: 'KeyT' }, judgeQ)).toEqual({ kind: 'judge', value: true });
    expect(resolveAnswerShortcut({ key: 'F', code: 'KeyF' }, judgeQ)).toEqual({ kind: 'judge', value: false });
    expect(resolveAnswerShortcut({ key: '1', code: 'Digit1' }, judgeQ)).toEqual({ kind: 'judge', value: true });
    expect(resolveAnswerShortcut({ key: '2', code: 'Digit2' }, judgeQ)).toEqual({ kind: 'judge', value: false });
    expect(resolveAnswerShortcut({ key: '1', code: 'Numpad1' }, judgeQ)).toEqual({ kind: 'judge', value: true });
    expect(resolveAnswerShortcut({ key: '2', code: 'Numpad2' }, judgeQ)).toEqual({ kind: 'judge', value: false });
    // NumLock 关闭时小键盘 code 仍为 Numpad1/Numpad2
    expect(resolveAnswerShortcut({ key: 'End', code: 'Numpad1' }, judgeQ)).toEqual({ kind: 'judge', value: true });
    expect(resolveAnswerShortcut({ key: 'ArrowDown', code: 'Numpad2' }, judgeQ)).toEqual({ kind: 'judge', value: false });
    expect(resolveAnswerShortcut({ key: '3', code: 'Digit3' }, judgeQ)).toBeNull();
  });

  it('单选题支持 A-D 与 1-4（含小键盘 Numpad1-4），不存在的选项 5 返回 null', () => {
    expect(resolveAnswerShortcut({ key: '1', code: 'Digit1' }, singleQ)).toEqual({ kind: 'option', letter: 'A' });
    expect(resolveAnswerShortcut({ key: '2', code: 'Numpad2' }, singleQ)).toEqual({ kind: 'option', letter: 'B' });
    expect(resolveAnswerShortcut({ key: '3', code: 'Numpad3' }, singleQ)).toEqual({ kind: 'option', letter: 'C' });
    expect(resolveAnswerShortcut({ key: '4', code: 'Numpad4' }, singleQ)).toEqual({ kind: 'option', letter: 'D' });
    expect(resolveAnswerShortcut({ key: 'c', code: 'KeyC' }, singleQ)).toEqual({ kind: 'option', letter: 'C' });
    expect(resolveAnswerShortcut({ key: '5', code: 'Numpad5' }, singleQ)).toBeNull();
  });

  it('多选题支持 A-E 与 1-5（含小键盘 Numpad1-5）及 Enter / NumpadEnter 确认', () => {
    expect(resolveAnswerShortcut({ key: '5', code: 'Numpad5' }, multiQ)).toEqual({ kind: 'option', letter: 'E' });
    expect(resolveAnswerShortcut({ key: 'e', code: 'KeyE' }, multiQ)).toEqual({ kind: 'option', letter: 'E' });
    expect(isConfirmKey({ key: 'Enter', code: 'Enter' })).toBe(true);
    expect(isConfirmKey({ key: 'Enter', code: 'NumpadEnter' })).toBe(true);
    expect(isConfirmKey({ key: ' ', code: 'Space' })).toBe(false);
  });

  it('带修饰键（Ctrl/Meta/Alt）或焦点在输入框时自动忽略', () => {
    expect(resolveAnswerShortcut({ key: '1', code: 'Digit1', ctrlKey: true }, singleQ)).toBeNull();
    expect(resolveAnswerShortcut({ key: 'a', code: 'KeyA', metaKey: true }, singleQ)).toBeNull();
    expect(resolveAnswerShortcut({ key: '2', code: 'Numpad2', altKey: true }, judgeQ)).toBeNull();
    expect(isTypingTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isTypingTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isTypingTarget({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false);
  });
});
