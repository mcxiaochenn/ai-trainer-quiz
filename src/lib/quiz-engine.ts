import type {
  AnswerValue,
  ExamUnitBreakdown,
  Question,
  QuestionType,
} from './types';
import { UNIT_BY_ID } from '../data/units';

export function checkAnswer(question: Question, userAnswer: AnswerValue | undefined): boolean {
  if (userAnswer === undefined) return false;
  if (question.type === 'j') {
    return userAnswer === question.answer;
  }
  if (question.type === 'm') {
    if (!Array.isArray(userAnswer) || !Array.isArray(question.answer)) return false;
    const u = [...new Set(userAnswer)].sort().join(',');
    const a = [...question.answer].sort().join(',');
    return u === a;
  }
  return userAnswer === question.answer;
}

export function formatAnswer(question: Question): string {
  if (question.type === 'j') {
    return question.answer ? '✓ 正确' : '✗ 错误';
  }
  if (Array.isArray(question.answer)) {
    return question.answer.join('、');
  }
  return String(question.answer);
}

export function formatUserAnswer(type: QuestionType, ans: AnswerValue | null | undefined): string {
  if (ans === null || ans === undefined) return '未作答';
  if (type === 'j') return ans ? '✓ 正确' : '✗ 错误';
  if (Array.isArray(ans)) return ans.length ? [...ans].sort().join('、') : '未作答';
  return String(ans);
}

export function getTypeLabel(type: QuestionType): string {
  if (type === 'j') return '判断题';
  if (type === 's') return '单选题';
  return '多选题';
}

export function getTypeShort(type: QuestionType): string {
  if (type === 'j') return '判断';
  if (type === 's') return '单选';
  return '多选';
}

export function getQuestionPoint(type: QuestionType): number {
  return type === 'm' ? 1.0 : 0.5;
}

export function calcExamScore(
  questions: Question[],
  answers: Record<string, AnswerValue>,
): {
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  unanswered: number;
  unitBreakdown: ExamUnitBreakdown[];
} {
  let score = 0;
  let maxScore = 0;
  let correct = 0;
  let wrong = 0;
  let unanswered = 0;

  const byUnit = new Map<number, ExamUnitBreakdown>();

  for (const q of questions) {
    const pts = getQuestionPoint(q.type);
    maxScore += pts;
    const entry = byUnit.get(q.unitId) ?? {
      unitId: q.unitId,
      total: 0,
      correct: 0,
      wrong: 0,
      unanswered: 0,
    };
    entry.total += 1;

    const ua = answers[q.id];
    if (ua === undefined) {
      unanswered += 1;
      entry.unanswered += 1;
    } else if (checkAnswer(q, ua)) {
      correct += 1;
      score += pts;
      entry.correct += 1;
    } else {
      wrong += 1;
      entry.wrong += 1;
    }
    byUnit.set(q.unitId, entry);
  }

  return {
    score: Number(score.toFixed(1)),
    maxScore: Number(maxScore.toFixed(1)),
    correct,
    wrong,
    unanswered,
    unitBreakdown: [...byUnit.values()].sort((a, b) => a.unitId - b.unitId),
  };
}

export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 分层随机组卷：默认 40 判断 + 140 单选 + 10 多选，按 20 单元尽量均衡分布 */
export function generateStratifiedExam(
  allQuestions: Question[],
  counts: { j: number; s: number; m: number } = { j: 40, s: 140, m: 10 },
  filterFn?: (q: Question) => boolean,
  rng: () => number = Math.random,
): Question[] {
  const pool = filterFn ? allQuestions.filter(filterFn) : allQuestions;
  const pickByType = (type: QuestionType, target: number): Question[] => {
    const typed = pool.filter((q) => q.type === type);
    if (target <= 0 || typed.length === 0) return [];
    if (typed.length <= target) return shuffle(typed, rng);

    const groups = new Map<number, Question[]>();
    for (const q of typed) {
      const list = groups.get(q.unitId) ?? [];
      list.push(q);
      groups.set(q.unitId, list);
    }
    for (const [uid, list] of groups.entries()) {
      groups.set(uid, shuffle(list, rng));
    }

    const picked: Question[] = [];
    const unitIds = shuffle([...groups.keys()], rng);
    let idx = 0;
    while (picked.length < target) {
      let progressed = false;
      for (const uid of unitIds) {
        if (picked.length >= target) break;
        const bucket = groups.get(uid);
        if (bucket && bucket.length > 0) {
          picked.push(bucket.pop()!);
          progressed = true;
        }
      }
      idx++;
      if (!progressed || idx > 500) break;
    }
    return shuffle(picked, rng);
  };

  return [
    ...pickByType('j', counts.j),
    ...pickByType('s', counts.s),
    ...pickByType('m', counts.m),
  ];
}

export function tokenizeSearch(query: string): string[] {
  return query
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

export function matchesSearch(question: Question, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const unit = UNIT_BY_ID[question.unitId];
  const optionText = question.options
    ? Object.entries(question.options)
        .map(([k, v]) => `${k} ${v}`)
        .join(' ')
    : '';
  const haystack = [
    question.id,
    `#${question.num}`,
    question.examRef ?? '',
    unit ? `${unit.code} ${unit.title}` : '',
    question.stem,
    optionText,
    question.errata?.reason ?? '',
  ]
    .join(' ')
    .normalize('NFKC')
    .toLowerCase();

  return terms.every((t) => haystack.includes(t));
}

export interface TextSegment {
  text: string;
  hit: boolean;
}

export function highlightSegments(text: string, terms: string[]): TextSegment[] {
  if (!terms.length || !text) return [{ text, hit: false }];
  const escaped = terms
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return [{ text, hit: false }];

  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  const segs: TextSegment[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i]) continue;
    segs.push({ text: parts[i], hit: i % 2 === 1 });
  }
  return segs;
}

export function normalizeStem(text: string): string {
  return text
    .replace(/[（(]\s*[)）]/g, '()')
    .replace(/\s+/g, '')
    .replace('的的总和', '的总和');
}

export interface NextIndexResult {
  index: number;
  wrapped: boolean;
  allAnswered: boolean;
}

/** 根据 skipAnswered 决定下一题位置；开启跳过时优先向后找未答，再环绕检查前面漏题 */
export function findNextQuestionIndex(
  ids: string[],
  currentIdx: number,
  isAnswered: (id: string) => boolean,
  skipAnswered: boolean,
): NextIndexResult {
  const len = ids.length;
  if (len === 0) {
    return { index: -1, wrapped: false, allAnswered: true };
  }

  if (!skipAnswered) {
    const next = currentIdx + 1;
    if (next < len) {
      return { index: next, wrapped: false, allAnswered: false };
    }
    return { index: -1, wrapped: false, allAnswered: false };
  }

  for (let i = currentIdx + 1; i < len; i++) {
    if (!isAnswered(ids[i])) {
      return { index: i, wrapped: false, allAnswered: false };
    }
  }

  for (let i = 0; i < currentIdx; i++) {
    if (!isAnswered(ids[i])) {
      return { index: i, wrapped: true, allAnswered: false };
    }
  }

  const allDone = currentIdx >= 0 && currentIdx < len ? isAnswered(ids[currentIdx]) : true;
  return { index: -1, wrapped: false, allAnswered: allDone };
}

/** 切换单元或筛选时的初始落点：开启跳过已作答时停在第一道未作答，若全答完则停在 0 */
export function findInitialQuestionIndex(
  ids: string[],
  isAnswered: (id: string) => boolean,
  skipAnswered: boolean,
): number {
  if (ids.length === 0 || !skipAnswered) return 0;
  const first = ids.findIndex((id) => !isAnswered(id));
  return first >= 0 ? first : 0;
}
