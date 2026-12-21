<script lang="ts">
  import { UNIT_BY_ID } from '../data/units';
  import { QUESTION_BY_ID } from '../lib/bank';
  import { formatAnswer, formatUserAnswer, getTypeShort } from '../lib/quiz-engine';
  import { isConfirmKey, isTypingTarget } from '../lib/shortcuts';
  import { store } from '../lib/storage.svelte';
  import type { AnswerValue, MistakeRecord, QuestionType } from '../lib/types';
  import ExtremeCountdownBar from './ExtremeCountdownBar.svelte';
  import QuestionCard from './QuestionCard.svelte';

  let scope = $state<'active' | 'archived' | 'all'>('active');
  let typeFilter = $state<'all' | QuestionType>('all');
  let onlyRelapse = $state(false);
  let sortBy = $state<'recent' | 'wrongCount'>('recent');

  // 错题专项重练 / 归档抽查会话态
  let practiceIds = $state<string[] | null>(null);
  let practiceIdx = $state(0);
  let practiceAnswers = $state<Record<string, AnswerValue>>({});

  // 二次确认删除弹窗态
  let pendingDeleteId = $state<string | null>(null);

  const allMistakes = $derived(Object.values(store.data.mistakes));
  const activeCount = $derived(allMistakes.filter((m) => m.status === 'active').length);
  const archivedCount = $derived(allMistakes.filter((m) => m.status === 'archived').length);
  const relapseCount = $derived(allMistakes.filter((m) => m.relapseCount > 0).length);

  const filteredList = $derived.by(() => {
    let list = allMistakes.filter((m) => {
      const q = QUESTION_BY_ID[m.questionId];
      if (!q) return false;
      if (scope !== 'all' && m.status !== scope) return false;
      if (typeFilter !== 'all' && q.type !== typeFilter) return false;
      if (onlyRelapse && m.relapseCount === 0) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === 'wrongCount') return b.wrongCount - a.wrongCount || b.lastWrongAt - a.lastWrongAt;
      return (b.lastReviewAt ?? b.lastWrongAt) - (a.lastReviewAt ?? a.lastWrongAt);
    });
    return list;
  });

  function startDrill(list: MistakeRecord[]) {
    if (list.length === 0) return;
    practiceIds = list.map((m) => m.questionId);
    practiceIdx = 0;
    practiceAnswers = {};
  }

  function handleDrillAnswer(qid: string, ans: AnswerValue) {
    practiceAnswers = { ...practiceAnswers, [qid]: ans };
    store.submitMistakeReview(qid, ans);
  }

  function retryDrillQuestion(qid: string) {
    const next = { ...practiceAnswers };
    delete next[qid];
    practiceAnswers = next;
  }

  function confirmPermanentDelete() {
    if (!pendingDeleteId) return;
    store.deleteMistakePermanently(pendingDeleteId);
    if (practiceIds) {
      practiceIds = practiceIds.filter((id) => id !== pendingDeleteId);
      if (practiceIds.length === 0) practiceIds = null;
      else if (practiceIdx >= practiceIds.length) practiceIdx = practiceIds.length - 1;
    }
    pendingDeleteId = null;
  }

  const drillQuestion = $derived(
    practiceIds && practiceIds[practiceIdx] ? QUESTION_BY_ID[practiceIds[practiceIdx]] : null,
  );
  const drillRecord = $derived(
    drillQuestion ? store.data.mistakes[drillQuestion.id] : null,
  );

  function onDrillKeydown(e: KeyboardEvent) {
    if (e.defaultPrevented || !store.data.prefs.shortcutsEnabled || store.commandOpen || !practiceIds || !drillQuestion) return;
    if (isTypingTarget(e.target)) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (practiceIdx > 0) practiceIdx--;
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (practiceIdx < practiceIds.length - 1) practiceIdx++;
    } else if (
      practiceAnswers[drillQuestion.id] !== undefined &&
      (isConfirmKey(e) || e.key === ' ')
    ) {
      e.preventDefault();
      if (practiceIdx < practiceIds.length - 1) practiceIdx++;
    }
  }
</script>

<svelte:window onkeydown={onDrillKeydown} />

{#if practiceIds && drillQuestion && drillRecord}
  <section class="drill-wrap">
    <div class="drill-bar glass-panel">
      <div>
        <span class="badge {drillRecord.status === 'archived' ? 'badge-archived' : 'badge-active'}">
          {drillRecord.status === 'archived' ? '归档库复盘抽查' : '待攻克错题重练'}
        </span>
        <span class="mono drill-progress">第 {practiceIdx + 1} / {practiceIds.length} 题</span>
      </div>
      <div class="drill-actions">
        {#if drillRecord.status === 'active'}
          <button
            type="button"
            class="btn btn-archive btn-xs"
            onclick={() => store.archiveMistake(drillQuestion.id)}
          >
            手动归档沉淀
          </button>
        {:else}
          <button
            type="button"
            class="btn btn-glass btn-xs"
            onclick={() => store.restoreMistake(drillQuestion.id)}
          >
            移回待攻克
          </button>
        {/if}
        <button type="button" class="btn btn-glass btn-sm" onclick={() => (practiceIds = null)}>
          退出练习
        </button>
      </div>
    </div>

    <div class="drill-meta glass-surface">
      <span>累计错 <strong class="mono">{drillRecord.wrongCount}</strong> 次</span>
      <span>复习对 <strong class="mono">{drillRecord.reviewCorrectCount}</strong> 次</span>
      <span>当前连对 <strong class="mono">{drillRecord.consecutiveCorrect}</strong> 次</span>
      {#if drillRecord.lastWrongAnswer !== null}
        <span>
          上次错选：<strong class="mono err-txt">{formatUserAnswer(drillQuestion.type, drillRecord.lastWrongAnswer)}</strong>
        </span>
      {/if}
    </div>

    {#if store.data.prefs.pressureLevel === 3}
      <ExtremeCountdownBar
        active={practiceAnswers[drillQuestion.id] === undefined}
        questionKey={`mistake:${drillQuestion.id}:${practiceIdx}`}
        paused={store.commandOpen}
        onTimeout={(ms) => store.triggerPressureTimeout(ms)}
      />
    {/if}

    <QuestionCard
      question={drillQuestion}
      mode="mistake"
      enableShortcuts={true}
      userAnswer={practiceAnswers[drillQuestion.id]}
      revealed={practiceAnswers[drillQuestion.id] !== undefined}
      onAnswer={(ans) => handleDrillAnswer(drillQuestion.id, ans)}
      onRetry={() => retryDrillQuestion(drillQuestion.id)}
    />

    <div class="drill-nav">
      <button
        type="button"
        class="btn btn-glass"
        disabled={practiceIdx <= 0}
        onclick={() => practiceIdx--}
      >
        ← 上一题
      </button>
      {#if practiceIdx < practiceIds.length - 1}
        <button type="button" class="btn btn-primary" onclick={() => practiceIdx++}>
          下一题 →
        </button>
      {:else}
        <button type="button" class="btn btn-primary" onclick={() => (practiceIds = null)}>
          完成本轮复盘 ✓
        </button>
      {/if}
    </div>
  </section>
{:else}
  <section class="mistakes-wrap">
    <div class="summary-grid">
      <button
        type="button"
        class="sum-card glass-panel {scope === 'active' ? 'is-selected' : ''}"
        onclick={() => (scope = 'active')}
      >
        <span class="sum-label">待攻克错题（Active）</span>
        <strong class="sum-num mono err-txt">{activeCount}</strong>
        <span class="sum-sub">优先重练，连对达标自动沉淀归档</span>
      </button>

      <button
        type="button"
        class="sum-card glass-panel {scope === 'archived' ? 'is-selected' : ''}"
        onclick={() => (scope = 'archived')}
      >
        <span class="sum-label">已归档沉淀（Archived）</span>
        <strong class="sum-num mono arc-txt">{archivedCount}</strong>
        <span class="sum-sub">非手动删除永久保留 · 复错自动回流待攻克</span>
      </button>

      <button
        type="button"
        class="sum-card glass-panel {scope === 'all' ? 'is-selected' : ''}"
        onclick={() => (scope = 'all')}
      >
        <span class="sum-label">全部错题资产</span>
        <strong class="sum-num mono">{allMistakes.length}</strong>
        <span class="sum-sub">
          其中复发错题 <strong class="mono">{relapseCount}</strong> 题
        </span>
      </button>
    </div>

    <div class="rule-card glass-panel">
      <div class="rule-copy">
        <h3>🗂️ 错题永久沉淀规则</h3>
        <p>
          <strong>做对绝不直接删除！</strong>待攻克错题连对达标或手动归档后自动转入
          <strong>「已归档沉淀」</strong>永久留存；后续复错自动回流待攻克。当前自动归档阈值：
          <strong class="mono">
            {store.data.prefs.autoArchiveThreshold === 0
              ? '仅手动归档'
              : `连对 ${store.data.prefs.autoArchiveThreshold} 次`}
          </strong>
        </p>
      </div>
      <button
        type="button"
        class="btn btn-glass btn-xs"
        onclick={() => (store.activeTab = 'settings')}
      >
        ⚙️ 去设置调整阈值
      </button>
    </div>

    <div class="list-toolbar glass-panel">
      <div class="chip-group no-scrollbar">
        {#each [
          { v: 'all', l: '全部题型' },
          { v: 'j', l: '判断' },
          { v: 's', l: '单选' },
          { v: 'm', l: '多选' },
        ] as opt}
          <button
            type="button"
            class="chip {typeFilter === opt.v ? 'active' : ''}"
            onclick={() => (typeFilter = opt.v as 'all' | QuestionType)}
          >
            {opt.l}
          </button>
        {/each}

        <button
          type="button"
          class="chip {onlyRelapse ? 'active' : ''}"
          onclick={() => (onlyRelapse = !onlyRelapse)}
        >
          🔥 仅看复发错题 ({relapseCount})
        </button>

        <button
          type="button"
          class="chip"
          onclick={() => (sortBy = sortBy === 'recent' ? 'wrongCount' : 'recent')}
        >
          排序：{sortBy === 'recent' ? '最近活跃' : '错次最多'}
        </button>
      </div>

      <button
        type="button"
        class="btn btn-primary btn-sm"
        disabled={filteredList.length === 0}
        onclick={() => startDrill(filteredList)}
      >
        {scope === 'archived'
          ? `🔁 抽查复盘归档库 (${filteredList.length})`
          : `⚡ 开始重练当前列表 (${filteredList.length})`}
      </button>
    </div>

    {#if filteredList.length === 0}
      <div class="empty-card glass-panel">
        {#if scope === 'active'}
          <p>🎉 当前「待攻克」队列为空！</p>
          <span class="empty-sub">
            {archivedCount > 0
              ? `你已有 ${archivedCount} 道沉淀错题永久保存在「已归档沉淀」中，可随时切过去抽查复盘。`
              : '去刷题或参加模拟考，答错的题目会自动沉淀到这里。'}
          </span>
        {:else if scope === 'archived'}
          <p>暂无已归档沉淀的错题</p>
          <span class="empty-sub">待攻克错题连续答对达标或手动归档后，会永久留存在这里。</span>
        {:else}
          <p>错题沉淀库还是空的</p>
        {/if}
      </div>
    {:else}
      <div class="mistake-list">
        {#each filteredList as rec (rec.questionId)}
          {@const q = QUESTION_BY_ID[rec.questionId]}
          {@const u = q ? UNIT_BY_ID[q.unitId] : null}
          {#if q}
            <article class="m-card glass-surface">
              <div class="m-top">
                <div class="m-badges">
                  <span class="badge {rec.status === 'archived' ? 'badge-archived' : 'badge-active'}">
                    {rec.status === 'archived' ? '已沉淀归档' : '待攻克'}
                  </span>
                  <span class="badge badge-{q.type}">{getTypeShort(q.type)}</span>
                  <span class="mono m-id">{q.id.toUpperCase()}</span>
                  {#if u}
                    <span class="m-unit">{u.code} {u.shortTitle}</span>
                  {/if}
                  <span class="m-stat mono">
                    错 {rec.wrongCount} 次 · 复习对 {rec.reviewCorrectCount} 次 · 连对 {rec.consecutiveCorrect}
                  </span>
                  {#if rec.relapseCount > 0}
                    <span class="badge badge-active">复发 ×{rec.relapseCount}</span>
                  {/if}
                </div>

                <div class="m-actions">
                  <button
                    type="button"
                    class="btn btn-glass btn-xs"
                    onclick={() => startDrill([rec])}
                  >
                    单题重练
                  </button>
                  {#if rec.status === 'active'}
                    <button
                      type="button"
                      class="btn btn-archive btn-xs"
                      onclick={() => store.archiveMistake(rec.questionId)}
                    >
                      归档沉淀
                    </button>
                  {:else}
                    <button
                      type="button"
                      class="btn btn-glass btn-xs"
                      onclick={() => store.restoreMistake(rec.questionId)}
                    >
                      移回待攻克
                    </button>
                  {/if}
                  <button
                    type="button"
                    class="btn btn-danger btn-xs"
                    onclick={() => (pendingDeleteId = rec.questionId)}
                  >
                    永久删除
                  </button>
                </div>
              </div>

              <div class="m-stem">{q.stem}</div>

              <div class="m-ans-row">
                <span class="ans-ok">标准答案：<strong class="mono">{formatAnswer(q)}</strong></span>
                {#if rec.lastWrongAnswer !== null}
                  <span class="ans-bad">最近错选：<strong class="mono">{formatUserAnswer(q.type, rec.lastWrongAnswer)}</strong></span>
                {/if}
                {#if rec.archivedAt}
                  <span class="ans-time mono">归档于 {new Date(rec.archivedAt).toLocaleDateString()}</span>
                {/if}
              </div>

              {#if rec.note}
                <div class="m-note">📝 错因笔记：{rec.note}</div>
              {/if}
            </article>
          {/if}
        {/each}
      </div>
    {/if}
  </section>
{/if}

{#if pendingDeleteId}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="modal-mask" onclick={() => (pendingDeleteId = null)}>
    <div class="modal-box glass-panel-elevated" onclick={(e) => e.stopPropagation()}>
      <h3>确认永久删除该条错题沉淀？</h3>
      <p>
        题目 <strong class="mono">{pendingDeleteId.toUpperCase()}</strong> 删除后将无法恢复。如果只是已经掌握，建议点击
        <strong>「归档沉淀」</strong> 永久保留记录而不是物理删除。
      </p>
      <div class="modal-btns">
        <button type="button" class="btn btn-glass btn-sm" onclick={() => (pendingDeleteId = null)}>
          取消
        </button>
        {#if store.data.mistakes[pendingDeleteId]?.status === 'active'}
          <button
            type="button"
            class="btn btn-archive btn-sm"
            onclick={() => {
              if (pendingDeleteId) store.archiveMistake(pendingDeleteId);
              pendingDeleteId = null;
            }}
          >
            改为归档沉淀
          </button>
        {/if}
        <button type="button" class="btn btn-danger btn-sm" onclick={confirmPermanentDelete}>
          确认永久删除
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .mistakes-wrap,
  .drill-wrap {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .summary-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
  }

  .sum-card {
    padding: 18px 20px;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .sum-card.is-selected {
    border-color: var(--accent);
    box-shadow: var(--glass-hover-shadow), var(--glass-highlight);
  }

  .sum-label {
    font-size: 13px;
    font-weight: 700;
    color: var(--foreground-secondary);
  }

  .sum-num {
    font-size: 30px;
    font-weight: 800;
    line-height: 1.15;
  }

  .err-txt {
    color: var(--semantic-wrong);
  }

  .arc-txt {
    color: var(--semantic-archive);
  }

  .sum-sub {
    font-size: 12px;
    color: var(--foreground-muted);
  }

  .rule-card {
    padding: 16px 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
  }

  .rule-copy {
    flex: 1;
    min-width: 240px;
  }

  .rule-copy h3 {
    font-size: 14.5px;
    margin-bottom: 3px;
  }

  .rule-copy p {
    font-size: 13px;
    color: var(--foreground-secondary);
    line-height: 1.65;
  }

  .list-toolbar {
    padding: 12px 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .chip-group {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .mistake-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .m-card {
    padding: 16px 18px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .m-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    flex-wrap: wrap;
  }

  .m-badges {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }

  .m-id {
    font-size: 12px;
    font-weight: 700;
    color: var(--accent);
  }

  .m-unit,
  .m-stat {
    font-size: 12px;
    color: var(--foreground-muted);
  }

  .m-actions {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .m-stem {
    font-size: 15px;
    font-weight: 600;
    line-height: 1.65;
  }

  .m-ans-row {
    display: flex;
    gap: 16px;
    flex-wrap: wrap;
    font-size: 13px;
  }

  .ans-ok {
    color: var(--semantic-correct);
  }
  .ans-bad {
    color: var(--semantic-wrong);
  }
  .ans-time {
    color: var(--foreground-muted);
    margin-left: auto;
  }

  .m-note {
    padding: 8px 12px;
    border-radius: var(--radius-sm);
    background: var(--accent-softer);
    border: 1px solid var(--glass-border);
    font-size: 13px;
    color: var(--foreground-secondary);
  }

  .drill-bar {
    padding: 14px 18px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .drill-progress {
    margin-left: 10px;
    font-size: 13.5px;
    font-weight: 700;
  }

  .drill-actions {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .drill-meta {
    padding: 10px 16px;
    display: flex;
    gap: 18px;
    flex-wrap: wrap;
    font-size: 13px;
    color: var(--foreground-secondary);
  }

  .drill-nav {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }

  .empty-card {
    padding: 40px 20px;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: center;
  }

  .empty-sub {
    font-size: 13px;
    color: var(--foreground-muted);
  }

  .modal-mask {
    position: fixed;
    inset: 0;
    z-index: 220;
    background: oklch(0.10 0.01 var(--hue) / 0.50);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .modal-box {
    width: 100%;
    max-width: 440px;
    padding: 22px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .modal-box h3 {
    font-size: 17px;
  }

  .modal-box p {
    font-size: 13.5px;
    color: var(--foreground-secondary);
    line-height: 1.65;
  }

  .modal-btns {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 6px;
  }

  @media (max-width: 720px) {
    .mistakes-wrap,
    .drill-wrap {
      gap: 12px;
    }
    .summary-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }
    .sum-card {
      padding: 12px 10px;
      align-items: center;
      text-align: center;
      gap: 3px;
    }
    .sum-label {
      font-size: 11.5px;
      line-height: 1.3;
    }
    .sum-num {
      font-size: 22px;
    }
    .sum-sub {
      display: none;
    }
    .rule-card {
      padding: 13px 14px;
      gap: 10px;
    }
    .list-toolbar {
      padding: 10px 12px;
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
    }
    .list-toolbar .chip-group {
      flex-wrap: nowrap;
      overflow-x: auto;
      padding-bottom: 2px;
    }
    .list-toolbar .chip-group .chip {
      flex-shrink: 0;
      padding: 5px 10px;
      font-size: 12.5px;
    }
    .list-toolbar .btn {
      width: 100%;
      min-height: 42px;
    }
    .m-card {
      padding: 13px 14px;
    }
    .m-actions .btn {
      min-height: 34px;
      padding: 5px 10px;
    }
    .ans-time {
      margin-left: 0;
    }
    .drill-bar {
      padding: 11px 13px;
    }
    .drill-meta {
      padding: 9px 12px;
      gap: 8px 14px;
      font-size: 12px;
    }
    .drill-nav .btn {
      min-height: 44px;
    }
  }
</style>
