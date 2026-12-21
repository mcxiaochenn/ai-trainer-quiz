import { QUESTIONS, QUESTION_BY_ID } from './bank';
import { checkAnswer, normalizeStem } from './quiz-engine';
import type {
  AnswerValue,
  ExamDraft,
  ExamRecord,
  PersistedState,
  PressureLevel,
  UserPreferences,
} from './types';

export const DEFAULT_PREFS: UserPreferences = {
  theme: 'system',
  autoArchiveThreshold: 2,
  autoNextOnCorrect: false,
  autoNextDelayMs: 650,
  practiceViewMode: 'focus',
  skipAnswered: false,
  shortcutsEnabled: true,
  pressureLevel: 0,
  pressureSoundEnabled: true,
};

function sanitizePressureLevel(raw: unknown): PressureLevel {
  return raw === 1 || raw === 2 || raw === 3 ? raw : 0;
}

export function createEmptyState(): PersistedState {
  return {
    version: 2,
    practice: {},
    mistakes: {},
    bookmarks: {},
    notes: {},
    examHistory: [],
    examDraft: null,
    prefs: { ...DEFAULT_PREFS },
  };
}

/** 将原版 HTML 导出的 ai3-save-*.json 转换为 v2 结构（含题干匹配映射与错题永久保留） */
export function migrateLegacySave(
  raw: Record<string, unknown>,
  now: number = Date.now(),
): PersistedState {
  const next = createEmptyState();

  const stemMap = new Map<string, string>();
  for (const q of QUESTIONS) {
    stemMap.set(`${q.type}:${normalizeStem(q.stem)}`, q.id);
  }

  const legacyAnswered = (raw.bankAnswered ?? {}) as Record<string, AnswerValue>;
  const legacyStats = (raw.bankStats ?? {}) as Record<
    string,
    { attempts?: number; correct?: number }
  >;

  for (const [k, ans] of Object.entries(legacyAnswered)) {
    const [type, idxStr] = k.split('_');
    const idx = Number(idxStr);
    if (!['j', 's', 'm'].includes(type) || !Number.isFinite(idx)) continue;
    const qid = `${type}-${idx + 1}`;
    const q = QUESTION_BY_ID[qid];
    if (!q) continue;
    const st = legacyStats[k];
    const ok = checkAnswer(q, ans);
    next.practice[qid] = {
      attempts: Math.max(1, Number(st?.attempts) || 1),
      correct: Math.max(ok ? 1 : 0, Number(st?.correct) || 0),
      lastAnswer: ans,
      lastCorrect: ok,
      lastAt: now,
    };
  }

  const legacyWrong = Array.isArray(raw.wrong) ? raw.wrong : [];
  for (const item of legacyWrong) {
    if (!item || typeof item !== 'object') continue;
    const w = item as Record<string, unknown>;
    const type = String(w.type ?? '');
    const stem = String(w.q ?? '');
    const qid = stemMap.get(`${type}:${normalizeStem(stem)}`);
    if (!qid) continue;
    const existing = next.mistakes[qid];
    const wrongCount = Math.max(1, Number(w.count) || 1);
    const reviewCorrectCount = Math.max(0, Number(w.reviewCorrectCount) || 0);
    const consecutiveCorrect = Math.max(0, Number(w.correctStreak) || 0);
    const ts = Number(w.ts) || now;
    if (!existing) {
      next.mistakes[qid] = {
        questionId: qid,
        status: 'active',
        wrongCount,
        reviewCorrectCount,
        consecutiveCorrect,
        relapseCount: 0,
        lastWrongAnswer: (w.userAns as AnswerValue) ?? null,
        sources: [String(w.key ?? '').startsWith('exam_') ? 'exam' : 'practice'],
        note: '',
        firstWrongAt: ts,
        lastWrongAt: ts,
        lastReviewAt: Number(w.lastReviewTs) || ts,
        archivedAt: null,
      };
    } else {
      existing.wrongCount += wrongCount;
      existing.reviewCorrectCount += reviewCorrectCount;
      existing.lastWrongAt = Math.max(existing.lastWrongAt, ts);
    }
  }

  return next;
}

export function normalizeLoadedState(raw: unknown): PersistedState {
  if (!raw || typeof raw !== 'object') return createEmptyState();
  const obj = raw as Record<string, unknown>;

  if (obj.version !== 2 && ('bankAnswered' in obj || 'wrong' in obj)) {
    return migrateLegacySave(obj);
  }

  const base = createEmptyState();
  if (obj.practice && typeof obj.practice === 'object') {
    base.practice = obj.practice as PersistedState['practice'];
  }
  if (obj.mistakes && typeof obj.mistakes === 'object') {
    base.mistakes = obj.mistakes as PersistedState['mistakes'];
  }
  if (obj.bookmarks && typeof obj.bookmarks === 'object') {
    base.bookmarks = obj.bookmarks as PersistedState['bookmarks'];
  }
  if (obj.notes && typeof obj.notes === 'object') {
    base.notes = obj.notes as PersistedState['notes'];
  }
  if (Array.isArray(obj.examHistory)) {
    base.examHistory = obj.examHistory as ExamRecord[];
  }
  if (obj.examDraft && typeof obj.examDraft === 'object') {
    base.examDraft = obj.examDraft as ExamDraft;
  }
  if (obj.prefs && typeof obj.prefs === 'object') {
    const incoming = obj.prefs as Partial<UserPreferences>;
    base.prefs = {
      ...DEFAULT_PREFS,
      ...incoming,
      pressureLevel: sanitizePressureLevel(incoming.pressureLevel),
      shortcutsEnabled:
        typeof incoming.shortcutsEnabled === 'boolean'
          ? incoming.shortcutsEnabled
          : DEFAULT_PREFS.shortcutsEnabled,
      pressureSoundEnabled:
        typeof incoming.pressureSoundEnabled === 'boolean'
          ? incoming.pressureSoundEnabled
          : DEFAULT_PREFS.pressureSoundEnabled,
    };
  }
  return base;
}
