import { describe, expect, it } from 'vitest';
import { BANK, OFFICIAL_EXAM_IDS, QUESTIONS, QUESTION_BY_ID } from '../src/lib/bank';
import {
  calcExamScore,
  checkAnswer,
  findInitialQuestionIndex,
  findNextQuestionIndex,
  generateStratifiedExam,
  highlightSegments,
  matchesSearch,
  tokenizeSearch,
} from '../src/lib/quiz-engine';

describe('统一权威题库完整性（含 24 处勘误验证）', () => {
  it('包含完整 900 题、190 道官方模拟卷引用且全部 ID 有效', () => {
    expect(BANK.counts.total).toBe(900);
    expect(QUESTIONS).toHaveLength(900);
    expect(OFFICIAL_EXAM_IDS).toHaveLength(190);
    expect(new Set(OFFICIAL_EXAM_IDS).size).toBe(190);
    for (const id of OFFICIAL_EXAM_IDS) {
      expect(QUESTION_BY_ID[id]).toBeDefined();
    }
  });

  it('所有单选/多选选项非空且答案键有效（修复原 es#128 空选项 bug）', () => {
    const s233 = QUESTION_BY_ID['s-233'];
    expect(s233.options?.D).toBe('通过数据分析工具验证数据');
    expect(s233.answer).toBe('D');
    expect(s233.errata?.examRef).toBe('es#128');

    const s239 = QUESTION_BY_ID['s-239'];
    expect(s239.answer).toBe('B');
    expect(s239.options?.B).toBe('实用性');

    const s137 = QUESTION_BY_ID['s-137'];
    expect(s137.answer).toBe('B');
    expect(s137.options?.B).toBe('减少数据的冗余');

    const errataCount = QUESTIONS.filter((q) => q.errata).length;
    expect(errataCount).toBe(24);

    for (const q of QUESTIONS) {
      expect(q.stem.length).toBeGreaterThan(3);
      if (q.type === 's') {
        expect(q.options).toBeDefined();
        expect(q.options?.[String(q.answer)]?.trim().length).toBeGreaterThan(0);
      } else if (q.type === 'm') {
        expect(Array.isArray(q.answer)).toBe(true);
        for (const a of q.answer as string[]) {
          expect(q.options?.[a]?.trim().length).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('判题、计分、搜索与分层抽卷引擎', () => {
  it('正确判定判断/单选/多选答案（多选忽略顺序与重复）', () => {
    expect(checkAnswer(QUESTION_BY_ID['j-1'], true)).toBe(true);
    expect(checkAnswer(QUESTION_BY_ID['j-1'], false)).toBe(false);
    expect(checkAnswer(QUESTION_BY_ID['s-1'], 'C')).toBe(true);
    expect(checkAnswer(QUESTION_BY_ID['m-1'], ['C', 'A', 'B'])).toBe(true);
    expect(checkAnswer(QUESTION_BY_ID['m-1'], ['A', 'B'])).toBe(false);
  });

  it('官方模拟试卷满分为 100 分（40*0.5 + 140*0.5 + 10*1）', () => {
    const qs = OFFICIAL_EXAM_IDS.map((id) => QUESTION_BY_ID[id]);
    const allRight = Object.fromEntries(qs.map((q) => [q.id, q.answer]));
    const full = calcExamScore(qs, allRight);
    expect(full.maxScore).toBe(100);
    expect(full.score).toBe(100);
    expect(full.correct).toBe(190);
    expect(full.wrong).toBe(0);
    expect(full.unanswered).toBe(0);
    expect(full.unitBreakdown).toHaveLength(20);
  });

  it('多词 AND 搜索与高亮切片准确命中题干/选项/题号', () => {
    const terms = tokenizeSearch('白化 冗余');
    const hits = QUESTIONS.filter((q) => matchesSearch(q, terms));
    expect(hits.some((q) => q.id === 's-137')).toBe(true);

    const byRef = QUESTIONS.filter((q) => matchesSearch(q, tokenizeSearch('es#59')));
    expect(byRef.map((q) => q.id)).toEqual(['s-137']);

    const segs = highlightSegments('数据白化处理用于减少冗余', terms);
    expect(segs.filter((s) => s.hit).map((s) => s.text)).toEqual(['白化', '冗余']);
  });

  it('分层随机组卷覆盖全部 20 单元并满足精确题量', () => {
    const exam = generateStratifiedExam(QUESTIONS, { j: 40, s: 140, m: 10 });
    expect(exam).toHaveLength(190);
    expect(exam.filter((q) => q.type === 'j')).toHaveLength(40);
    expect(exam.filter((q) => q.type === 's')).toHaveLength(140);
    expect(exam.filter((q) => q.type === 'm')).toHaveLength(10);
    const coveredUnits = new Set(exam.map((q) => q.unitId));
    expect(coveredUnits.size).toBe(20);
  });

  it('跳过已作答导航支持顺序推进、跳过连续已答题、环绕查漏与全答完判定', () => {
    const ids = ['q1', 'q2', 'q3', 'q4', 'q5'];
    const answered = new Set(['q1', 'q2', 'q4']);
    const isAnswered = (id: string) => answered.has(id);

    // 初始定位：关闭跳过停在 0，开启跳过落到第一道未答 q3 (index 2)
    expect(findInitialQuestionIndex(ids, isAnswered, false)).toBe(0);
    expect(findInitialQuestionIndex(ids, isAnswered, true)).toBe(2);

    // 关闭跳过：顺序递增
    expect(findNextQuestionIndex(ids, 0, isAnswered, false)).toEqual({
      index: 1,
      wrapped: false,
      allAnswered: false,
    });
    expect(findNextQuestionIndex(ids, 4, isAnswered, false)).toEqual({
      index: -1,
      wrapped: false,
      allAnswered: false,
    });

    // 开启跳过：在 q3(2) 之后跳过已答 q4(3) 直达 q5(4)
    expect(findNextQuestionIndex(ids, 2, isAnswered, true)).toEqual({
      index: 4,
      wrapped: false,
      allAnswered: false,
    });

    // 在末尾 q5(4) 之后环绕回到前半段漏答 q3(2)
    expect(findNextQuestionIndex(ids, 4, isAnswered, true)).toEqual({
      index: 2,
      wrapped: true,
      allAnswered: false,
    });

    // 全部已答完时返回 allAnswered: true
    const allDone = () => true;
    expect(findInitialQuestionIndex(ids, allDone, true)).toBe(0);
    expect(findNextQuestionIndex(ids, 2, allDone, true)).toEqual({
      index: -1,
      wrapped: false,
      allAnswered: true,
    });
  });
});
