import { QUESTIONS, QUESTION_BY_ID } from './bank';
import {
  addMistakeManual,
  archiveMistakeManual,
  deleteMistakeManual,
  recordMistakeCorrect,
  recordMistakeWrong,
  restoreMistakeManual,
  updateMistakeNote,
} from './mistake-engine';
import { playPressureSound } from './pressure-audio';
import { PressureEngine, type PressureDispatch } from './pressure-engine';
import { checkAnswer } from './quiz-engine';
import { createEmptyState, normalizeLoadedState } from './save-migration';
import type {
  AnswerValue,
  ExamDraft,
  ExamRecord,
  NavTab,
  PersistedState,
  PressureLevel,
  UserPreferences,
} from './types';

const STORAGE_KEY = 'dusk_ai3_state_v2';
const THEME_KEY = 'dusk_ai3_theme';

export interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warn' | 'error';
}

class QuizAppStore {
  data = $state<PersistedState>(createEmptyState());
  activeTab = $state<NavTab>('overview');
  commandOpen = $state(false);
  toasts = $state<ToastItem[]>([]);

  // 跨面板跳转上下文（如从仪表盘点单元直接跳刷题，或从 Ctrl+K 跳阅览）
  practiceFocusUnit = $state<number | 'all'>('all');
  browseJumpQuery = $state<string>('');
  browseJumpUnit = $state<number | 'all'>('all');
  hydrated = $state(false);

  // 压力模式运行时状态（不持久化，随页面会话重置）
  pressureEvent = $state<PressureDispatch | null>(null);
  pressureTiltCount = $state(0);
  pressureShakeClass = $state<'none' | 'heavy' | 'extreme'>('none');

  private toastSeq = 0;
  private pressureEngine = new PressureEngine();
  private shakeTimer: ReturnType<typeof setTimeout> | null = null;

  hydrate() {
    if (this.hydrated || typeof window === 'undefined') return;
    this.hydrated = true;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        this.data = normalizeLoadedState(JSON.parse(raw));
      } else {
        const themePref = localStorage.getItem(THEME_KEY) as UserPreferences['theme'] | null;
        if (themePref && ['system', 'light', 'dark'].includes(themePref)) {
          this.data.prefs.theme = themePref;
        }
      }
    } catch {
      this.data = createEmptyState();
    }
    this.applyTheme(this.data.prefs.theme);

    // 响应系统暗色切换
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => {
      if (this.data.prefs.theme === 'system') {
        this.applyTheme('system');
      }
    });
  }

  private persist() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      localStorage.setItem(THEME_KEY, this.data.prefs.theme);
    } catch {
      // ignore quota errors
    }
  }

  notify(message: string, tone: ToastItem['tone'] = 'info') {
    const id = ++this.toastSeq;
    this.toasts = [...this.toasts.slice(-2), { id, message, tone }];
    setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
    }, 3200);
  }

  applyTheme(pref: UserPreferences['theme']) {
    if (typeof document === 'undefined') return;
    const isDark =
      pref === 'dark' ||
      (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    document.documentElement.dataset.themePref = pref;
  }

  setTheme(pref: UserPreferences['theme']) {
    this.data.prefs.theme = pref;
    this.applyTheme(pref);
    this.persist();
  }

  updatePrefs(patch: Partial<UserPreferences>) {
    const prevLevel = this.data.prefs.pressureLevel;
    this.data.prefs = { ...this.data.prefs, ...patch };
    if (patch.theme) this.applyTheme(patch.theme);
    if (patch.pressureLevel !== undefined && patch.pressureLevel !== prevLevel) {
      this.resetPressureSession();
    }
    this.persist();
  }

  setPressureLevel(level: PressureLevel) {
    this.updatePrefs({ pressureLevel: level });
  }

  resetPressureSession() {
    this.pressureEngine.resetSession();
    this.pressureEvent = null;
    this.pressureTiltCount = 0;
    this.pressureShakeClass = 'none';
  }

  private emitPressure(dispatch: PressureDispatch | null) {
    if (!dispatch) return;
    this.pressureEvent = dispatch;
    this.pressureTiltCount = dispatch.tiltCount;

    if (this.data.prefs.pressureSoundEnabled) {
      playPressureSound(dispatch.level, dispatch.reason === 'extreme-timeout');
    }

    if (dispatch.shake !== 'none') {
      if (this.shakeTimer) clearTimeout(this.shakeTimer);
      this.pressureShakeClass = 'none';
      // 下一帧重加 class，确保连续触发时动画能够重新播放
      if (typeof requestAnimationFrame !== 'undefined') {
        requestAnimationFrame(() => {
          this.pressureShakeClass = dispatch.shake;
        });
      } else {
        this.pressureShakeClass = dispatch.shake;
      }
      this.shakeTimer = setTimeout(
        () => {
          this.pressureShakeClass = 'none';
          this.shakeTimer = null;
        },
        dispatch.shake === 'extreme' ? 420 : 300,
      );
    }
  }

  triggerPressureTimeout(elapsedMs: number) {
    const dispatch = this.pressureEngine.evaluateTimeout(
      this.data.prefs.pressureLevel,
      elapsedMs,
    );
    this.emitPressure(dispatch);
  }

  previewPressure(level: 1 | 2 | 3) {
    const dispatch = this.pressureEngine.preview(level);
    this.emitPressure(dispatch);
  }

  /** 智能刷题作答（答错入待攻克/复发回流；答对永不删除错题，只累加连对并在达标时归档沉淀） */
  submitPracticeAnswer(questionId: string, userAnswer: AnswerValue): {
    isCorrect: boolean;
    autoArchived: boolean;
  } {
    const q = QUESTION_BY_ID[questionId];
    if (!q) return { isCorrect: false, autoArchived: false };
    const isCorrect = checkAnswer(q, userAnswer);
    const now = Date.now();
    const prev = this.data.practice[questionId];

    this.data.practice = {
      ...this.data.practice,
      [questionId]: {
        attempts: (prev?.attempts ?? 0) + 1,
        correct: (prev?.correct ?? 0) + (isCorrect ? 1 : 0),
        lastAnswer: userAnswer,
        lastCorrect: isCorrect,
        lastAt: now,
      },
    };

    let autoArchived = false;
    const existingMistake = this.data.mistakes[questionId];
    const wasAlreadyMistake = Boolean(existingMistake);
    if (!isCorrect) {
      const wasArchived = existingMistake?.status === 'archived';
      this.data.mistakes = {
        ...this.data.mistakes,
        [questionId]: recordMistakeWrong(existingMistake, questionId, userAnswer, 'practice', now),
      };
      if (wasArchived) {
        this.notify('该题已从归档沉淀中复发，已自动移回「待攻克」', 'warn');
      }
    } else if (existingMistake) {
      const outcome = recordMistakeCorrect(
        existingMistake,
        this.data.prefs.autoArchiveThreshold,
        now,
      );
      this.data.mistakes = {
        ...this.data.mistakes,
        [questionId]: outcome.record,
      };
      autoArchived = outcome.autoArchived;
      if (autoArchived) {
        this.notify('连续答对达标！该错题已永久归档沉淀', 'success');
      }
    }

    this.persist();
    this.emitPressure(
      this.pressureEngine.evaluateAnswer({
        level: this.data.prefs.pressureLevel,
        context: 'practice',
        isCorrect,
        wasAlreadyMistake,
      }),
    );
    return { isCorrect, autoArchived };
  }

  /** 错题本专项练习作答 */
  submitMistakeReview(questionId: string, userAnswer: AnswerValue): {
    isCorrect: boolean;
    autoArchived: boolean;
    relapsed: boolean;
  } {
    const q = QUESTION_BY_ID[questionId];
    const existing = this.data.mistakes[questionId];
    if (!q || !existing) return { isCorrect: false, autoArchived: false, relapsed: false };
    const isCorrect = checkAnswer(q, userAnswer);
    const now = Date.now();

    if (isCorrect) {
      const outcome = recordMistakeCorrect(existing, this.data.prefs.autoArchiveThreshold, now);
      this.data.mistakes = {
        ...this.data.mistakes,
        [questionId]: outcome.record,
      };
      this.persist();
      if (outcome.autoArchived) {
        this.notify('已达标！题目已转入「已归档沉淀」永久保留', 'success');
      }
      this.emitPressure(
        this.pressureEngine.evaluateAnswer({
          level: this.data.prefs.pressureLevel,
          context: 'mistake',
          isCorrect: true,
          wasAlreadyMistake: true,
        }),
      );
      return { isCorrect: true, autoArchived: outcome.autoArchived, relapsed: false };
    }

    const relapsed = existing.status === 'archived';
    this.data.mistakes = {
      ...this.data.mistakes,
      [questionId]: recordMistakeWrong(existing, questionId, userAnswer, 'practice', now),
    };
    this.persist();
    if (relapsed) {
      this.notify('归档抽查答错，已回流「待攻克」重点复习', 'warn');
    }
    this.emitPressure(
      this.pressureEngine.evaluateAnswer({
        level: this.data.prefs.pressureLevel,
        context: 'mistake',
        isCorrect: false,
        wasAlreadyMistake: true,
      }),
    );
    return { isCorrect: false, autoArchived: false, relapsed };
  }

  addMistakeManually(questionId: string) {
    const existing = this.data.mistakes[questionId];
    this.data.mistakes = {
      ...this.data.mistakes,
      [questionId]: addMistakeManual(existing, questionId),
    };
    this.persist();
    this.notify('已加入错题本（待攻克）', 'info');
  }

  archiveMistake(questionId: string) {
    const existing = this.data.mistakes[questionId];
    if (!existing) return;
    this.data.mistakes = {
      ...this.data.mistakes,
      [questionId]: archiveMistakeManual(existing),
    };
    this.persist();
    this.notify('已归档沉淀，非手动删除将永久保留', 'success');
  }

  restoreMistake(questionId: string) {
    const existing = this.data.mistakes[questionId];
    if (!existing) return;
    this.data.mistakes = {
      ...this.data.mistakes,
      [questionId]: restoreMistakeManual(existing),
    };
    this.persist();
    this.notify('已移回「待攻克」队列', 'info');
  }

  deleteMistakePermanently(questionId: string) {
    this.data.mistakes = deleteMistakeManual(this.data.mistakes, questionId);
    this.persist();
    this.notify('已手动永久删除该条错题记录', 'warn');
  }

  setNote(questionId: string, note: string) {
    const trimmed = note.trim();
    const nextNotes = { ...this.data.notes };
    if (trimmed) nextNotes[questionId] = note;
    else delete nextNotes[questionId];
    this.data.notes = nextNotes;

    if (this.data.mistakes[questionId]) {
      this.data.mistakes = {
        ...this.data.mistakes,
        [questionId]: updateMistakeNote(this.data.mistakes[questionId], note),
      };
    }
    this.persist();
  }

  toggleBookmark(questionId: string) {
    const next = { ...this.data.bookmarks };
    if (next[questionId]) {
      delete next[questionId];
      this.notify('已取消收藏', 'info');
    } else {
      next[questionId] = Date.now();
      this.notify('已加入收藏夹', 'success');
    }
    this.data.bookmarks = next;
    this.persist();
  }

  saveExamDraft(draft: ExamDraft | null) {
    this.data.examDraft = draft;
    this.persist();
  }

  finalizeExam(record: ExamRecord, wrongItems: { questionId: string; answer: AnswerValue }[]) {
    const now = Date.now();
    const nextMistakes = { ...this.data.mistakes };
    for (const item of wrongItems) {
      nextMistakes[item.questionId] = recordMistakeWrong(
        nextMistakes[item.questionId],
        item.questionId,
        item.answer,
        'exam',
        now,
      );
    }
    this.data.mistakes = nextMistakes;
    this.data.examHistory = [record, ...this.data.examHistory].slice(0, 30);
    this.data.examDraft = null;
    this.persist();
  }

  deleteExamRecord(id: string) {
    this.data.examHistory = this.data.examHistory.filter((r) => r.id !== id);
    this.persist();
    this.notify('已删除该条考试记录', 'info');
  }

  resetPracticeUnit(unitId: number | 'all') {
    if (unitId === 'all') {
      this.data.practice = {};
    } else {
      const next = { ...this.data.practice };
      for (const q of QUESTIONS) {
        if (q.unitId === unitId) delete next[q.id];
      }
      this.data.practice = next;
    }
    this.persist();
    this.notify('已清空指定刷题进度（错题沉淀库与考试记录不受影响）', 'info');
  }

  exportJson(): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'dusklight-ai3-quiz',
        ...this.data,
      },
      null,
      2,
    );
  }

  importJson(rawText: string) {
    const parsed = JSON.parse(rawText);
    this.data = normalizeLoadedState(parsed);
    this.applyTheme(this.data.prefs.theme);
    this.persist();
    this.notify('存档导入成功，进度与错题沉淀已恢复', 'success');
  }

  jumpToPracticeUnit(unitId: number | 'all') {
    this.practiceFocusUnit = unitId;
    this.activeTab = 'practice';
  }

  jumpToBrowse(query: string = '', unitId: number | 'all' = 'all') {
    this.browseJumpQuery = query;
    this.browseJumpUnit = unitId;
    this.activeTab = 'browse';
  }
}

export const store = new QuizAppStore();
