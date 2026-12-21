<script lang="ts">
  import { UNIT_BY_ID } from '../data/units';
  import { checkAnswer, formatAnswer, formatUserAnswer, getTypeShort } from '../lib/quiz-engine';
  import {
    isConfirmKey,
    isTypingTarget,
    resolveAnswerShortcut,
  } from '../lib/shortcuts';
  import { store } from '../lib/storage.svelte';
  import type { AnswerValue, Question } from '../lib/types';
  import HighlightText from './HighlightText.svelte';

  interface Props {
    question: Question;
    mode: 'practice' | 'browse' | 'exam' | 'review' | 'mistake';
    userAnswer?: AnswerValue;
    revealed?: boolean;
    hideAnswer?: boolean;
    highlightTerms?: string[];
    examIndex?: number;
    examMarked?: boolean;
    surface?: 'glass' | 'light';
    enableShortcuts?: boolean;
    onAnswer?: (ans: AnswerValue) => void;
    onRetry?: () => void;
    onToggleMark?: () => void;
  }

  let {
    question,
    mode,
    userAnswer = undefined,
    revealed = false,
    hideAnswer = false,
    highlightTerms = [],
    examIndex = undefined,
    examMarked = false,
    surface = 'glass',
    enableShortcuts = false,
    onAnswer,
    onRetry,
    onToggleMark,
  }: Props = $props();

  let multiDraft = $state<string[]>([]);
  let showErrata = $state(false);
  let showNote = $state(false);
  let localReveal = $state(false);
  let noteDraft = $state('');

  const unit = $derived(UNIT_BY_ID[question.unitId]);
  const mistake = $derived(store.data.mistakes[question.id]);
  const isBookmarked = $derived(Boolean(store.data.bookmarks[question.id]));
  const stat = $derived(store.data.practice[question.id]);
  const savedNote = $derived(store.data.notes[question.id] ?? mistake?.note ?? '');

  // 切题或已作答变化时重置多选草稿与局部遮挡状态
  $effect(() => {
    const _id = question.id;
    const _ua = userAnswer;
    if (mode === 'exam' && question.type === 'm') {
      multiDraft = Array.isArray(_ua) ? [..._ua] : [];
    } else {
      multiDraft = [];
    }
    showErrata = false;
    localReveal = false;
    noteDraft = store.data.notes[_id] ?? store.data.mistakes[_id]?.note ?? '';
  });

  const isBrowseRevealed = $derived(mode === 'browse' && (!hideAnswer || localReveal));
  const showResultState = $derived(
    mode === 'review' || isBrowseRevealed || ((mode === 'practice' || mode === 'mistake') && revealed),
  );
  const isCorrect = $derived(
    userAnswer !== undefined ? checkAnswer(question, userAnswer) : false,
  );
  const isLocked = $derived(
    mode === 'browse' || mode === 'review' || ((mode === 'practice' || mode === 'mistake') && revealed),
  );

  function handleJudge(val: boolean) {
    if (isLocked) return;
    onAnswer?.(val);
  }

  function handleSingle(key: string) {
    if (isLocked) return;
    onAnswer?.(key);
  }

  function handleToggleMulti(key: string) {
    if (isLocked) return;
    const exists = multiDraft.includes(key);
    const next = exists ? multiDraft.filter((k) => k !== key) : [...multiDraft, key].sort();
    multiDraft = next;
    // 考试模式下点选即实时保存草稿，无需额外点确认也可以直接切换题号
    if (mode === 'exam') {
      onAnswer?.(next);
    }
  }

  function handleConfirmMulti() {
    if (isLocked || multiDraft.length < 2) return;
    onAnswer?.([...multiDraft].sort());
  }

  function getOptionStateClass(key: string): string {
    if (showResultState) {
      const correctArr = Array.isArray(question.answer)
        ? question.answer
        : [String(question.answer)];
      if (mode === 'browse') {
        return correctArr.includes(key) ? 'is-correct' : '';
      }
      const userArr = Array.isArray(userAnswer)
        ? userAnswer
        : userAnswer !== undefined
          ? [String(userAnswer)]
          : [];
      if (correctArr.includes(key)) {
        return userArr.includes(key) ? 'is-correct' : 'is-missed';
      }
      if (userArr.includes(key)) return 'is-wrong';
      return '';
    }

    if (question.type === 'm') {
      return multiDraft.includes(key) ? 'is-selected' : '';
    }
    return userAnswer === key ? 'is-selected' : '';
  }

  function getJudgeStateClass(val: boolean): string {
    if (showResultState) {
      if (mode === 'browse') {
        return question.answer === val ? 'is-correct' : '';
      }
      if (userAnswer === val) {
        return question.answer === val ? 'is-correct' : 'is-wrong';
      }
      if (question.answer === val) return 'is-missed';
      return '';
    }
    return userAnswer === val ? 'is-selected' : '';
  }

  function copyQuestion() {
    const opts = question.options
      ? '\n' +
        Object.entries(question.options)
          .map(([k, v]) => `${k}. ${v}`)
          .join('\n')
      : '';
    const text = `[${getTypeShort(question.type)} #${question.num}] ${question.stem}${opts}\n答案：${formatAnswer(question)}`;
    navigator.clipboard?.writeText(text).then(() => {
      store.notify('已复制题目与答案到剪贴板', 'success');
    });
  }

  function saveNote() {
    store.setNote(question.id, noteDraft);
    store.notify('笔记已保存', 'success');
    showNote = false;
  }

  function onCardKeydown(e: KeyboardEvent) {
    if (
      !enableShortcuts ||
      !store.data.prefs.shortcutsEnabled ||
      store.commandOpen ||
      isLocked ||
      isTypingTarget(e.target)
    ) {
      return;
    }

    if (question.type === 'm' && mode !== 'exam' && isConfirmKey(e)) {
      if (multiDraft.length >= 2) {
        e.preventDefault();
        handleConfirmMulti();
      }
      return;
    }

    const action = resolveAnswerShortcut(e, question);
    if (!action) return;

    e.preventDefault();
    if (action.kind === 'judge') {
      handleJudge(action.value);
    } else if (question.type === 'm') {
      handleToggleMulti(action.letter);
    } else {
      handleSingle(action.letter);
    }
  }
</script>

<svelte:window onkeydown={onCardKeydown} />

<article class="q-card {surface === 'glass' ? 'glass-panel' : 'glass-surface'}">
  <header class="q-head">
    <div class="q-meta">
      <span class="badge badge-{question.type}">{getTypeShort(question.type)}</span>
      <span class="q-id mono">
        {#if examIndex !== undefined}
          第 {examIndex + 1} 题 · {question.id.toUpperCase()}
        {:else}
          {question.id.toUpperCase()}
        {/if}
      </span>
      {#if unit}
        <span class="unit-tag">{unit.code} {unit.shortTitle}</span>
      {/if}
      {#if unit?.relevance === 'high'}
        <span class="badge badge-high">世赛高相关</span>
      {/if}
      {#if question.examRef}
        <span class="badge badge-exam mono">模拟卷 {question.examRef}</span>
      {/if}
      {#if question.errata}
        <button
          type="button"
          class="badge badge-errata errata-btn"
          onclick={() => (showErrata = !showErrata)}
          title="查看 24 处勘误说明"
        >
          已勘误 {showErrata ? '▴' : '▾'}
        </button>
      {/if}
      {#if mistake}
        <span class="badge {mistake.status === 'archived' ? 'badge-archived' : 'badge-active'}">
          {mistake.status === 'archived'
            ? `已沉淀 · 错${mistake.wrongCount}次`
            : `待攻克 · 错${mistake.wrongCount}次`}
        </span>
        {#if mistake.relapseCount > 0}
          <span class="badge badge-active">复发×{mistake.relapseCount}</span>
        {/if}
      {/if}
    </div>

    <div class="q-actions">
      {#if stat && mode !== 'exam'}
        <span class="acc-pill mono" title="历史作答正确率">
          {Math.round((stat.correct / stat.attempts) * 100)}% ({stat.correct}/{stat.attempts})
        </span>
      {/if}
      {#if mode === 'exam' && onToggleMark}
        <button
          type="button"
          class="icon-btn {examMarked ? 'is-marked' : ''}"
          onclick={onToggleMark}
          title="标记本题稍后复查 (M)"
        >
          {examMarked ? '★ 已标记' : '☆ 标记'}
        </button>
      {:else}
        <button
          type="button"
          class="icon-btn {isBookmarked ? 'is-marked' : ''}"
          onclick={() => store.toggleBookmark(question.id)}
          title="收藏题目"
        >
          {isBookmarked ? '★' : '☆'}
        </button>
        <button
          type="button"
          class="icon-btn {savedNote ? 'has-note' : ''}"
          onclick={() => (showNote = !showNote)}
          title="记录个人笔记/错因"
        >
          笔记
        </button>
        {#if mode === 'browse'}
          <button type="button" class="icon-btn" onclick={copyQuestion} title="复制题目与答案">
            复制
          </button>
          {#if !mistake}
            <button
              type="button"
              class="icon-btn"
              onclick={() => store.addMistakeManually(question.id)}
              title="加入错题沉淀库"
            >
              + 错题
            </button>
          {/if}
        {/if}
      {/if}
    </div>
  </header>

  <div class="q-stem">
    <HighlightText text={question.stem} terms={highlightTerms} />
  </div>

  {#if question.type === 'j'}
    <div class="judge-grid">
      <button
        type="button"
        class="judge-opt {getJudgeStateClass(true)}"
        disabled={isLocked}
        onclick={() => handleJudge(true)}
      >
        <span class="key-hint mono">T</span>
        <span>✓ 正确</span>
      </button>
      <button
        type="button"
        class="judge-opt {getJudgeStateClass(false)}"
        disabled={isLocked}
        onclick={() => handleJudge(false)}
      >
        <span class="key-hint mono">F</span>
        <span>✗ 错误</span>
      </button>
    </div>
  {:else if question.options}
    {#if question.type === 'm' && !isLocked}
      <p class="multi-tip">
        {mode === 'exam'
          ? '多选题：点击或按 A–E / 1–5(含小键盘) 勾选所有正确项，系统自动保存'
          : '多选题：勾选至少 2 项（支持 A–E 或 1–5 含小键盘）后按 Enter 或点击下方「确认提交」'}
      </p>
    {/if}
    <div class="opt-list">
      {#each Object.entries(question.options) as [k, v]}
        <button
          type="button"
          class="opt-row {getOptionStateClass(k)}"
          disabled={isLocked}
          onclick={() => (question.type === 'm' ? handleToggleMulti(k) : handleSingle(k))}
        >
          <span class="opt-letter mono">{k}</span>
          <span class="opt-text"><HighlightText text={v} terms={highlightTerms} /></span>
        </button>
      {/each}
    </div>

    {#if question.type === 'm' && !isLocked && mode !== 'exam'}
      <button
        type="button"
        class="btn btn-primary submit-multi"
        disabled={multiDraft.length < 2}
        onclick={handleConfirmMulti}
      >
        确认提交（已选 {multiDraft.length} 项）
      </button>
    {/if}
  {/if}

  {#if mode === 'browse'}
    <footer class="browse-answer-bar">
      {#if hideAnswer && !localReveal}
        <button type="button" class="btn btn-glass btn-sm" onclick={() => (localReveal = true)}>
          👁 点击揭晓标准答案
        </button>
      {:else}
        <div class="ans-reveal">
          <span class="ans-label">标准答案</span>
          <strong class="ans-val mono">{formatAnswer(question)}</strong>
        </div>
        {#if hideAnswer}
          <button type="button" class="btn btn-ghost btn-xs" onclick={() => (localReveal = false)}>
            隐藏答案
          </button>
        {/if}
      {/if}
    </footer>
  {:else if showResultState}
    <div class="result-banner {userAnswer === undefined ? 'is-unanswered' : isCorrect ? 'is-correct' : 'is-wrong'}">
      <div class="result-main">
        {#if userAnswer === undefined}
          <strong>未作答</strong> · 标准答案：<span class="mono">{formatAnswer(question)}</span>
        {:else if isCorrect}
          <strong>✓ 回答正确</strong>
          {#if mistake && mistake.status === 'active' && store.data.prefs.autoArchiveThreshold > 0}
            <span class="sub-hint">
              （错题连对 {mistake.consecutiveCorrect}/{store.data.prefs.autoArchiveThreshold}，达标后自动归档沉淀）
            </span>
          {:else if mistake && mistake.status === 'archived'}
            <span class="sub-hint">（该题已在归档沉淀库中永久保留）</span>
          {/if}
        {:else}
          <strong>✗ 回答错误</strong> · 你的选择：<span class="mono">{formatUserAnswer(question.type, userAnswer)}</span> · 标准答案：<strong class="mono">{formatAnswer(question)}</strong>
        {/if}
      </div>

      {#if (mode === 'practice' || mode === 'mistake') && onRetry}
        <button type="button" class="btn btn-glass btn-xs" onclick={onRetry}>
          再练一次
        </button>
      {/if}
    </div>
  {/if}

  {#if showErrata && question.errata}
    <div class="info-drawer is-errata">
      <div class="drawer-title">勘误详情（对应模拟卷 {question.errata.examRef}）</div>
      <div class="drawer-diff">
        <span>原题库：{question.errata.bankOriginal}</span>
        <span>原模拟卷：{question.errata.examOriginal}</span>
      </div>
      <p>{question.errata.reason}</p>
    </div>
  {/if}

  {#if savedNote && !showNote}
    <div class="info-drawer is-note">
      <div class="drawer-title">个人笔记</div>
      <p>{savedNote}</p>
    </div>
  {/if}

  {#if showNote}
    <div class="note-editor">
      <textarea
        class="glass-input"
        rows="2"
        placeholder="写下错因、易混点或自己的记忆口诀…"
        bind:value={noteDraft}
      ></textarea>
      <div class="note-actions">
        <button type="button" class="btn btn-ghost btn-xs" onclick={() => (showNote = false)}>取消</button>
        <button type="button" class="btn btn-primary btn-xs" onclick={saveNote}>保存笔记</button>
      </div>
    </div>
  {/if}
</article>

<style>
  .q-card {
    padding: 20px 22px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .q-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    flex-wrap: wrap;
  }

  .q-meta {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }

  .q-id {
    font-size: 12px;
    font-weight: 700;
    color: var(--accent);
    padding: 2px 7px;
    border-radius: var(--radius-xs);
    background: var(--accent-softer);
  }

  .unit-tag {
    font-size: 12px;
    color: var(--foreground-secondary);
    font-weight: 600;
  }

  .errata-btn {
    cursor: pointer;
  }

  .q-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .acc-pill {
    font-size: 11px;
    padding: 3px 8px;
    border-radius: var(--radius-full);
    background: var(--surface-subtle);
    color: var(--foreground-secondary);
  }

  .icon-btn {
    padding: 4px 9px;
    font-size: 12px;
    font-weight: 600;
    border-radius: var(--radius-xs);
    border: 1px solid var(--glass-border);
    background: var(--surface-subtle);
    color: var(--foreground-secondary);
    transition: all var(--duration-fast) var(--ease-material);
  }

  @media (hover: hover) {
    .icon-btn:hover {
      border-color: var(--accent);
      color: var(--accent);
    }
  }

  .icon-btn.is-marked {
    background: var(--semantic-warn-bg);
    border-color: var(--semantic-warn-border);
    color: var(--semantic-warn);
  }

  .icon-btn.has-note {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent);
  }

  .q-stem {
    font-size: 16px;
    line-height: 1.75;
    font-weight: 600;
    color: var(--foreground);
  }

  .multi-tip {
    font-size: 12px;
    color: var(--semantic-warn);
    font-weight: 600;
    margin-top: -4px;
  }

  .judge-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .judge-opt {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 13px 16px;
    border-radius: var(--radius-md);
    border: 1.5px solid var(--glass-border);
    background: var(--surface-subtle);
    font-size: 15px;
    font-weight: 700;
    color: var(--foreground);
    transition: all var(--duration-fast) var(--ease-material);
  }

  @media (hover: hover) {
    .judge-opt:hover:not(:disabled),
    .opt-row:hover:not(:disabled) {
      border-color: var(--accent);
      background: var(--accent-softer);
    }
  }

  .judge-opt:active:not(:disabled),
  .opt-row:active:not(:disabled) {
    transform: scale(0.985);
  }

  .judge-opt:disabled,
  .opt-row:disabled {
    opacity: 1;
    cursor: default;
  }

  .key-hint {
    font-size: 11px;
    padding: 1px 6px;
    border-radius: 5px;
    background: var(--surface-card);
    border: 1px solid var(--glass-border);
    color: var(--foreground-muted);
  }

  .opt-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .opt-row {
    width: 100%;
    text-align: left;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    border: 1.5px solid var(--glass-border);
    background: var(--surface-subtle);
    font-size: 14.5px;
    line-height: 1.6;
    color: var(--foreground);
    transition: all var(--duration-fast) var(--ease-material);
  }

  .opt-letter {
    width: 26px;
    height: 26px;
    border-radius: var(--radius-full);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
    background: var(--surface-card);
    border: 1px solid var(--glass-border);
    color: var(--foreground-secondary);
    flex-shrink: 0;
    margin-top: 1px;
  }

  .opt-text {
    flex: 1;
  }

  .is-selected {
    border-color: var(--accent) !important;
    background: var(--accent-soft) !important;
  }
  .is-selected .opt-letter {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .is-correct {
    border-color: var(--semantic-correct-border) !important;
    background: var(--semantic-correct-bg) !important;
    color: var(--foreground);
  }
  .is-correct .opt-letter {
    background: var(--semantic-correct);
    border-color: var(--semantic-correct);
    color: #fff;
  }

  .is-wrong {
    border-color: var(--semantic-wrong-border) !important;
    background: var(--semantic-wrong-bg) !important;
  }
  .is-wrong .opt-letter {
    background: var(--semantic-wrong);
    border-color: var(--semantic-wrong);
    color: #fff;
  }

  .is-missed {
    border-color: var(--semantic-warn-border) !important;
    background: var(--semantic-warn-bg) !important;
  }
  .is-missed .opt-letter {
    background: var(--semantic-warn);
    border-color: var(--semantic-warn);
    color: #fff;
  }

  .submit-multi {
    align-self: flex-start;
  }

  .browse-answer-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-top: 8px;
    border-top: 1px dashed var(--glass-border);
  }

  .ans-reveal {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .ans-label {
    font-size: 12px;
    font-weight: 700;
    color: var(--semantic-correct);
    padding: 2px 8px;
    border-radius: var(--radius-xs);
    background: var(--semantic-correct-bg);
  }

  .ans-val {
    font-size: 15px;
    color: var(--semantic-correct);
  }

  .result-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding: 11px 14px;
    border-radius: var(--radius-md);
    font-size: 13.5px;
    line-height: 1.6;
    border-left: 4px solid transparent;
  }

  .result-banner.is-correct {
    background: var(--semantic-correct-bg);
    border-left-color: var(--semantic-correct);
  }
  .result-banner.is-wrong,
  .result-banner.is-unanswered {
    background: var(--semantic-wrong-bg);
    border-left-color: var(--semantic-wrong);
  }

  .sub-hint {
    color: var(--foreground-secondary);
    font-size: 12.5px;
  }

  .info-drawer {
    padding: 11px 14px;
    border-radius: var(--radius-md);
    font-size: 13px;
    line-height: 1.65;
  }

  .info-drawer.is-errata {
    background: var(--semantic-warn-bg);
    border: 1px solid var(--semantic-warn-border);
  }

  .info-drawer.is-note {
    background: var(--accent-softer);
    border: 1px solid var(--glass-border-strong);
  }

  .drawer-title {
    font-size: 12px;
    font-weight: 700;
    margin-bottom: 4px;
    color: var(--foreground);
  }

  .drawer-diff {
    display: flex;
    gap: 16px;
    flex-wrap: wrap;
    font-size: 12px;
    color: var(--foreground-secondary);
    margin-bottom: 4px;
  }

  .note-editor {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .note-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  @media (max-width: 640px) {
    .q-card {
      padding: 15px 14px;
      gap: 12px;
    }
    .q-head {
      gap: 8px;
    }
    .q-meta {
      gap: 5px;
    }
    .q-meta .badge {
      font-size: 11px;
      padding: 2px 7px;
    }
    .icon-btn {
      padding: 5px 10px;
      min-height: 32px;
    }
    .q-stem {
      font-size: 15.5px;
      line-height: 1.68;
    }
    .key-hint {
      display: none;
    }
    .judge-opt {
      min-height: 48px;
      padding: 12px 14px;
      font-size: 15px;
    }
    .opt-row {
      min-height: 48px;
      padding: 12px 12px;
      gap: 10px;
      font-size: 14.5px;
    }
    .submit-multi {
      width: 100%;
      min-height: 46px;
    }
    .note-editor textarea {
      font-size: 16px;
    }
  }
</style>
