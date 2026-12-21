<script lang="ts">
  import { untrack } from 'svelte';
  import { UNITS, UNIT_BY_ID } from '../data/units';
  import { QUESTIONS } from '../lib/bank';
  import {
    findInitialQuestionIndex,
    findNextQuestionIndex,
    shuffle,
  } from '../lib/quiz-engine';
  import { isConfirmKey, isTypingTarget } from '../lib/shortcuts';
  import { store } from '../lib/storage.svelte';
  import type { AnswerValue, QuestionType } from '../lib/types';
  import ExtremeCountdownBar from './ExtremeCountdownBar.svelte';
  import QuestionCard from './QuestionCard.svelte';

  let selectedUnit = $state<number | 'all'>(store.practiceFocusUnit);
  let typeFilter = $state<'all' | QuestionType>('all');
  let relevanceFilter = $state<'all' | 'high' | 'medium' | 'low'>('all');
  let statusFilter = $state<'all' | 'unanswered' | 'wrong' | 'bookmarked' | 'errata'>('all');
  let shuffled = $state(false);
  let shuffleSeed = $state(0);
  let mobileFiltersOpen = $state(false);

  const activeFilterCount = $derived(
    (typeFilter !== 'all' ? 1 : 0) +
      (relevanceFilter !== 'all' ? 1 : 0) +
      (statusFilter !== 'all' ? 1 : 0),
  );

  let currentIdx = $state(0);
  // 本次会话内刚答过的临时展示态（仅保留刚答完的题以便看解析，切换筛选或开启跳过时清空）
  let sessionAnswers = $state<Record<string, AnswerValue>>({});
  let retryingIds = $state<Record<string, boolean>>({});
  let autoNextTimer: ReturnType<typeof setTimeout> | null = null;

  function isAnsweredForSkip(qid: string): boolean {
    if (retryingIds[qid]) return false;
    return sessionAnswers[qid] !== undefined || store.data.practice[qid] !== undefined;
  }

  // 仅当外部（如仪表盘）更新 store.practiceFocusUnit 时同步 selectedUnit
  $effect(() => {
    const extUnit = store.practiceFocusUnit;
    if (extUnit !== selectedUnit) {
      selectedUnit = extUnit;
    }
  });

  // 稳定乱序表：仅在 shuffleSeed 变化时重排，避免作答触发列表顺序乱跳
  const shuffledOrderMap = $derived.by(() => {
    void shuffleSeed;
    if (!shuffled) return null;
    const ids = shuffle(QUESTIONS.map((q) => q.id));
    return new Map(ids.map((id, i) => [id, i]));
  });

  const filteredQuestions = $derived.by(() => {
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
    if (shuffledOrderMap) {
      list = [...list].sort(
        (a, b) => (shuffledOrderMap.get(a.id) ?? 0) - (shuffledOrderMap.get(b.id) ?? 0),
      );
    }
    return list;
  });

  const filteredIds = $derived(filteredQuestions.map((q) => q.id));

  const unansweredRemaining = $derived(
    filteredQuestions.filter((q) => !isAnsweredForSkip(q.id)).length,
  );

  // 列表连刷模式：开启「跳过已作答」时隐藏已作答题目，仅保留开启后本轮新答的题（方便看解析）
  const listVisibleQuestions = $derived.by(() => {
    if (!store.data.prefs.skipAnswered) return filteredQuestions;
    return filteredQuestions.filter(
      (q) =>
        !store.data.practice[q.id] ||
        sessionAnswers[q.id] !== undefined ||
        retryingIds[q.id],
    );
  });

  // 统一重定位：筛选条件变更或 store 完成水合后，按 skipAnswered 定位到第一道未作答
  const filterResetKey = $derived(
    `${store.hydrated ? '1' : '0'}|${selectedUnit}|${typeFilter}|${relevanceFilter}|${statusFilter}|${shuffled}|${shuffleSeed}`,
  );
  let lastFilterKey = '';
  $effect(() => {
    const key = filterResetKey;
    if (key !== lastFilterKey) {
      lastFilterKey = key;
      untrack(() => {
        sessionAnswers = {};
        retryingIds = {};
        currentIdx = findInitialQuestionIndex(
          filteredIds,
          (qid) => store.data.practice[qid] !== undefined,
          store.data.prefs.skipAnswered,
        );
      });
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
    if (nextVal) {
      // 清空本次会话残留，使开启瞬间已作答题目立刻被跳过（单题跳转 + 列表隐藏）
      sessionAnswers = {};
      retryingIds = {};
      if (store.data.prefs.practiceViewMode === 'focus') {
        if (currentQuestion && store.data.practice[currentQuestion.id] !== undefined) {
          const res = findNextQuestionIndex(
            filteredIds,
            currentIdx,
            (qid) => store.data.practice[qid] !== undefined,
            true,
          );
          if (res.index >= 0) {
            currentIdx = res.index;
            store.notify(`已跳过已作答题目，定位至第 ${res.index + 1} 题`, 'info');
          } else {
            store.notify('当前筛选范围内的题目已全部作答 🎉', 'success');
          }
        } else {
          store.notify('已开启「跳过已作答」', 'info');
        }
      } else {
        const skippedCount = filteredQuestions.filter((q) => store.data.practice[q.id] !== undefined).length;
        store.notify(
          skippedCount > 0 ? `已跳过 ${skippedCount} 道已作答题目` : '已开启「跳过已作答」',
          'info',
        );
      }
    } else {
      store.notify('已关闭「跳过已作答」', 'info');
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

  // 键盘切题快捷键（作答键位 T/F、A–E、1–5 含小键盘由 QuestionCard 统一接管）
  function onKeydown(e: KeyboardEvent) {
    if (e.defaultPrevented || !store.data.prefs.shortcutsEnabled) return;
    if (store.commandOpen || store.data.prefs.practiceViewMode !== 'focus') return;
    if (isTypingTarget(e.target)) return;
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

    if (isQuestionRevealed(currentQuestion.id) && (isConfirmKey(e) || e.key === ' ')) {
      e.preventDefault();
      next();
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

    <div class="sidebar-list no-scrollbar">
      <button
        type="button"
        class="unit-nav-item {selectedUnit === 'all' ? 'active' : ''}"
        onclick={() => {
          selectedUnit = 'all';
          store.practiceFocusUnit = 'all';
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
      <!-- 移动端单行快捷栏（仅 <= 768px 显示）：默认收起低频筛选，首屏直接露出题目 -->
      <div class="mobile-quickbar no-scrollbar">
        <button
          type="button"
          class="chip {mobileFiltersOpen || activeFilterCount > 0 ? 'active' : ''}"
          onclick={() => (mobileFiltersOpen = !mobileFiltersOpen)}
        >
          🎛 筛选{#if activeFilterCount > 0} ({activeFilterCount}){/if} {mobileFiltersOpen ? '▴' : '▾'}
        </button>

        <button
          type="button"
          class="chip {shuffled ? 'active' : ''}"
          onclick={() => {
            shuffled = !shuffled;
            shuffleSeed++;
          }}
        >
          🔀 {shuffled ? '乱序中' : '乱序'}
        </button>

        <button
          type="button"
          class="chip {store.data.prefs.skipAnswered ? 'active' : ''}"
          onclick={toggleSkipAnswered}
        >
          ⏭ 跳过已答
        </button>

        <div class="seg-toggle">
          <button
            type="button"
            class={store.data.prefs.practiceViewMode === 'focus' ? 'active' : ''}
            onclick={() => {
              store.updatePrefs({ practiceViewMode: 'focus' });
              if (store.data.prefs.skipAnswered) {
                sessionAnswers = {};
                currentIdx = findInitialQuestionIndex(
                  filteredIds,
                  (qid) => store.data.practice[qid] !== undefined,
                  true,
                );
              }
            }}
          >
            单题
          </button>
          <button
            type="button"
            class={store.data.prefs.practiceViewMode === 'list' ? 'active' : ''}
            onclick={() => {
              store.updatePrefs({ practiceViewMode: 'list' });
              if (store.data.prefs.skipAnswered) {
                sessionAnswers = {};
              }
            }}
          >
            列表
          </button>
        </div>
      </div>

      <div class="filter-drawer {mobileFiltersOpen ? 'is-open' : ''}">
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
                }}
              >
                {opt.l}
              </button>
            {/each}
          </div>

          <div class="mode-controls desktop-only-controls">
            <button
              type="button"
              class="chip {shuffled ? 'active' : ''}"
              onclick={() => {
                shuffled = !shuffled;
                shuffleSeed++;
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

            <div class="seg-toggle">
              <button
                type="button"
                class={store.data.prefs.practiceViewMode === 'focus' ? 'active' : ''}
                onclick={() => {
                  store.updatePrefs({ practiceViewMode: 'focus' });
                  if (store.data.prefs.skipAnswered) {
                    sessionAnswers = {};
                    currentIdx = findInitialQuestionIndex(
                      filteredIds,
                      (qid) => store.data.practice[qid] !== undefined,
                      true,
                    );
                  }
                }}
              >
                单题专注
              </button>
              <button
                type="button"
                class={store.data.prefs.practiceViewMode === 'list' ? 'active' : ''}
                onclick={() => {
                  store.updatePrefs({ practiceViewMode: 'list' });
                  if (store.data.prefs.skipAnswered) {
                    sessionAnswers = {};
                  }
                }}
              >
                列表连刷
              </button>
            </div>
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
          {#if store.data.prefs.autoNextOnCorrect}
            · <span class="auto-next-tag">⚡ 自动切题</span>
          {/if}
        </span>
        <span class="kbd-tip">
          快捷键：<kbd>T/F</kbd> 或 <kbd>1/2</kbd> 判断 · <kbd>A–D</kbd> 或 <kbd>1–4</kbd>(含小键盘) 选答 · <kbd>←</kbd><kbd>→</kbd> 切题 · <kbd>Enter</kbd> 确认/{store.data.prefs.skipAnswered ? '下一未答' : '下一题'}
        </span>
      </div>

      {#if store.data.prefs.pressureLevel === 3}
        <ExtremeCountdownBar
          active={Boolean(currentQuestion && !isQuestionRevealed(currentQuestion.id))}
          questionKey={currentQuestion ? `${currentQuestion.id}:${retryingIds[currentQuestion.id] ? 'r' : 'n'}` : ''}
          paused={store.commandOpen}
          onTimeout={(ms) => store.triggerPressureTimeout(ms)}
        />
      {/if}

      <QuestionCard
        question={currentQuestion}
        mode="practice"
        enableShortcuts={true}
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

  .mobile-quickbar {
    display: none;
  }

  .filter-drawer {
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

  .auto-next-tag {
    color: var(--semantic-correct);
    font-weight: 700;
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
      gap: 10px;
    }
    .sidebar {
      position: static;
      max-height: none;
    }
    .sidebar-head {
      padding: 8px 12px;
      font-size: 12px;
    }
    .sidebar-list {
      flex-direction: row;
      overflow-x: auto;
      padding: 6px 8px;
      scroll-snap-type: x proximity;
    }
    .unit-nav-item {
      width: auto;
      min-width: 122px;
      padding: 6px 9px;
      flex-shrink: 0;
      scroll-snap-align: start;
    }
    .kbd-tip {
      display: none;
    }
  }

  @media (max-width: 768px) {
    .toolbar {
      padding: 9px 10px;
      gap: 8px;
    }

    .mobile-quickbar {
      display: flex;
      align-items: center;
      gap: 6px;
      overflow-x: auto;
      flex-wrap: nowrap;
    }

    .mobile-quickbar .chip,
    .mobile-quickbar .seg-toggle {
      flex-shrink: 0;
    }

    .mobile-quickbar .chip {
      padding: 6px 10px;
      font-size: 12.5px;
      min-height: 34px;
    }

    .filter-drawer {
      display: none;
      padding-top: 8px;
      border-top: 1px dashed var(--glass-border);
    }

    .filter-drawer.is-open {
      display: flex;
    }

    .desktop-only-controls {
      display: none;
    }

    .focus-bar {
      font-size: 12.5px;
    }

    .focus-nav {
      gap: 8px;
    }

    .focus-nav .btn {
      min-height: 44px;
      padding: 10px 14px;
    }

    .q-dot {
      height: 36px;
    }
  }
</style>
