import {
  EXTREME_CENTER_TIMEOUT,
  EXTREME_CENTER_WRONG,
  EXTREME_TIMEOUT_DANMAKU,
  EXTREME_WRONG_DANMAKU,
  HEAVY_GENERAL_QUOTES,
  HEAVY_MISTAKE_QUOTES,
  MILD_GENERAL_QUOTES,
  MILD_MISTAKE_QUOTES,
} from '../data/pressure-quotes';
import type { PressureLevel } from './types';

export type PressureReason =
  | 'practice-streak'
  | 'mistake-streak'
  | 'extreme-wrong'
  | 'extreme-mistake'
  | 'extreme-timeout'
  | 'preview';

export interface PressureMeta {
  level: PressureLevel;
  label: string;
  shortLabel: string;
  icon: string;
  tagline: string;
  triggerDesc: string;
  styleDesc: string;
  quoteCount: number;
  requiresConfirm: boolean;
  confirmTitle?: string;
  confirmBody?: string;
  confirmBullets?: string[];
  confirmBtn?: string;
  cancelBtn?: string;
}

export const EXTREME_TIMEOUT_MS = 2000;
export const EXTREME_REPEAT_COOLDOWN_MS = 3500;

export const PRESSURE_META: Record<PressureLevel, PressureMeta> = {
  0: {
    level: 0,
    label: '关闭',
    shortLabel: '关闭',
    icon: '🕊️',
    tagline: '佛系安稳刷题，零干扰、零嘲讽',
    triggerDesc: '不触发任何压力提醒',
    styleDesc: '保持清爽原味 Dusklight 刷题体验',
    quoteCount: 0,
    requiresConfirm: false,
  },
  1: {
    level: 1,
    label: '轻度压力',
    shortLabel: '轻压',
    icon: '💬',
    tagline: '点到为止的小毒舌，温柔扎心督促审题',
    triggerDesc: '带答案刷题连错 2 题，或错题重刷/老错题连错 2 题',
    styleDesc: '顶部向下滑落轻提醒胶囊，不带脏字',
    quoteCount: MILD_GENERAL_QUOTES.length + MILD_MISTAKE_QUOTES.length,
    requiresConfirm: false,
  },
  2: {
    level: 2,
    label: '重度压力',
    shortLabel: '重压',
    icon: '🔥',
    tagline: '语气上头开喷，开始带脏字，强效治手欠',
    triggerDesc: '带答案刷题连错 2 题，或错题重刷/老错题连错 2 题',
    styleDesc: '顶部绯红警示重击条 + 界面轻抖 + 粗口毒舌嘲讽',
    quoteCount: HEAVY_GENERAL_QUOTES.length + HEAVY_MISTAKE_QUOTES.length,
    requiresConfirm: true,
    confirmTitle: '⚠️ 确认开启「重度压力」模式？',
    confirmBody: '该档位语录包含粗口、直球毒舌与强烈情绪嘲讽，旨在专治不审题、手滑与老错题反复踩坑：',
    confirmBullets: [
      '带答案刷题连错 2 题，或老错题 / 错题重练连错 2 题触发',
      '顶部弹出强化红框警示条并伴随页面短暂抖动与警报音',
      '可随时回到设置页拉回「关闭」或单独静音',
    ],
    confirmBtn: '心态够硬，开启重度压力',
    cancelBtn: '算了，保持当前档位',
  },
  3: {
    level: 3,
    label: '往死里压力',
    shortLabel: '💀 往死里',
    icon: '💀',
    tagline: '火力全开满屏弹幕 + 居中大字 + 2 秒催命，有多恶心做多恶心',
    triggerDesc: '单题 2 秒内没选出来立刻触发，或选错任意 1 题当场触发',
    styleDesc: '单波 18–22 条全屏弹幕 + 半透明居中大字 + 四边血晕脉冲 + 剧烈屏抖（100% 穿透不挡看题和点击）',
    quoteCount:
      EXTREME_WRONG_DANMAKU.length +
      EXTREME_TIMEOUT_DANMAKU.length +
      EXTREME_CENTER_WRONG.length +
      EXTREME_CENTER_TIMEOUT.length,
    requiresConfirm: true,
    confirmTitle: '☠️ 高能警告：确认开启「往死里压力」？',
    confirmBody: '这是本系统最具破坏力与折磨感的终极施压档位，开启前请确认你的心态承受力：',
    confirmBullets: [
      '语录含高强度粗口、暴躁连喷与极限阴阳（200+ 句洗牌不重样）',
      '每次触发瞬间发射 18–22 条全屏弹幕 + 居中超大字暴击 + 红晕脉冲 + 屏幕抖动',
      '单题开启 2.0 秒倒计时催命：2 秒没选出来直接炸屏，继续发呆每 3.5 秒补喷一波',
      '选错任意 1 题即刻触发（无需连错）；所有特效均为穿透层，绝不遮挡点击与看题',
    ],
    confirmBtn: '我心态极硬，往死里压！',
    cancelBtn: '我错了，留条活路',
  },
};

/** Fisher-Yates 洗牌袋：整池 100% 用完才重洗，且跨轮衔接绝不相邻重复 */
export class ShuffleBag<T> {
  private readonly source: readonly T[];
  private queue: T[] = [];
  private lastItem: T | undefined = undefined;
  private readonly rng: () => number;

  constructor(items: readonly T[], rng: () => number = Math.random) {
    this.source = [...items];
    this.rng = rng;
  }

  private refill() {
    const next = [...this.source];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    // 防止重洗后第一条恰好等于上一轮最后一条
    if (next.length > 1 && this.lastItem !== undefined && next[0] === this.lastItem) {
      const swapIdx = 1 + Math.floor(this.rng() * (next.length - 1));
      [next[0], next[swapIdx]] = [next[swapIdx], next[0]];
    }
    this.queue = next;
  }

  draw(): T {
    if (this.source.length === 0) {
      throw new Error('ShuffleBag cannot draw from an empty pool');
    }
    if (this.queue.length === 0) {
      this.refill();
    }
    const item = this.queue.shift()!;
    this.lastItem = item;
    return item;
  }

  /** 连续抽取 count 条，尽量保证单波内部 0 重复 */
  drawMany(count: number): T[] {
    const target = Math.min(count, this.source.length);
    const result: T[] = [];
    const seen = new Set<T>();
    let guard = 0;
    const maxGuard = target * 3 + 10;

    while (result.length < target && guard < maxGuard) {
      guard++;
      const candidate = this.draw();
      if (!seen.has(candidate)) {
        seen.add(candidate);
        result.push(candidate);
      }
    }
    return result;
  }

  get size(): number {
    return this.source.length;
  }
}

export interface PressureDispatch {
  seq: number;
  level: 1 | 2 | 3;
  reason: PressureReason;
  badge: string;
  headline: string;
  centerText?: string;
  danmaku?: string[];
  streak: number;
  tiltCount: number;
  shake: 'none' | 'heavy' | 'extreme';
  pulse: boolean;
  timestamp: number;
}

export interface AnswerPressureInput {
  level: PressureLevel;
  context: 'practice' | 'mistake';
  isCorrect: boolean;
  wasAlreadyMistake: boolean;
}

export class PressureEngine {
  private practiceWrongStreak = 0;
  private mistakeWrongStreak = 0;
  private tiltCount = 0;
  private seq = 0;

  private readonly mildGeneral: ShuffleBag<string>;
  private readonly mildMistake: ShuffleBag<string>;
  private readonly heavyGeneral: ShuffleBag<string>;
  private readonly heavyMistake: ShuffleBag<string>;
  private readonly extremeWrong: ShuffleBag<string>;
  private readonly extremeTimeout: ShuffleBag<string>;
  private readonly extremeCenterWrong: ShuffleBag<string>;
  private readonly extremeCenterTimeout: ShuffleBag<string>;
  private readonly rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
    this.mildGeneral = new ShuffleBag(MILD_GENERAL_QUOTES, rng);
    this.mildMistake = new ShuffleBag(MILD_MISTAKE_QUOTES, rng);
    this.heavyGeneral = new ShuffleBag(HEAVY_GENERAL_QUOTES, rng);
    this.heavyMistake = new ShuffleBag(HEAVY_MISTAKE_QUOTES, rng);
    this.extremeWrong = new ShuffleBag(EXTREME_WRONG_DANMAKU, rng);
    this.extremeTimeout = new ShuffleBag(EXTREME_TIMEOUT_DANMAKU, rng);
    this.extremeCenterWrong = new ShuffleBag(EXTREME_CENTER_WRONG, rng);
    this.extremeCenterTimeout = new ShuffleBag(EXTREME_CENTER_TIMEOUT, rng);
  }

  resetSession() {
    this.practiceWrongStreak = 0;
    this.mistakeWrongStreak = 0;
    this.tiltCount = 0;
  }

  getStats() {
    return {
      practiceWrongStreak: this.practiceWrongStreak,
      mistakeWrongStreak: this.mistakeWrongStreak,
      tiltCount: this.tiltCount,
    };
  }

  evaluateAnswer(input: AnswerPressureInput): PressureDispatch | null {
    const { level, context, isCorrect, wasAlreadyMistake } = input;

    if (isCorrect) {
      if (context === 'practice') {
        this.practiceWrongStreak = 0;
        this.mistakeWrongStreak = 0;
      } else {
        this.mistakeWrongStreak = 0;
      }
      return null;
    }

    // 累加对应连错计数
    if (context === 'practice') {
      this.practiceWrongStreak += 1;
      if (wasAlreadyMistake) {
        this.mistakeWrongStreak += 1;
      } else {
        this.mistakeWrongStreak = 0;
      }
    } else {
      this.mistakeWrongStreak += 1;
    }

    if (level === 0) {
      return null;
    }

    if (level === 1 || level === 2) {
      const hitMistakeStreak = this.mistakeWrongStreak >= 2;
      const hitPracticeStreak = context === 'practice' && this.practiceWrongStreak >= 2;
      if (!hitMistakeStreak && !hitPracticeStreak) {
        return null;
      }
      // 双条件同时满足时去重只触发 1 次，优先标注错题复错
      const reason: PressureReason = hitMistakeStreak ? 'mistake-streak' : 'practice-streak';
      const streak = hitMistakeStreak ? this.mistakeWrongStreak : this.practiceWrongStreak;
      return this.buildDispatch(level, reason, streak);
    }

    // level === 3：选错任意 1 题即立刻触发
    const reason: PressureReason =
      context === 'mistake' || wasAlreadyMistake ? 'extreme-mistake' : 'extreme-wrong';
    const streak = Math.max(this.practiceWrongStreak, this.mistakeWrongStreak, 1);
    return this.buildDispatch(3, reason, streak);
  }

  evaluateTimeout(level: PressureLevel, elapsedMs: number): PressureDispatch | null {
    if (level !== 3 || elapsedMs < EXTREME_TIMEOUT_MS) {
      return null;
    }
    return this.buildDispatch(3, 'extreme-timeout', Math.max(1, Math.floor(elapsedMs / 1000)));
  }

  preview(level: 1 | 2 | 3): PressureDispatch {
    return this.buildDispatch(level, 'preview', 2, false);
  }

  private buildDispatch(
    level: 1 | 2 | 3,
    reason: PressureReason,
    streak: number,
    incrementTilt = true,
  ): PressureDispatch {
    this.seq += 1;
    if (incrementTilt) {
      this.tiltCount += 1;
    }

    if (level === 1) {
      const isMistake = reason === 'mistake-streak';
      const headline = isMistake ? this.mildMistake.draw() : this.mildGeneral.draw();
      const badge =
        reason === 'preview'
          ? '💬 轻度压力预览'
          : isMistake
            ? `💬 老错题连错 ×${streak}`
            : `💬 刷题连错 ×${streak}`;
      return {
        seq: this.seq,
        level: 1,
        reason,
        badge,
        headline,
        streak,
        tiltCount: this.tiltCount,
        shake: 'none',
        pulse: false,
        timestamp: Date.now(),
      };
    }

    if (level === 2) {
      const isMistake = reason === 'mistake-streak';
      const headline = isMistake ? this.heavyMistake.draw() : this.heavyGeneral.draw();
      const badge =
        reason === 'preview'
          ? '🔥 重度压力预览'
          : isMistake
            ? `🔥 错题二次翻车 ×${streak}`
            : `🔥 重度施压 · 连错 ×${streak}`;
      return {
        seq: this.seq,
        level: 2,
        reason,
        badge,
        headline,
        streak,
        tiltCount: this.tiltCount,
        shake: 'heavy',
        pulse: true,
        timestamp: Date.now(),
      };
    }

    // level === 3：单波 18–22 条弹幕 + 居中大字
    const danmakuCount = 18 + Math.floor(this.rng() * 5); // 18 ~ 22
    const isTimeout = reason === 'extreme-timeout';
    const danmaku = isTimeout
      ? this.extremeTimeout.drawMany(danmakuCount)
      : this.extremeWrong.drawMany(danmakuCount);
    const centerText = isTimeout
      ? this.extremeCenterTimeout.draw()
      : this.extremeCenterWrong.draw();
    const badge =
      reason === 'preview'
        ? '💀 往死里压力试压中'
        : isTimeout
          ? `💀 2秒超时催命 · 破防 ×${this.tiltCount}`
          : reason === 'extreme-mistake'
            ? `💀 老错题暴毙 · 破防 ×${this.tiltCount}`
            : `💀 选错即爆 · 破防 ×${this.tiltCount}`;

    return {
      seq: this.seq,
      level: 3,
      reason,
      badge,
      headline: danmaku[0] ?? centerText,
      centerText,
      danmaku,
      streak,
      tiltCount: this.tiltCount,
      shake: 'extreme',
      pulse: true,
      timestamp: Date.now(),
    };
  }
}
