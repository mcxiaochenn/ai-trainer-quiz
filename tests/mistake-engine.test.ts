import { describe, expect, it } from 'vitest';
import {
  addMistakeManual,
  archiveMistakeManual,
  deleteMistakeManual,
  recordMistakeCorrect,
  recordMistakeWrong,
  restoreMistakeManual,
  updateMistakeNote,
} from '../src/lib/mistake-engine';
import { migrateLegacySave } from '../src/lib/save-migration';
import type { MistakeRecord } from '../src/lib/types';

describe('错题永久沉淀与归档状态机', () => {
  it('答错进入 active，连续答对达标后自动转为 archived 永久留存（绝不删除）', () => {
    const r0 = recordMistakeWrong(undefined, 's-137', 'D', 'practice', 1000);
    expect(r0.status).toBe('active');
    expect(r0.wrongCount).toBe(1);
    expect(r0.lastWrongAnswer).toBe('D');

    // 阈值 = 2：第 1 次答对保持 active
    const step1 = recordMistakeCorrect(r0, 2, 2000);
    expect(step1.autoArchived).toBe(false);
    expect(step1.record.status).toBe('active');
    expect(step1.record.consecutiveCorrect).toBe(1);
    expect(step1.record.reviewCorrectCount).toBe(1);

    // 第 2 次连对：自动归档沉淀（record 仍存在且 status=archived）
    const step2 = recordMistakeCorrect(step1.record, 2, 3000);
    expect(step2.autoArchived).toBe(true);
    expect(step2.record.status).toBe('archived');
    expect(step2.record.archivedAt).toBe(3000);

    // 在归档库抽查答对：保持 archived 永久沉淀
    const step3 = recordMistakeCorrect(step2.record, 2, 4000);
    expect(step3.autoArchived).toBe(false);
    expect(step3.record.status).toBe('archived');
    expect(step3.record.reviewCorrectCount).toBe(3);
  });

  it('阈值设为 0（仅手动归档）时，无论连对多少次都保持 active 直到手动归档', () => {
    let rec = recordMistakeWrong(undefined, 'j-10', true, 'exam', 1000);
    for (let i = 0; i < 5; i++) {
      const out = recordMistakeCorrect(rec, 0, 2000 + i * 100);
      expect(out.autoArchived).toBe(false);
      expect(out.record.status).toBe('active');
      rec = out.record;
    }
    const archived = archiveMistakeManual(rec, 9000);
    expect(archived.status).toBe('archived');
    expect(archived.archivedAt).toBe(9000);
  });

  it('已归档错题再次答错时自动回流 active 并递增 relapseCount', () => {
    const r0 = recordMistakeWrong(undefined, 'm-41', ['A', 'B', 'C'], 'practice', 1000);
    const archived = archiveMistakeManual(r0, 2000);
    expect(archived.status).toBe('archived');
    expect(archived.relapseCount).toBe(0);

    const relapsed = recordMistakeWrong(archived, 'm-41', ['A'], 'exam', 3000);
    expect(relapsed.status).toBe('active');
    expect(relapsed.relapseCount).toBe(1);
    expect(relapsed.wrongCount).toBe(2);
    expect(relapsed.consecutiveCorrect).toBe(0);
    expect(relapsed.archivedAt).toBeNull();
    expect(relapsed.sources).toEqual(['practice', 'exam']);
  });

  it('支持手动加入、移回待攻克、写笔记，且仅显式手动删除才会物理移除', () => {
    const manual = addMistakeManual(undefined, 's-1', 1000);
    expect(manual.status).toBe('active');
    const noted = updateMistakeNote(manual, '混淆狭义与广义职业道德');
    expect(noted.note).toBe('混淆狭义与广义职业道德');

    const archived = archiveMistakeManual(noted, 2000);
    const restored = restoreMistakeManual(archived, 3000);
    expect(restored.status).toBe('active');
    expect(restored.note).toBe('混淆狭义与广义职业道德');

    const map: Record<string, MistakeRecord> = { 's-1': restored };
    const afterDelete = deleteMistakeManual(map, 's-1');
    expect(afterDelete['s-1']).toBeUndefined();
  });

  it('兼容迁移原版 HTML 导出的 ai3-save JSON 并把模拟卷错题去重映射到统一 ID', () => {
    const migrated = migrateLegacySave({
      bankAnswered: { s_136: 'B', j_0: true },
      bankStats: { s_136: { attempts: 2, correct: 1 } },
      wrong: [
        {
          key: 'exam_17000000_59',
          type: 's',
          q: '数据白化处理的主要目的是（ ）。',
          userAns: 'D',
          count: 2,
          correctStreak: 1,
          ts: 1700000000,
        },
        {
          key: 's_136',
          type: 's',
          q: '数据白化处理的主要目的是(    )。',
          userAns: 'A',
          count: 1,
          ts: 1700000500,
        },
      ],
    });

    expect(migrated.practice['s-137']?.attempts).toBe(2);
    expect(migrated.practice['j-1']?.lastCorrect).toBe(true);
    // 两条原版错题（来自 exam 与 bank）应自动去重合并为同一条 s-137
    expect(Object.keys(migrated.mistakes)).toEqual(['s-137']);
    expect(migrated.mistakes['s-137'].wrongCount).toBe(3);
    expect(migrated.mistakes['s-137'].status).toBe('active');
  });
});
