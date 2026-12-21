import type {
  AnswerValue,
  MistakeRecord,
  MistakeSource,
} from './types';

/**
 * 错题沉淀库纯状态机：
 * 1. 答错时加入 active（若此前已 archived，则自动回流 active 并累加 relapseCount）。
 * 2. 答对时【永不自动删除】：
 *    - 仅累加 reviewCorrectCount 与 consecutiveCorrect；
 *    - 若 threshold > 0 且 consecutiveCorrect >= threshold，自动转为 archived（永久沉淀归档）；
 *    - 若已在 archived 中复查答对，保持 archived 状态不变。
 * 3. 手动操作：支持手动归档、从归档移回待攻克、编辑错因笔记。
 * 4. 物理删除：仅当显式调用 deleteMistakeManual 才会移除记录。
 */

export function recordMistakeWrong(
  existing: MistakeRecord | undefined,
  questionId: string,
  wrongAnswer: AnswerValue | null,
  source: MistakeSource,
  now: number = Date.now(),
): MistakeRecord {
  if (!existing) {
    return {
      questionId,
      status: 'active',
      wrongCount: 1,
      reviewCorrectCount: 0,
      consecutiveCorrect: 0,
      relapseCount: 0,
      lastWrongAnswer: wrongAnswer,
      sources: [source],
      note: '',
      firstWrongAt: now,
      lastWrongAt: now,
      lastReviewAt: now,
      archivedAt: null,
    };
  }

  const wasArchived = existing.status === 'archived';
  const sources = existing.sources.includes(source)
    ? existing.sources
    : [...existing.sources, source];

  return {
    ...existing,
    status: 'active',
    wrongCount: existing.wrongCount + 1,
    consecutiveCorrect: 0,
    relapseCount: wasArchived ? existing.relapseCount + 1 : existing.relapseCount,
    lastWrongAnswer: wrongAnswer ?? existing.lastWrongAnswer,
    sources,
    lastWrongAt: now,
    lastReviewAt: now,
    archivedAt: null,
  };
}

export function addMistakeManual(
  existing: MistakeRecord | undefined,
  questionId: string,
  now: number = Date.now(),
): MistakeRecord {
  if (!existing) {
    return {
      questionId,
      status: 'active',
      wrongCount: 1,
      reviewCorrectCount: 0,
      consecutiveCorrect: 0,
      relapseCount: 0,
      lastWrongAnswer: null,
      sources: ['manual'],
      note: '',
      firstWrongAt: now,
      lastWrongAt: now,
      lastReviewAt: null,
      archivedAt: null,
    };
  }
  if (existing.status === 'active') return existing;
  return {
    ...existing,
    status: 'active',
    consecutiveCorrect: 0,
    archivedAt: null,
    sources: existing.sources.includes('manual')
      ? existing.sources
      : [...existing.sources, 'manual'],
  };
}

export interface MistakeCorrectOutcome {
  record: MistakeRecord;
  autoArchived: boolean;
}

export function recordMistakeCorrect(
  existing: MistakeRecord,
  autoArchiveThreshold: number,
  now: number = Date.now(),
): MistakeCorrectOutcome {
  const nextConsecutive = existing.consecutiveCorrect + 1;
  const nextReviewCorrect = existing.reviewCorrectCount + 1;

  if (existing.status === 'archived') {
    return {
      record: {
        ...existing,
        reviewCorrectCount: nextReviewCorrect,
        consecutiveCorrect: nextConsecutive,
        lastReviewAt: now,
      },
      autoArchived: false,
    };
  }

  const shouldArchive = autoArchiveThreshold > 0 && nextConsecutive >= autoArchiveThreshold;

  return {
    record: {
      ...existing,
      status: shouldArchive ? 'archived' : 'active',
      reviewCorrectCount: nextReviewCorrect,
      consecutiveCorrect: nextConsecutive,
      lastReviewAt: now,
      archivedAt: shouldArchive ? now : existing.archivedAt,
    },
    autoArchived: shouldArchive,
  };
}

export function archiveMistakeManual(
  existing: MistakeRecord,
  now: number = Date.now(),
): MistakeRecord {
  if (existing.status === 'archived') return existing;
  return {
    ...existing,
    status: 'archived',
    archivedAt: now,
    lastReviewAt: now,
  };
}

export function restoreMistakeManual(
  existing: MistakeRecord,
  now: number = Date.now(),
): MistakeRecord {
  return {
    ...existing,
    status: 'active',
    consecutiveCorrect: 0,
    archivedAt: null,
    lastReviewAt: now,
  };
}

export function updateMistakeNote(
  existing: MistakeRecord,
  note: string,
): MistakeRecord {
  return {
    ...existing,
    note,
  };
}

export function deleteMistakeManual(
  mistakes: Record<string, MistakeRecord>,
  questionId: string,
): Record<string, MistakeRecord> {
  if (!(questionId in mistakes)) return mistakes;
  const copy = { ...mistakes };
  delete copy[questionId];
  return copy;
}
