<script lang="ts">
  import { UNITS, UNIT_BY_ID } from '../data/units';
  import { QUESTIONS } from '../lib/bank';
  import {
    findInitialQuestionIndex,
    findNextQuestionIndex,
    shuffle,
  } from '../lib/quiz-engine';
  import { store } from '../lib/storage.svelte';
  import type { AnswerValue, QuestionType } from '../lib/types';
  import QuestionCard from './QuestionCard.svelte';

  let selectedUnit = $state<number | 'all'>('all');
  let typeFilter = $state<'all' | QuestionType>('all');
  let relevanceFilter = $state<'all' | 'high' | 'medium' | 'low'>('all');
  let statusFilter = $state<'all' | 'unanswered' | 'wrong' | 'bookmarked' | 'errata'>('all');
  let shuffled = $state(false);
  let shuffleSeed = $state(0);

  let currentIdx = $state(0);
  // 本次会话内刚答过的临时展示态（支持单题点击「再练一次」独立重做，不破坏历史累计统计）
  let sessionAnswers = $state<Record<string, AnswerValue>>({});
  let retryingIds = $state<Record<string, boolean>>({});
  let autoNextTimer: ReturnType<typeof setTimeout> | null = null;

  function isAnsweredForSkip(qid: string): boolean {
    if (retryingIds[qid]) return false;
    return sessionAnswers[qid] !== undefined || store.data.practice[qid] !== undefined;
  }

  // 响应从仪表盘跳转过来的单元
  $effect(() => {
    selectedUnit = store.practiceFocusUnit;
    currentIdx = 0;
  });

  const filteredQuestions = $derived.by(() => {
    const _seed = shuffleSeed;
    let list = QUESTIONS.filter((q) => {
      if (selectedUnit !== 'all' && q.unitId !== selectedUnit) return false;
      if (typeFilter !== 'all' && q.type !== typeFilter) return false;
      if (relevanceFilter !== 'all' && UNIT_BY_ID[q.unitId]?.relevance !== relevanceFilter) {
        return false;
      }
      if (
        statusFilter === 'unanswered' &&
        store.data.practice[q.id] &&
        sessionAnswers[q.id] === undefined &&
        !retryingIds[q.id]
      ) {
        return false;
      }
      if (statusFilter === 'wrong' && !store.data.mistakes[q.id]) return false;
      if (statusFilter === 'bookmarked' && !store.data.bookmarks[q.id]) return false;
      if (statusFilter === 'errata' && !q.errata) return false;
      return true;
    });
    if (shuffled) {
      void _seed;
      list = shuffle(list);
    }
    return list;
  });

  const filteredIds = $derived(filteredQuestions.map((q) => q.id));

  const unansweredRemaining = $derived(
    filteredQuestions.filter((q) => !isAnsweredForSkip(q.id)).length,
  );

  // 列表连刷模式：开启「跳过已作答」时隐藏历史已作答，但保留本轮会话刚答过或正在重练的题
  const listVisibleQuestions = $derived.by(() => {
    if (!store.data.prefs.skipAnswered) return filteredQuestions;
    return filteredQuestions.filter(
      (q) =>
        !store.data.practice[q.id] ||
        sessionAnswers[q.id] !== undefined ||
        retryingIds[q.id],
    );
  });

  // 筛选条件（不含答题本身）变化时，若开启跳过已作答则自动落到第一道未作答
  let filterResetKey = $derived(
    `${selectedUnit}|${typeFilter}|${relevanceFilter}|${statusFilter}|${shuffled}|${shuffleSeed}`,
  );
  let lastFilterKey = '';
  $effect(() => {
    const key = filterResetKey;
    if (key !== lastFilterKey) {
      lastFilterKey = key;
      currentIdx = findInitialQuestionIndex(
        filteredIds,
        isAnsweredForSkip,
        store.data.prefs.skipAnswered,
      );
    }
  });

  $effect(() => {
    if (currentIdx >= filteredQuestions.length) {
      currentIdx = Math.max(0, filteredQuestions.length - 1);
    }
  });

  const currentQuestion = $derived(filteredQuestions[currentIdx] ?? null);

  const nextPreview = $derived(
    findNextQuestionIndex(
      filteredIds,
      currentIdx,
      isAnsweredForSkip,
      store.data.prefs.skipAnswered,
    ),
  );

  function getDisplayedAnswer(qid: string): AnswerValue | undefined {
    if (retryingIds[qid]) return undefined;
    if (sessionAnswers[qid] !== undefined) return sessionAnswers[qid];
    return store.data.practice[qid]?.lastAnswer;
  }

  function isQuestionRevealed(qid: string): boolean {
    if (retryingIds[qid]) return false;
    return sessionAnswers[qid] !== undefined || store.data.practice[qid] !== undefined;
  }

  function advanceToNext(silentEnd = false) {
    const res = findNextQuestionIndex(
      filteredIds,
      currentIdx,
      isAnsweredForSkip,
      store.data.prefs.skipAnswered,
    );
    if (res.index >= 0) {
      currentIdx = res.index;
      if (res.wrapped) {
        store.notify('已绕回前面漏掉的未作答题目', 'info');
      }
      return;
    }
    if (!silentEnd && store.data.prefs.skipAnswered) {
      store.notify(
        res.allAnswered ? '当前筛选范围内的题目已全部作答 🎉' : '没有更多未作答题目了',
        'success',
      );
    }
  }

  function toggleSkipAnswered() {
    const nextVal = !store.data.prefs.skipAnswered;
    store.updatePrefs({ skipAnswered: nextVal });
    if (nextVal && store.data.prefs.practiceViewMode === 'focus' && currentQuestion) {
      if (isAnsweredForSkip(currentQuestion.id)) {
        advanceToNext(false);
      }
    }
  }

  function handleAnswer(qid: string, ans: AnswerValue) {
    if (autoNextTimer) {
      clearTimeout(autoNextTimer);
      autoNextTimer = null;
    }
    const nextRetry = { ...retryingIds };
    delete nextRetry[qid];
    retryingIds = nextRetry;
    sessionAnswers = { ...sessionAnswers, [qid]: ans };

    const { isCorrect } = store.submitPracticeAnswer(qid, ans);

    if (
      isCorrect &&
      store.data.prefs.autoNextOnCorrect &&
      store.data.prefs.practiceViewMode === 'focus'
    ) {
      autoNextTimer = setTimeout(() => {
        advanceToNext(false);
      }, store.data.prefs.autoNextDelayMs);
    }
  }

  function handleRetry(qid: string) {
    const nextSess = { ...sessionAnswers };
    delete nextSess[qid];
    sessionAnswers = nextSess;
    retryingIds = { ...retryingIds, [qid]: true };
  }

  function prev() {
    if (currentIdx > 0) currentIdx--;
  }

  function next() {
    advanceToNext(false);
  }

  // 键盘快捷键支持（仅在专注单题模式且非输入框聚焦时生效）
  function onKeydown(e: KeyboardEvent) {
    if (store.commandOpen || store.data.prefs.practiceViewMode !== 'focus') return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!currentQuestion) return;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prev();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
      return;
    }

    const q = currentQuestion;
    const revealed = isQuestionRevealed(q.id);
    if (revealed) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        next();
      }
      return;
    }

    const upper = e.key.toUpperCase();
    if (q.type === 'j') {
      if (upper === 'T' || e.key === '1') {
        e.preventDefault();
        handleAnswer(q.id, true);
      } else if (upper === 'F' || e.key === '2') {
        e.preventDefault();
        handleAnswer(q.id, false);
      }
    } else if (q.type === 's' && q.options) {
      const idxMap: Record<string, string> = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', '5': 'E' };
      const letter = idxMap[e.key] ?? upper;
      if (q.options[letter]) {
        e.preventDefault();
        handleAnswer(q.id, letter);
      }
    }
  }

  const unitProgress = $derived.by(() => {
    const map: Record<number, { done: number; total: number }> = {};
    for (const u of UNITS) map[u.id] = { done: 0, total: 0 };
    for (const q of QUESTIONS) {
      map[q.unitId].total++;
      if (store.data.practice[q.id]) map[q.unitId].done++;
    }
    return map;
  });

  function resetCurrentScope() {
    const label =
      selectedUnit === 'all' ? '全部 900 题' : `单元 ${selectedUnit}`;
    if (!confirm(`确定清空「${label}」的刷题记录？（错题沉淀库与模拟考记录不受影响）`)) return;
    store.resetPracticeUnit(selectedUnit);
    sessionAnswers = {};
    retryingIds = {};
    currentIdx = 0;
  }
</script>

<svelte:window onkeydown={onKeydown} />

<section class="workspace-grid">
  <aside class="sidebar glass-panel">
    <div class="sidebar-head">
      <span>知识单元（20）</span>
      <button type="button" class="btn btn-ghost btn-xs" onclick={resetCurrentScope}>
        重置进度
      </button>
    </div>

    <div class="sidebar-list">
      <button
        type="button"
        class="unit-nav-item {selectedUnit === 'all' ? 'active' : ''}"
        onclick={() => {
          selectedUnit = 'all';
          store.practiceFocusUnit = 'all';
          currentIdx = 0;
        }}
      >
        <div class="nav-row">
          <span>全部题库</span>
          <span class="mono">{Object.keys(store.data.practice).length}/900</span>
        </div>
      </button>

      {#each UNITS as u}
        {@const prog = unitProgress[u.id]}
        <button
          type="button"
          class="unit-nav-item {selectedUnit === u.id ? 'active' : ''}"
          onclick={() => {
            selectedUnit = u.id;
            store.practiceFocusUnit = u.id;
            currentIdx = 0;
          }}
        >
          <div class="nav-row">
            <span class="nav-name">
              <strong class="mono">{u.code}</strong> {u.shortTitle}
            </span>
            <span class="mono nav-cnt">{prog.done}/{prog.total}</span>
          </div>
          <div class="mini-bar">
            <div class="mini-fill {u.relevance === 'high' ? 'is-high' : ''}" style="width: {(prog.done / prog.total) * 100}%"></div>
          </div>
        </button>
      {/each}
    </div>
  </aside>

  <div class="main-col">
    <div class="toolbar glass-panel">
      <div class="filter-row">
        <div class="chip-group">
          {#each [
            { v: 'all', l: '全部题型' },
            { v: 'j', l: '判断' },
            { v: 's', l: '单选' },
            { v: 'm', l: '多选' },
          ] as opt}
            <button
              type="button"
              class="chip {typeFilter === opt.v ? 'active' : ''}"
              onclick={() => {
                typeFilter = opt.v as 'all' | QuestionType;
                currentIdx = 0;
              }}
            >
              {opt.l}
            </button>
          {/each}
        </div>

        <div class="chip-group">
          {#each [
            { v: 'all', l: '全部相关度' },
            { v: 'high', l: '世赛高相关' },
            { v: 'medium', l: '中相关' },
          ] as opt}
            <button
              type="button"
              class="chip {relevanceFilter === opt.v ? 'active' : ''}"
              onclick={() => {
                relevanceFilter = opt.v as typeof relevanceFilter;
                currentIdx = 0;
              }}
            >
              {opt.l}
            </button>
          {/each}
        </div>
      </div>

      <div class="filter-row secondary">
        <div class="chip-group">
          {#each [
            { v: 'all', l: '全部状态' },
            { v: 'unanswered', l: '仅未做' },
            { v: 'wrong', l: '错题库内' },
            { v: 'bookmarked', l: '已收藏' },
            { v: 'errata', l: '已勘误 24' },
          ] as opt}
            <button
              type="button"
              class="chip {statusFilter === opt.v ? 'active' : ''}"
              onclick={() => {
                statusFilter = opt.v as typeof statusFilter;
                currentIdx = 0;
              }}
            >
              {opt.l}
            </button>
          {/each}
        </div>

        <div class="mode-controls">
          <button
            type="button"
            class="chip {shuffled ? 'active' : ''}"
            onclick={() => {
              shuffled = !shuffled;
              shuffleSeed++;
              currentIdx = 0;
            }}
          >
            🔀 {shuffled ? '乱序中' : '乱序'}
          </button>

          <button
            type="button"
            class="chip {store.data.prefs.skipAnswered ? 'active' : ''}"
            onclick={toggleSkipAnswered}
            title="开启后切单元、点下一题及自动跳题均自动跳过已作答题目（上一题仍可回看）"
          >
            ⏭ 跳过已作答
          </button>

          <button
            type="button"
            class="chip {store.data.prefs.autoNextOnCorrect ? 'active' : ''}"
            onclick={() =>
              store.updatePrefs({ autoNextOnCorrect: !store.data.prefs.autoNextOnCorrect })}
            title="答对后短暂延迟自动切换下一题；答错则停留复盘"
          >
            ⚡ 答对自动下一题
          </button>

          <div class="seg-toggle">
            <button
              type="button"
              class={store.data.prefs.practiceViewMode === 'focus' ? 'active' : ''}
              onclick={() => store.updatePrefs({ practiceViewMode: 'focus' })}
            >
              单题专注
            </button>
            <button
              type="button"
              class={store.data.prefs.practiceViewMode === 'list' ? 'active' : ''}
              onclick={() => store.updatePrefs({ practiceViewMode: 'list' })}
            >
              列表连刷
            </button>
          </div>
        </div>
      </div>
    </div>

    {#if filteredQuestions.length === 0}
      <div class="empty-card glass-panel">
        <p>当前筛选条件下没有题目 🎉</p>
        <button
          type="button"
          class="btn btn-glass btn-sm"
          onclick={() => {
            typeFilter = 'all';
            relevanceFilter = 'all';
            statusFilter = 'all';
            selectedUnit = 'all';
          }}
        >
          重置筛选条件
        </button>
      </div>
    {:else if store.data.prefs.practiceViewMode === 'focus' && currentQuestion}
      <div class="focus-bar">
        <span class="mono focus-counter">
          第 <strong>{currentIdx + 1}</strong> / {filteredQuestions.length} 题
          {#if store.data.prefs.skipAnswered}
            · 未答 <strong class="unanswered-accent">{unansweredRemaining}</strong>
          {/if}
        </span>
        <span class="kbd-tip">
          快捷键：<kbd>T</kbd>/<kbd>F</kbd> 或 <kbd>A–D</kbd> 作答 · <kbd>←</kbd><kbd>→</kbd> 切题 · <kbd>Enter</kbd> {store.data.prefs.skipAnswered ? '下一未答' : '下一题'}
        </span>
      </div>

      <QuestionCard
        question={currentQuestion}
        mode="practice"
        userAnswer={getDisplayedAnswer(currentQuestion.id)}
        revealed={isQuestionRevealed(currentQuestion.id)}
        onAnswer={(ans) => handleAnswer(currentQuestion.id, ans)}
        onRetry={() => handleRetry(currentQuestion.id)}
      />

      <div class="focus-nav">
        <button type="button" class="btn btn-glass" disabled={currentIdx <= 0} onclick={prev}>
          ← 上一题
        </button>
        <div class="jump-wrap">
          <span class="mono">进度 {Math.round(((currentIdx + 1) / filteredQuestions.length) * 100)}%</span>
        </div>
        <button
          type="button"
          class="btn btn-primary"
          disabled={!store.data.prefs.skipAnswered && nextPreview.index < 0}
          onclick={next}
        >
          {#if store.data.prefs.skipAnswered}
            {nextPreview.index >= 0 ? '下一未答 →' : '已全部作答 ✓'}
          {:else}
            下一题 →
          {/if}
        </button>
      </div>

      <details class="card-drawer glass-surface">
        <summary>展开当前筛选答题卡（{filteredQuestions.length} 题）</summary>
        <div class="dot-grid">
          {#each filteredQuestions as q, idx}
            {@const st = store.data.practice[q.id]}
            <button
              type="button"
              class="q-dot mono {idx === currentIdx ? 'is-cur' : ''} {st ? (st.lastCorrect ? 'is-ok' : 'is-err') : ''}"
              onclick={() => (currentIdx = idx)}
            >
              {idx + 1}
            </button>
          {/each}
        </div>
      </details>
    {:else}
      {#if listVisibleQuestions.length === 0}
        <div class="empty-card glass-panel">
          <p>🎉 当前范围的未作答题目已全部刷完！</p>
          <button type="button" class="btn btn-glass btn-sm" onclick={toggleSkipAnswered}>
            关闭「跳过已作答」查看全部题目
          </button>
        </div>
      {:else}
        <div class="list-info">
          共 <strong>{listVisibleQuestions.length}</strong> 题
          {#if store.data.prefs.skipAnswered}
            （已跳过历史已作答，保留本轮刚答过的题以便看解析）
          {/if}
          · 每次展示前 30 题，可按左侧单元精确切换
        </div>
        <div class="list-stack">
          {#each listVisibleQuestions.slice(0, 30) as q (q.id)}
            <QuestionCard
              question={q}
              mode="practice"
              surface="light"
              userAnswer={getDisplayedAnswer(q.id)}
              revealed={isQuestionRevealed(q.id)}
              onAnswer={(ans) => handleAnswer(q.id, ans)}
              onRetry={() => handleRetry(q.id)}
            />
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</section>

<style>
  .workspace-grid {
    display: grid;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
    gap: 18px;
    align-items: start;
  }

  .sidebar {
    position: sticky;
    top: calc(var(--header-height) + 16px);
    max-height: calc(100vh - var(--header-height) - 32px);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .sidebar-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
    font-size: 13px;
    font-weight: 700;
    border-bottom: 1px solid var(--glass-border);
  }

  .sidebar-list {
    padding: 8px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .unit-nav-item {
    width: 100%;
    text-align: left;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid transparent;
    font-size: 12.5px;
    display: flex;
    flex-direction: column;
    gap: 5px;
    transition: all var(--duration-fast) var(--ease-material);
  }

  .unit-nav-item:hover {
    background: var(--accent-softer);
  }

  .unit-nav-item.active {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent);
  }

  .nav-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
  }

  .nav-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nav-cnt {
    font-size: 11px;
    color: var(--foreground-muted);
    flex-shrink: 0;
  }

  .mini-bar {
    height: 3px;
    border-radius: var(--radius-full);
    background: var(--surface-subtle);
    overflow: hidden;
  }

  .mini-fill {
    height: 100%;
    background: var(--accent);
  }

  .mini-fill.is-high {
    background: var(--semantic-correct);
  }

  .main-col {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
  }

  .toolbar {
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .filter-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .chip-group,
  .mode-controls {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .seg-toggle {
    display: inline-flex;
    padding: 3px;
    border-radius: var(--radius-full);
    background: var(--surface-subtle);
    border: 1px solid var(--glass-border);
  }

  .seg-toggle button {
    padding: 4px 11px;
    border-radius: var(--radius-full);
    font-size: 12.5px;
    font-weight: 600;
    color: var(--foreground-secondary);
  }

  .seg-toggle button.active {
    background: var(--accent);
    color: #fff;
  }

  .focus-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 0 4px;
    font-size: 13px;
    color: var(--foreground-secondary);
  }

  .unanswered-accent {
    color: var(--accent);
  }

  .kbd-tip kbd {
    font-family: var(--font-mono);
    font-size: 11px;
    padding: 1px 5px;
    border-radius: 5px;
    background: var(--surface-card);
    border: 1px solid var(--glass-border);
  }

  .focus-nav {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .jump-wrap {
    font-size: 13px;
    color: var(--foreground-muted);
  }

  .card-drawer {
    padding: 12px 16px;
  }

  .card-drawer summary {
    cursor: pointer;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--foreground-secondary);
  }

  .dot-grid {
    margin-top: 12px;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(36px, 1fr));
    gap: 6px;
    max-height: 220px;
    overflow-y: auto;
  }

  .q-dot {
    height: 32px;
    border-radius: var(--radius-xs);
    font-size: 12px;
    font-weight: 600;
    border: 1px solid var(--glass-border);
    background: var(--surface-subtle);
  }

  .q-dot.is-ok {
    background: var(--semantic-correct-bg);
    border-color: var(--semantic-correct-border);
    color: var(--semantic-correct);
  }

  .q-dot.is-err {
    background: var(--semantic-wrong-bg);
    border-color: var(--semantic-wrong-border);
    color: var(--semantic-wrong);
  }

  .q-dot.is-cur {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .list-info {
    font-size: 13px;
    color: var(--foreground-secondary);
    padding: 0 4px;
  }

  .list-stack {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .empty-card {
    padding: 40px 20px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    color: var(--foreground-secondary);
  }

  @media (max-width: 900px) {
    .workspace-grid {
      grid-template-columns: 1fr;
    }
    .sidebar {
      position: static;
      max-height: none;
    }
    .sidebar-list {
      flex-direction: row;
      overflow-x: auto;
      padding: 8px;
    }
    .unit-nav-item {
      width: auto;
      min-width: 128px;
      flex-shrink: 0;
    }
    .kbd-tip {
      display: none;
    }
  }
</style>
