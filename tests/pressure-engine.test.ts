import { describe, expect, it } from 'vitest';
import {
  EXTREME_CENTER_TIMEOUT,
  EXTREME_CENTER_WRONG,
  EXTREME_TIMEOUT_DANMAKU,
  EXTREME_WRONG_DANMAKU,
  HEAVY_GENERAL_QUOTES,
  HEAVY_MISTAKE_QUOTES,
  MILD_GENERAL_QUOTES,
  MILD_MISTAKE_QUOTES,
} from '../src/data/pressure-quotes';
import {
  EXTREME_TIMEOUT_MS,
  PRESSURE_META,
  PressureEngine,
  ShuffleBag,
} from '../src/lib/pressure-engine';
import { DEFAULT_PREFS, normalizeLoadedState } from '../src/lib/save-migration';

describe('压力模式语录库容量与唯一性', () => {
  it('每个压力强度至少拥有 50-200+ 句且各子池内部无重复空串', () => {
    const mildAll = [...MILD_GENERAL_QUOTES, ...MILD_MISTAKE_QUOTES];
    const heavyAll = [...HEAVY_GENERAL_QUOTES, ...HEAVY_MISTAKE_QUOTES];
    const extremeAll = [
      ...EXTREME_WRONG_DANMAKU,
      ...EXTREME_TIMEOUT_DANMAKU,
      ...EXTREME_CENTER_WRONG,
      ...EXTREME_CENTER_TIMEOUT,
    ];

    expect(mildAll.length).toBeGreaterThanOrEqual(80);
    expect(heavyAll.length).toBeGreaterThanOrEqual(80);
    expect(extremeAll.length).toBeGreaterThanOrEqual(180);

    for (const pool of [
      MILD_GENERAL_QUOTES,
      MILD_MISTAKE_QUOTES,
      HEAVY_GENERAL_QUOTES,
      HEAVY_MISTAKE_QUOTES,
      EXTREME_WRONG_DANMAKU,
      EXTREME_TIMEOUT_DANMAKU,
      EXTREME_CENTER_WRONG,
      EXTREME_CENTER_TIMEOUT,
    ]) {
      expect(pool.every((s) => typeof s === 'string' && s.trim().length > 0)).toBe(true);
      expect(new Set(pool).size).toBe(pool.length);
    }

    expect(PRESSURE_META[1].quoteCount).toBe(mildAll.length);
    expect(PRESSURE_META[2].quoteCount).toBe(heavyAll.length);
    expect(PRESSURE_META[3].quoteCount).toBe(extremeAll.length);
  });

  it('重度压力与往死里压力必须配置二次确认警告，关闭与轻度无需确认', () => {
    expect(PRESSURE_META[0].requiresConfirm).toBe(false);
    expect(PRESSURE_META[1].requiresConfirm).toBe(false);
    expect(PRESSURE_META[2].requiresConfirm).toBe(true);
    expect(PRESSURE_META[3].requiresConfirm).toBe(true);
    expect(PRESSURE_META[2].confirmTitle).toBeTruthy();
    expect(PRESSURE_META[3].confirmTitle).toBeTruthy();
  });
});

describe('ShuffleBag 洗牌袋不重样保障', () => {
  it('整池抽满一轮恰好覆盖全部元素无重复，且跨轮衔接不相邻重复', () => {
    const items = Array.from({ length: 30 }, (_, i) => `Q-${i}`);
    const bag = new ShuffleBag(items);

    const round1 = Array.from({ length: 30 }, () => bag.draw());
    expect(new Set(round1).size).toBe(30);

    const round2 = Array.from({ length: 30 }, () => bag.draw());
    expect(new Set(round2).size).toBe(30);
    expect(round2[0]).not.toBe(round1[round1.length - 1]);
  });

  it('单波抽取 20 条弹幕即使跨轮补袋也保证 0 重复', () => {
    const bag = new ShuffleBag(EXTREME_WRONG_DANMAKU);
    // 先消耗掉接近整池的数量，强制下一次 drawMany 触发跨轮重洗
    for (let i = 0; i < EXTREME_WRONG_DANMAKU.length - 5; i++) {
      bag.draw();
    }
    const wave = bag.drawMany(20);
    expect(wave.length).toBe(20);
    expect(new Set(wave).size).toBe(20);
  });
});

describe('PressureEngine 四档触发状态机', () => {
  it('Level 0（关闭）永不触发，即使连错或超时', () => {
    const engine = new PressureEngine();
    expect(
      engine.evaluateAnswer({ level: 0, context: 'practice', isCorrect: false, wasAlreadyMistake: true }),
    ).toBeNull();
    expect(
      engine.evaluateAnswer({ level: 0, context: 'practice', isCorrect: false, wasAlreadyMistake: true }),
    ).toBeNull();
    expect(engine.evaluateTimeout(0, 5000)).toBeNull();
  });

  it('Level 1 / 2：刷题连错 2 题触发，答对清零；老错题/错题重练连错 2 题去重只触发 1 次', () => {
    for (const lv of [1, 2] as const) {
      const engine = new PressureEngine();
      // 第 1 次错不触发
      expect(
        engine.evaluateAnswer({ level: lv, context: 'practice', isCorrect: false, wasAlreadyMistake: false }),
      ).toBeNull();
      // 第 2 次连错触发 practice-streak
      const d1 = engine.evaluateAnswer({
        level: lv,
        context: 'practice',
        isCorrect: false,
        wasAlreadyMistake: false,
      });
      expect(d1).not.toBeNull();
      expect(d1?.level).toBe(lv);
      expect(d1?.reason).toBe('practice-streak');
      expect(d1?.shake).toBe(lv === 2 ? 'heavy' : 'none');

      // 答对一次归零
      expect(
        engine.evaluateAnswer({ level: lv, context: 'practice', isCorrect: true, wasAlreadyMistake: false }),
      ).toBeNull();
      expect(
        engine.evaluateAnswer({ level: lv, context: 'practice', isCorrect: false, wasAlreadyMistake: false }),
      ).toBeNull();

      // 错题重练连错 2 题触发 mistake-streak
      engine.resetSession();
      expect(
        engine.evaluateAnswer({ level: lv, context: 'mistake', isCorrect: false, wasAlreadyMistake: true }),
      ).toBeNull();
      const d2 = engine.evaluateAnswer({
        level: lv,
        context: 'mistake',
        isCorrect: false,
        wasAlreadyMistake: true,
      });
      expect(d2?.reason).toBe('mistake-streak');

      // 刷题时连续两道老错题翻车：单次提交优先标 mistake-streak（不重复触发两次）
      engine.resetSession();
      expect(
        engine.evaluateAnswer({ level: lv, context: 'practice', isCorrect: false, wasAlreadyMistake: true }),
      ).toBeNull();
      const d3 = engine.evaluateAnswer({
        level: lv,
        context: 'practice',
        isCorrect: false,
        wasAlreadyMistake: true,
      });
      expect(d3?.reason).toBe('mistake-streak');
      expect(d3?.tiltCount).toBe(1);

      // 1/2 档不触发 2 秒超时
      expect(engine.evaluateTimeout(lv, 3000)).toBeNull();
    }
  });

  it('Level 3（往死里压力）：错 1 题即喷 18~22 条不重复弹幕 + 居中大字；>=2秒立刻触发超时催命', () => {
    const engine = new PressureEngine();
    const wrongDispatch = engine.evaluateAnswer({
      level: 3,
      context: 'practice',
      isCorrect: false,
      wasAlreadyMistake: false,
    });
    expect(wrongDispatch).not.toBeNull();
    expect(wrongDispatch?.level).toBe(3);
    expect(wrongDispatch?.shake).toBe('extreme');
    expect(wrongDispatch?.centerText).toBeTruthy();
    expect(wrongDispatch?.danmaku?.length).toBeGreaterThanOrEqual(18);
    expect(wrongDispatch?.danmaku?.length).toBeLessThanOrEqual(22);
    expect(new Set(wrongDispatch?.danmaku).size).toBe(wrongDispatch?.danmaku?.length);

    expect(engine.evaluateTimeout(3, EXTREME_TIMEOUT_MS - 1)).toBeNull();
    const timeoutDispatch = engine.evaluateTimeout(3, EXTREME_TIMEOUT_MS);
    expect(timeoutDispatch).not.toBeNull();
    expect(timeoutDispatch?.reason).toBe('extreme-timeout');
    expect(timeoutDispatch?.danmaku?.length).toBeGreaterThanOrEqual(18);
    expect(timeoutDispatch?.centerText).toBeTruthy();
  });
});

describe('存档默认与向后兼容校验', () => {
  it('默认压力模式关闭，旧存档无 pressureLevel 或非法值均安全回退为 0', () => {
    expect(DEFAULT_PREFS.pressureLevel).toBe(0);
    expect(DEFAULT_PREFS.shortcutsEnabled).toBe(true);

    const legacyV2 = normalizeLoadedState({ version: 2, prefs: { theme: 'dark' } });
    expect(legacyV2.prefs.pressureLevel).toBe(0);
    expect(legacyV2.prefs.shortcutsEnabled).toBe(true);
    expect(legacyV2.prefs.pressureSoundEnabled).toBe(true);

    const badLevel = normalizeLoadedState({ version: 2, prefs: { pressureLevel: 99 } });
    expect(badLevel.prefs.pressureLevel).toBe(0);

    const validLevel = normalizeLoadedState({ version: 2, prefs: { pressureLevel: 3 } });
    expect(validLevel.prefs.pressureLevel).toBe(3);
  });
});
