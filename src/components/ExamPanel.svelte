<script lang="ts">
  import { UNIT_BY_ID } from '../data/units';
  import { OFFICIAL_EXAM_IDS, QUESTIONS, QUESTION_BY_ID } from '../lib/bank';
  import {
    calcExamScore,
    checkAnswer,
    findNextQuestionIndex,
    generateStratifiedExam,
  } from '../lib/quiz-engine';
  import { isTypingTarget } from '../lib/shortcuts';
  import { store } from '../lib/storage.svelte';
  import type { AnswerValue, ExamDraft, ExamRecord } from '../lib/types';
  import QuestionCard from './QuestionCard.svelte';

  let activeDraft = $state<ExamDraft | null>(null);
  let reviewingRecord = $state<ExamRecord | null>(null);
  let reviewIdx = $state(0);
  let reviewOnlyWrong = $state(false);
  let showCustomBox = $state(false);
  let examSkipAnswered = $state(false);

  // 自定义专项小测参数
  let customScope = $state<'all' | 'high'>('high');
  let customJ = $state(10);
  let customS = $state(20);
  let customM = $state(5);
  let customMins = $state(25);

  let timerHandle: ReturnType<typeof setInterval> | null = null;

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function startTimer() {
    stopTimer();
    timerHandle = setInterval(() => {
      if (!activeDraft) {
        stopTimer();
        return;
      }
      if (activeDraft.remainingSec <= 1) {
        activeDraft = { ...activeDraft, remainingSec: 0 };
        stopTimer();
        doSubmit(true);
      } else {
        activeDraft = { ...activeDraft, remainingSec: activeDraft.remainingSec - 1 };
        // 每 10 秒同步草稿到 localStorage 防刷新丢进度
        if (activeDraft.remainingSec % 10 === 0) {
          store.saveExamDraft(activeDraft);
        }
      }
    }, 1000);
  }

  $effect(() => {
    return () => stopTimer();
  });

  function beginDraft(draft: ExamDraft) {
    activeDraft = draft;
    reviewingRecord = null;
    store.saveExamDraft(draft);
    startTimer();
  }

  function startOfficialExam() {
    beginDraft({
      id: `exam-${Date.now()}`,
      mode: 'official',
      label: '官方模拟试卷（190 题 · 已统一勘误）',
      startedAt: Date.now(),
      durationSec: 90 * 60,
      remainingSec: 90 * 60,
      questionIds: [...OFFICIAL_EXAM_IDS],
      answers: {},
      marked: {},
      currentIdx: 0,
    });
  }

  function startRandomExam() {
    const picked = generateStratifiedExam(QUESTIONS, { j: 40, s: 140, m: 10 });
    beginDraft({
      id: `exam-${Date.now()}`,
      mode: 'random',
      label: '全真随机模拟卷（20 单元分层抽样）',
      startedAt: Date.now(),
      durationSec: 90 * 60,
      remainingSec: 90 * 60,
      questionIds: picked.map((q) => q.id),
      answers: {},
      marked: {},
      currentIdx: 0,
    });
  }

  function startCustomExam() {
    const picked = generateStratifiedExam(
      QUESTIONS,
      { j: customJ, s: customS, m: customM },
      customScope === 'high' ? (q) => UNIT_BY_ID[q.unitId]?.relevance === 'high' : undefined,
    );
    if (picked.length === 0) {
      store.notify('请至少选择 1 道题', 'warn');
      return;
    }
    showCustomBox = false;
    beginDraft({
      id: `exam-${Date.now()}`,
      mode: 'custom',
      label: `专项小测（${customScope === 'high' ? '世赛高相关' : '全题库'} · ${picked.length} 题）`,
      startedAt: Date.now(),
      durationSec: customMins * 60,
      remainingSec: customMins * 60,
      questionIds: picked.map((q) => q.id),
      answers: {},
      marked: {},
      currentIdx: 0,
    });
  }

  function resumeDraft() {
    if (!store.data.examDraft) return;
    activeDraft = { ...store.data.examDraft };
    startTimer();
  }

  function discardDraft() {
    if (!confirm('确定放弃未完成的暂存考卷？')) return;
    stopTimer();
    activeDraft = null;
    store.saveExamDraft(null);
  }

  function setExamAnswer(qid: string, ans: AnswerValue) {
    if (!activeDraft) return;
    const answers = { ...activeDraft.answers };
    if (Array.isArray(ans) && ans.length === 0) {
      delete answers[qid];
    } else {
      answers[qid] = ans;
    }
    activeDraft = { ...activeDraft, answers };
    store.saveExamDraft(activeDraft);
  }

  function toggleMark(qid: string) {
    if (!activeDraft) return;
    const marked = { ...activeDraft.marked };
    if (marked[qid]) delete marked[qid];
    else marked[qid] = true;
    activeDraft = { ...activeDraft, marked };
    store.saveExamDraft(activeDraft);
  }

  function setIdx(idx: number) {
    if (!activeDraft) return;
    activeDraft = {
      ...activeDraft,
      currentIdx: Math.max(0, Math.min(activeDraft.questionIds.length - 1, idx)),
    };
    store.saveExamDraft(activeDraft);
  }

  function examNext() {
    if (!activeDraft) return;
    const res = findNextQuestionIndex(
      activeDraft.questionIds,
      activeDraft.currentIdx,
      (id) => activeDraft!.answers[id] !== undefined,
      examSkipAnswered,
    );
    if (res.index >= 0) {
      setIdx(res.index);
      if (res.wrapped) {
        store.notify('已绕回前面未作答题目', 'info');
      }
      return;
    }
    if (examSkipAnswered) {
      store.notify(
        res.allAnswered ? '全部题目均已作答，可以检查标记或交卷 ✓' : '后面已无未作答题目',
        'success',
      );
    }
  }

  function doSubmit(autoTimeout = false) {
    if (!activeDraft) return;
    const qs = activeDraft.questionIds.map((id) => QUESTION_BY_ID[id]).filter(Boolean);
    const unanswered = qs.filter((q) => activeDraft!.answers[q.id] === undefined).length;

    if (!autoTimeout) {
      const msg =
        unanswered > 0
          ? `还有 ${unanswered} 题未作答，确认现在交卷吗？`
          : '全部题目已作答，确认交卷并生成成绩诊断报告？';
      if (!confirm(msg)) return;
    }

    stopTimer();
    const res = calcExamScore(qs, activeDraft.answers);
    const passScore = Number((res.maxScore * 0.6).toFixed(1));
    const record: ExamRecord = {
      id: activeDraft.id,
      mode: activeDraft.mode,
      label: activeDraft.label,
      ts: Date.now(),
      durationSec: activeDraft.durationSec,
      usedSec: Math.max(1, activeDraft.durationSec - activeDraft.remainingSec),
      score: res.score,
      maxScore: res.maxScore,
      passScore,
      correct: res.correct,
      wrong: res.wrong,
      unanswered: res.unanswered,
      questionIds: activeDraft.questionIds,
      answers: activeDraft.answers,
      marked: activeDraft.marked,
      unitBreakdown: res.unitBreakdown,
    };

    const wrongItems = qs
      .filter((q) => {
        const ua = activeDraft!.answers[q.id];
        return ua !== undefined && !checkAnswer(q, ua);
      })
      .map((q) => ({ questionId: q.id, answer: activeDraft!.answers[q.id] }));

    store.finalizeExam(record, wrongItems);
    activeDraft = null;
    reviewingRecord = record;
    reviewIdx = 0;
    reviewOnlyWrong = false;
    store.notify(
      `交卷完成：${record.score}/${record.maxScore} 分（${wrongItems.length} 道错题已沉淀入错题库）`,
      record.score >= record.passScore ? 'success' : 'warn',
    );
  }

  function fmtClock(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  const activeQuestion = $derived(
    activeDraft ? QUESTION_BY_ID[activeDraft.questionIds[activeDraft.currentIdx]] : null,
  );

  const activeAnsweredCount = $derived(
    activeDraft ? Object.keys(activeDraft.answers).length : 0,
  );

  const reviewIndices = $derived.by(() => {
    if (!reviewingRecord) return [];
    const ids = reviewingRecord.questionIds;
    if (!reviewOnlyWrong) return ids.map((_, idx) => idx);
    return ids
      .map((id, idx) => ({ id, idx }))
      .filter(({ id }) => {
        const q = QUESTION_BY_ID[id];
        const ua = reviewingRecord!.answers[id];
        return !q || ua === undefined || !checkAnswer(q, ua);
      })
      .map((x) => x.idx);
  });

  $effect(() => {
    if (reviewingRecord && reviewIndices.length > 0 && !reviewIndices.includes(reviewIdx)) {
      reviewIdx = reviewIndices[0];
    }
  });

  function onExamKeydown(e: KeyboardEvent) {
    if (
      e.defaultPrevented ||
      !store.data.prefs.shortcutsEnabled ||
      store.commandOpen ||
      !activeDraft ||
      !activeQuestion
    ) {
      return;
    }
    if (isTypingTarget(e.target)) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (activeDraft.currentIdx > 0) setIdx(activeDraft.currentIdx - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      examNext();
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      toggleMark(activeQuestion.id);
    }
  }
</script>

<svelte:window onkeydown={onExamKeydown} />

{#if activeDraft && activeQuestion}
  <section class="exam-active-grid">
    <div class="exam-main">
      <div class="exam-header glass-panel">
        <div>
          <div class="exam-name">{activeDraft.label}</div>
          <div class="exam-sub mono">
            第 {activeDraft.currentIdx + 1}/{activeDraft.questionIds.length} 题 · 已答 {activeAnsweredCount}/{activeDraft.questionIds.length}
          </div>
        </div>
        <div class="exam-right">
          <div class="clock-pill mono {activeDraft.remainingSec < 300 ? 'is-low' : ''}">
            ⏱ {fmtClock(activeDraft.remainingSec)}
          </div>
          <button type="button" class="btn btn-glass btn-sm" onclick={() => { stopTimer(); activeDraft = null; }}>
            暂存退出
          </button>
          <button type="button" class="btn btn-primary btn-sm" onclick={() => doSubmit(false)}>
            交卷 ✓
          </button>
        </div>
      </div>

      <QuestionCard
        question={activeQuestion}
        mode="exam"
        enableShortcuts={true}
        examIndex={activeDraft.currentIdx}
        userAnswer={activeDraft.answers[activeQuestion.id]}
        examMarked={Boolean(activeDraft.marked[activeQuestion.id])}
        onAnswer={(ans) => setExamAnswer(activeQuestion.id, ans)}
        onToggleMark={() => toggleMark(activeQuestion.id)}
      />

      <div class="exam-nav">
        <button
          type="button"
          class="btn btn-glass"
          disabled={activeDraft.currentIdx <= 0}
          onclick={() => setIdx(activeDraft!.currentIdx - 1)}
        >
          ← 上一题
        </button>

        <button
          type="button"
          class="chip {examSkipAnswered ? 'active' : ''}"
          onclick={() => (examSkipAnswered = !examSkipAnswered)}
          title="开启后点击下一题将自动跳过已作答题目，方便快速补完空白题"
        >
          ⏭ 跳过已答
        </button>

        {#if examSkipAnswered || activeDraft.currentIdx < activeDraft.questionIds.length - 1}
          <button
            type="button"
            class="btn btn-primary"
            onclick={examNext}
          >
            {examSkipAnswered ? '下一未答 →' : '下一题 →'}
          </button>
        {:else}
          <button type="button" class="btn btn-primary" onclick={() => doSubmit(false)}>
            完成并交卷 ✓
          </button>
        {/if}
      </div>
    </div>

    <aside class="exam-card-rail glass-panel">
      <div class="rail-head">
        <span>答题卡</span>
        <span class="mono">{activeAnsweredCount}/{activeDraft.questionIds.length}</span>
      </div>
      <div class="rail-legend">
        <span><i class="lg-dot is-done"></i>已答</span>
        <span><i class="lg-dot is-mark"></i>标记</span>
        <span><i class="lg-dot is-cur"></i>当前</span>
      </div>
      <div class="rail-dots">
        {#each activeDraft.questionIds as qid, idx}
          {@const done = activeDraft.answers[qid] !== undefined}
          {@const marked = Boolean(activeDraft.marked[qid])}
          <button
            type="button"
            class="r-dot mono {done ? 'is-done' : ''} {marked ? 'is-mark' : ''} {idx === activeDraft.currentIdx ? 'is-cur' : ''}"
            onclick={() => setIdx(idx)}
          >
            {idx + 1}
          </button>
        {/each}
      </div>
    </aside>
  </section>
{:else if reviewingRecord}
  {@const qid = reviewingRecord.questionIds[reviewIdx]}
  {@const revQ = QUESTION_BY_ID[qid]}
  {@const weakUnits = [...reviewingRecord.unitBreakdown]
    .filter((u) => u.wrong + u.unanswered > 0)
    .sort((a, b) => (b.wrong + b.unanswered) / b.total - (a.wrong + a.unanswered) / a.total)}

  <section class="review-wrap">
    <div class="report-card glass-panel">
      <div class="report-top">
        <div>
          <span class="badge {reviewingRecord.score >= reviewingRecord.passScore ? 'badge-high' : 'badge-active'}">
            {reviewingRecord.score >= reviewingRecord.passScore ? '✓ 通过' : '未及格'}（及格线 {reviewingRecord.passScore} 分）
          </span>
          <h2>{reviewingRecord.label}</h2>
          <p class="mono">
            得分 <strong>{reviewingRecord.score}</strong> / {reviewingRecord.maxScore} ·
            对 {reviewingRecord.correct} · 错 {reviewingRecord.wrong} · 未答 {reviewingRecord.unanswered} ·
            用时 {fmtClock(reviewingRecord.usedSec)}
          </p>
        </div>
        <div class="report-btns">
          <button
            type="button"
            class="chip {reviewOnlyWrong ? 'active' : ''}"
            onclick={() => (reviewOnlyWrong = !reviewOnlyWrong)}
          >
            {reviewOnlyWrong ? '仅看错题/未答' : '筛选错题/未答'}
          </button>
          <button type="button" class="btn btn-glass btn-sm" onclick={() => (reviewingRecord = null)}>
            返回考试中心
          </button>
        </div>
      </div>

      {#if weakUnits.length > 0}
        <div class="weak-box">
          <div class="weak-title">薄弱知识单元诊断（按失分率排序）</div>
          <div class="weak-pills">
            {#each weakUnits.slice(0, 6) as wu}
              {@const meta = UNIT_BY_ID[wu.unitId]}
              <button
                type="button"
                class="weak-pill"
                onclick={() => store.jumpToPracticeUnit(wu.unitId)}
              >
                <strong class="mono">{meta?.code}</strong> {meta?.shortTitle}
                <span class="mono err-txt">失 {wu.wrong + wu.unanswered}/{wu.total}</span>
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </div>

    {#if reviewIndices.length === 0}
      <div class="empty-card glass-panel">🎉 本次模拟考零错题，满分表现！</div>
    {:else if revQ}
      <QuestionCard
        question={revQ}
        mode="review"
        examIndex={reviewIdx}
        userAnswer={reviewingRecord.answers[revQ.id]}
      />
      <div class="exam-nav">
        <button
          type="button"
          class="btn btn-glass"
          disabled={reviewIndices.indexOf(reviewIdx) <= 0}
          onclick={() => {
            const pos = reviewIndices.indexOf(reviewIdx);
            if (pos > 0) reviewIdx = reviewIndices[pos - 1];
          }}
        >
          ← 上一题
        </button>
        <span class="mono">
          回看 {reviewIndices.indexOf(reviewIdx) + 1} / {reviewIndices.length}
        </span>
        <button
          type="button"
          class="btn btn-primary"
          disabled={reviewIndices.indexOf(reviewIdx) >= reviewIndices.length - 1}
          onclick={() => {
            const pos = reviewIndices.indexOf(reviewIdx);
            if (pos < reviewIndices.length - 1) reviewIdx = reviewIndices[pos + 1];
          }}
        >
          下一题 →
        </button>
      </div>
    {/if}
  </section>
{:else}
  <section class="exam-lobby">
    {#if store.data.examDraft}
      <div class="draft-banner glass-panel">
        <div>
          <span class="badge badge-errata">未完成考卷暂存</span>
          <h3>{store.data.examDraft.label}</h3>
          <p class="mono">
            已答 {Object.keys(store.data.examDraft.answers).length}/{store.data.examDraft.questionIds.length} 题 ·
            剩余 {fmtClock(store.data.examDraft.remainingSec)}
          </p>
        </div>
        <div class="draft-btns">
          <button type="button" class="btn btn-danger btn-sm" onclick={discardDraft}>放弃</button>
          <button type="button" class="btn btn-primary btn-sm" onclick={resumeDraft}>继续考试 →</button>
        </div>
      </div>
    {/if}

    <div class="mode-grid">
      <div class="mode-card glass-panel is-featured">
        <span class="badge badge-exam">权威同源</span>
        <h3>⭐ 官方模拟试卷</h3>
        <p>严格还原 190 题官方试卷（判断 40 × 0.5 分 + 单选 140 × 0.5 分 + 多选 10 × 1 分 = 100 分，90 分钟），已彻底修复全部 24 处答案/选项不一致。</p>
        <button type="button" class="btn btn-primary" onclick={startOfficialExam}>开始官方模拟</button>
      </div>

      <div class="mode-card glass-panel">
        <span class="badge badge-high">20 单元均衡</span>
        <h3>🎲 分层随机全真模拟</h3>
        <p>按 20 个知识单元均衡分层抽样组卷（判断 40 + 单选 140 + 多选 10，90 分钟），避免纯随机抽题偏科，每次刷卷覆盖全考点。</p>
        <button type="button" class="btn btn-glass" onclick={startRandomExam}>随机组卷开考</button>
      </div>

      <div class="mode-card glass-panel">
        <span class="badge badge-archived">碎片冲刺</span>
        <h3>🎯 自定义专项小测</h3>
        <p>可限定「仅世赛高相关 450 题」并自由指定题量与倒计时，适合每天 15–25 分钟快速热身检测薄弱模块。</p>
        <button type="button" class="btn btn-glass" onclick={() => (showCustomBox = !showCustomBox)}>
          {showCustomBox ? '收起配置' : '配置专项小测'}
        </button>
      </div>
    </div>

    {#if showCustomBox}
      <div class="custom-panel glass-panel">
        <h3>自定义专项小测配置</h3>
        <div class="custom-grid">
          <label>
            <span>抽题范围</span>
            <select class="glass-input" bind:value={customScope}>
              <option value="high">仅世赛高相关（10 单元 450 题）</option>
              <option value="all">全部题库（20 单元 900 题）</option>
            </select>
          </label>
          <label>
            <span>判断题数</span>
            <input class="glass-input mono" type="number" min="0" max="100" bind:value={customJ} />
          </label>
          <label>
            <span>单选题数</span>
            <input class="glass-input mono" type="number" min="0" max="150" bind:value={customS} />
          </label>
          <label>
            <span>多选题数</span>
            <input class="glass-input mono" type="number" min="0" max="50" bind:value={customM} />
          </label>
          <label>
            <span>限时（分钟）</span>
            <input class="glass-input mono" type="number" min="5" max="180" bind:value={customMins} />
          </label>
        </div>
        <button type="button" class="btn btn-primary" onclick={startCustomExam}>生成小测并开始</button>
      </div>
    {/if}

    <div class="history-card glass-panel">
      <div class="hist-head">
        <h3>📊 历史模考记录</h3>
        <span class="mono">{store.data.examHistory.length} 次</span>
      </div>
      {#if store.data.examHistory.length === 0}
        <p class="empty-txt">暂无模拟考记录，点击上方卡片开始第一场全真模考。</p>
      {:else}
        <div class="hist-list">
          {#each store.data.examHistory as rec}
            {@const pass = rec.score >= rec.passScore}
            <div class="hist-row">
              <div>
                <div class="hist-title">{rec.label}</div>
                <div class="hist-sub mono">
                  {new Date(rec.ts).toLocaleString()} · 对 {rec.correct} / 错 {rec.wrong} / 未答 {rec.unanswered} · 用时 {fmtClock(rec.usedSec)}
                </div>
              </div>
              <div class="hist-right">
                <span class="hist-score mono {pass ? 'is-pass' : 'is-fail'}">
                  {rec.score}/{rec.maxScore}
                </span>
                <button
                  type="button"
                  class="btn btn-glass btn-xs"
                  onclick={() => {
                    reviewingRecord = rec;
                    reviewIdx = 0;
                    reviewOnlyWrong = false;
                  }}
                >
                  诊断回顾
                </button>
                <button
                  type="button"
                  class="btn btn-danger btn-xs"
                  onclick={() => {
                    if (confirm('删除这条考试记录？（已沉淀的错题不会删除）')) {
                      store.deleteExamRecord(rec.id);
                    }
                  }}
                >
                  删除
                </button>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </section>
{/if}

<style>
  .exam-lobby,
  .review-wrap {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .draft-banner {
    padding: 18px 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
    border-color: var(--semantic-warn-border);
  }

  .draft-banner h3 {
    margin: 6px 0 2px;
    font-size: 16px;
  }

  .draft-banner p {
    font-size: 13px;
    color: var(--foreground-secondary);
  }

  .draft-btns {
    display: flex;
    gap: 8px;
  }

  .mode-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }

  .mode-card {
    padding: 22px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .mode-card.is-featured {
    border-color: var(--accent);
  }

  .mode-card h3 {
    font-size: 17px;
    font-family: var(--font-sans-bold);
  }

  .mode-card p {
    font-size: 13.5px;
    color: var(--foreground-secondary);
    line-height: 1.65;
    flex: 1;
  }

  .custom-panel {
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    align-items: flex-start;
  }

  .custom-grid {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 12px;
  }

  .custom-grid label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--foreground-secondary);
  }

  .history-card {
    padding: 20px;
  }

  .hist-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .empty-txt {
    font-size: 13.5px;
    color: var(--foreground-muted);
    padding: 12px 0;
  }

  .hist-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .hist-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    background: var(--surface-subtle);
    border: 1px solid var(--glass-border);
  }

  .hist-title {
    font-size: 14px;
    font-weight: 700;
  }

  .hist-sub {
    font-size: 12px;
    color: var(--foreground-muted);
    margin-top: 2px;
  }

  .hist-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .hist-score {
    font-size: 16px;
    font-weight: 800;
    margin-right: 4px;
  }

  .hist-score.is-pass {
    color: var(--semantic-correct);
  }
  .hist-score.is-fail {
    color: var(--semantic-wrong);
  }

  .exam-active-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 290px;
    gap: 18px;
    align-items: start;
  }

  .exam-main {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
  }

  .exam-header {
    padding: 14px 18px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .exam-name {
    font-size: 15px;
    font-weight: 700;
  }

  .exam-sub {
    font-size: 12.5px;
    color: var(--foreground-secondary);
  }

  .exam-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .clock-pill {
    padding: 6px 12px;
    border-radius: var(--radius-full);
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 800;
    font-size: 14px;
  }

  .clock-pill.is-low {
    background: var(--semantic-wrong-bg);
    color: var(--semantic-wrong);
  }

  .exam-nav {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .exam-card-rail {
    position: sticky;
    top: calc(var(--header-height) + 16px);
    max-height: calc(100vh - var(--header-height) - 32px);
    display: flex;
    flex-direction: column;
    padding: 14px;
    gap: 10px;
  }

  .rail-head {
    display: flex;
    justify-content: space-between;
    font-size: 13.5px;
    font-weight: 700;
  }

  .rail-legend {
    display: flex;
    gap: 12px;
    font-size: 11.5px;
    color: var(--foreground-muted);
  }

  .lg-dot {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 3px;
    margin-right: 4px;
  }
  .lg-dot.is-done { background: var(--semantic-correct); }
  .lg-dot.is-mark { background: var(--semantic-warn); }
  .lg-dot.is-cur { background: var(--accent); }

  .rail-dots {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 5px;
    overflow-y: auto;
    padding-right: 2px;
  }

  .r-dot {
    height: 30px;
    border-radius: var(--radius-xs);
    font-size: 11.5px;
    font-weight: 600;
    background: var(--surface-subtle);
    border: 1px solid var(--glass-border);
  }

  .r-dot.is-done {
    background: var(--semantic-correct-bg);
    border-color: var(--semantic-correct-border);
    color: var(--semantic-correct);
  }

  .r-dot.is-mark {
    box-shadow: 0 0 0 1.5px var(--semantic-warn);
  }

  .r-dot.is-cur {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .report-card {
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .report-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
    flex-wrap: wrap;
  }

  .report-top h2 {
    margin: 6px 0 4px;
    font-size: 19px;
  }

  .report-top p {
    font-size: 13.5px;
    color: var(--foreground-secondary);
  }

  .report-btns {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .weak-box {
    padding-top: 12px;
    border-top: 1px dashed var(--glass-border);
  }

  .weak-title {
    font-size: 12.5px;
    font-weight: 700;
    color: var(--foreground-secondary);
    margin-bottom: 8px;
  }

  .weak-pills {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .weak-pill {
    padding: 6px 11px;
    border-radius: var(--radius-sm);
    background: var(--surface-subtle);
    border: 1px solid var(--glass-border);
    font-size: 12.5px;
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }

  .weak-pill:hover {
    border-color: var(--accent);
  }

  .err-txt {
    color: var(--semantic-wrong);
    font-weight: 700;
  }

  .empty-card {
    padding: 36px;
    text-align: center;
    font-size: 15px;
  }

  @media (max-width: 960px) {
    .mode-grid {
      grid-template-columns: 1fr;
    }
    .exam-active-grid {
      grid-template-columns: 1fr;
    }
    .exam-card-rail {
      position: static;
      max-height: 280px;
    }
  }
</style>
