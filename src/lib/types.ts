export type QuestionType = 'j' | 's' | 'm';

export type AnswerValue = boolean | string | string[];

export interface ErrataInfo {
  examRef: string;
  bankOriginal: string;
  examOriginal: string;
  reason: string;
}

export interface Question {
  id: string;
  num: number;
  type: QuestionType;
  unitId: number;
  stem: string;
  options?: Record<string, string>;
  answer: AnswerValue;
  examRef?: string;
  errata?: ErrataInfo;
}

export interface QuestionBankDataset {
  schemaVersion: number;
  source: string;
  errataVersion: string;
  counts: {
    total: number;
    j: number;
    s: number;
    m: number;
    officialExam: number;
    errataFixed: number;
  };
  officialExamIds: string[];
  questions: Question[];
}

export interface PracticeStat {
  attempts: number;
  correct: number;
  lastAnswer: AnswerValue;
  lastCorrect: boolean;
  lastAt: number;
}

export type MistakeStatus = 'active' | 'archived';
export type MistakeSource = 'practice' | 'exam' | 'manual';

export interface MistakeRecord {
  questionId: string;
  status: MistakeStatus;
  wrongCount: number;
  reviewCorrectCount: number;
  consecutiveCorrect: number;
  relapseCount: number;
  lastWrongAnswer: AnswerValue | null;
  sources: MistakeSource[];
  note: string;
  firstWrongAt: number;
  lastWrongAt: number;
  lastReviewAt: number | null;
  archivedAt: number | null;
}

export interface ExamUnitBreakdown {
  unitId: number;
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
}

export interface ExamRecord {
  id: string;
  mode: 'official' | 'random' | 'custom';
  label: string;
  ts: number;
  durationSec: number;
  usedSec: number;
  score: number;
  maxScore: number;
  passScore: number;
  correct: number;
  wrong: number;
  unanswered: number;
  questionIds: string[];
  answers: Record<string, AnswerValue>;
  marked: Record<string, boolean>;
  unitBreakdown: ExamUnitBreakdown[];
}

export interface ExamDraft {
  id: string;
  mode: 'official' | 'random' | 'custom';
  label: string;
  startedAt: number;
  durationSec: number;
  remainingSec: number;
  questionIds: string[];
  answers: Record<string, AnswerValue>;
  marked: Record<string, boolean>;
  currentIdx: number;
}

export type PressureLevel = 0 | 1 | 2 | 3;

export interface UserPreferences {
  theme: 'system' | 'light' | 'dark';
  autoArchiveThreshold: number; // 0 = 仅手动归档；1/2/3 = 错题重练连续答对 N 次自动转为已归档沉淀（永不自动删除）
  autoNextOnCorrect: boolean;
  autoNextDelayMs: number;
  practiceViewMode: 'focus' | 'list';
  skipAnswered: boolean; // 刷题时跳过已作答题目
  shortcutsEnabled: boolean; // 全局答题键盘快捷键总开关
  pressureLevel: PressureLevel; // 0 关闭 / 1 轻度 / 2 重度 / 3 往死里
  pressureSoundEnabled: boolean; // 压力模式 Web Audio 合成音效开关
}

export interface PersistedState {
  version: 2;
  practice: Record<string, PracticeStat>;
  mistakes: Record<string, MistakeRecord>;
  bookmarks: Record<string, number>;
  notes: Record<string, string>;
  examHistory: ExamRecord[];
  examDraft: ExamDraft | null;
  prefs: UserPreferences;
}

export type NavTab = 'overview' | 'practice' | 'browse' | 'exam' | 'mistakes' | 'settings';
