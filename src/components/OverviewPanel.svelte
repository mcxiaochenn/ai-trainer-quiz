<script lang="ts">
  import { UNITS, UNIT_BY_ID } from '../data/units';
  import { BANK, QUESTIONS } from '../lib/bank';
  import { store } from '../lib/storage.svelte';

  const stats = $derived.by(() => {
    const practicedIds = Object.keys(store.data.practice);
    let totalAttempts = 0;
    let totalCorrect = 0;
    let highTotal = 0;
    let highDone = 0;

    for (const q of QUESTIONS) {
      const u = UNIT_BY_ID[q.unitId];
      const isHigh = u?.relevance === 'high';
      if (isHigh) highTotal++;
      const st = store.data.practice[q.id];
      if (st) {
        totalAttempts += st.attempts;
        totalCorrect += st.correct;
        if (isHigh) highDone++;
      }
    }

    const mistakes = Object.values(store.data.mistakes);
    const activeMistakes = mistakes.filter((m) => m.status === 'active').length;
    const archivedMistakes = mistakes.filter((m) => m.status === 'archived').length;
    const relapseMistakes = mistakes.filter((m) => m.relapseCount > 0).length;

    return {
      doneCount: practicedIds.length,
      total: QUESTIONS.length,
      accuracy: totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0,
      highTotal,
      highDone,
      activeMistakes,
      archivedMistakes,
      relapseMistakes,
      bookmarkCount: Object.keys(store.data.bookmarks).length,
      examCount: store.data.examHistory.length,
      bestExamScore: store.data.examHistory.length
        ? Math.max(...store.data.examHistory.map((e) => e.score))
        : null,
    };
  });

  const unitCards = $derived.by(() => {
    return UNITS.map((u) => {
      const qs = QUESTIONS.filter((q) => q.unitId === u.id);
      let done = 0;
      let lastOk = 0;
      let activeErr = 0;
      let archivedErr = 0;
      for (const q of qs) {
        const st = store.data.practice[q.id];
        if (st) {
          done++;
          if (st.lastCorrect) lastOk++;
        }
        const m = store.data.mistakes[q.id];
        if (m?.status === 'active') activeErr++;
        else if (m?.status === 'archived') archivedErr++;
      }
      return {
        unit: u,
        total: qs.length,
        done,
        pct: Math.round((done / qs.length) * 100),
        acc: done ? Math.round((lastOk / done) * 100) : null,
        activeErr,
        archivedErr,
      };
    });
  });
</script>

<section class="overview">
  <div class="hero glass-panel">
    <div class="hero-copy">
      <div class="hero-kicker">
        <span class="badge badge-exam">Astro 5 · Dusklight</span>
        <span class="badge badge-errata">24 处冲突已勘误统一</span>
      </div>
      <h1>人工智能训练师三级 · 备赛刷题工作台</h1>
      <p>
        统一权威题库 <strong>{BANK.counts.total} 题</strong>（含官方模拟卷 <strong>{BANK.counts.officialExam} 题</strong> 同源映射）。
        刷题错题自动沉淀，连对达标转入<strong>永久归档</strong>而非删除；支持全量带答案阅览、多词检索与快捷键刷题。
      </p>
      <div class="hero-cta">
        <button type="button" class="btn btn-primary" onclick={() => store.jumpToPracticeUnit('all')}>
          ⚡ 开始智能刷题
        </button>
        <button type="button" class="btn btn-glass" onclick={() => store.jumpToBrowse('', 'all')}>
          📖 题库阅览（含答案）
        </button>
        <button type="button" class="btn btn-glass" onclick={() => (store.activeTab = 'exam')}>
          📝 进入模拟考
        </button>
        {#if stats.activeMistakes > 0}
          <button type="button" class="btn btn-archive" onclick={() => (store.activeTab = 'mistakes')}>
            🗂️ 攻克错题 ({stats.activeMistakes})
          </button>
        {/if}
      </div>
    </div>

    <div class="hero-metrics">
      <div class="metric-box">
        <span class="metric-label">总刷题覆盖</span>
        <strong class="metric-val mono">{stats.doneCount}<span>/{stats.total}</span></strong>
        <div class="progress-track">
          <div class="progress-fill" style="width: {(stats.doneCount / stats.total) * 100}%"></div>
        </div>
        <span class="metric-sub">累计正确率 {stats.accuracy}%</span>
      </div>

      <div class="metric-box">
        <span class="metric-label">世赛高相关核心</span>
        <strong class="metric-val mono">{stats.highDone}<span>/{stats.highTotal}</span></strong>
        <div class="progress-track">
          <div class="progress-fill" style="width: {(stats.highDone / stats.highTotal) * 100}%"></div>
        </div>
        <span class="metric-sub">单元 05、06、08–15（10 单元）</span>
      </div>

      <div class="metric-box">
        <span class="metric-label">错题沉淀库</span>
        <strong class="metric-val mono">
          {stats.activeMistakes}<span> 待攻克</span>
        </strong>
        <span class="metric-sub">
          已永久归档沉淀 <strong class="mono">{stats.archivedMistakes}</strong> 题
          {#if stats.relapseMistakes > 0}· 复发 {stats.relapseMistakes}{/if}
        </span>
      </div>

      <div class="metric-box">
        <span class="metric-label">模拟考与收藏</span>
        <strong class="metric-val mono">
          {stats.bestExamScore !== null ? `${stats.bestExamScore.toFixed(1)}分` : '--'}
        </strong>
        <span class="metric-sub">
          模考 {stats.examCount} 次 · 收藏 {stats.bookmarkCount} 题
        </span>
      </div>
    </div>
  </div>

  <div class="section-head">
    <div>
      <h2>20 个知识单元掌握矩阵</h2>
      <p>每个单元含 15 判断 + 15 单选 + 15 多选（共 45 题）。点击卡片直接进入该单元刷题或阅览。</p>
    </div>
    <div class="legend">
      <span class="badge badge-high">世赛高相关（10 单元）</span>
      <span class="badge badge-exam">中相关（5 单元）</span>
      <span class="badge">通用/低相关（5 单元）</span>
    </div>
  </div>

  <div class="unit-grid">
    {#each unitCards as item}
      <div class="unit-card glass-surface">
        <div class="unit-top">
          <span class="mono unit-code">{item.unit.code}</span>
          {#if item.unit.relevance === 'high'}
            <span class="badge badge-high">高相关</span>
          {:else if item.unit.relevance === 'medium'}
            <span class="badge badge-exam">中相关</span>
          {:else}
            <span class="badge">通用</span>
          {/if}
          <span class="mono unit-pct">{item.done}/{item.total}</span>
        </div>

        <h3 class="unit-title">{item.unit.title}</h3>
        <div class="progress-track">
          <div class="progress-fill" style="width: {item.pct}%"></div>
        </div>

        <div class="unit-foot">
          <div class="unit-meta">
            {#if item.acc !== null}
              <span class="mono">正确 {item.acc}%</span>
            {:else}
              <span>尚未开始</span>
            {/if}
            {#if item.activeErr > 0}
              <span class="err-tag mono">待攻克 {item.activeErr}</span>
            {/if}
            {#if item.archivedErr > 0}
              <span class="arc-tag mono">沉淀 {item.archivedErr}</span>
            {/if}
          </div>
          <div class="unit-btns">
            <button
              type="button"
              class="btn btn-ghost btn-xs"
              onclick={() => store.jumpToBrowse('', item.unit.id)}
            >
              阅览
            </button>
            <button
              type="button"
              class="btn btn-glass btn-xs"
              onclick={() => store.jumpToPracticeUnit(item.unit.id)}
            >
              刷题 →
            </button>
          </div>
        </div>
      </div>
    {/each}
  </div>
</section>

<style>
  .overview {
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .hero {
    padding: 28px;
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    gap: 24px;
    align-items: center;
  }

  .hero-kicker {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }

  .hero h1 {
    font-family: var(--font-sans-bold);
    font-size: clamp(22px, 2.8vw, 30px);
    line-height: 1.25;
    margin-bottom: 10px;
    letter-spacing: -0.01em;
  }

  .hero p {
    font-size: 14.5px;
    color: var(--foreground-secondary);
    line-height: 1.75;
    margin-bottom: 18px;
  }

  .hero-cta {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .hero-metrics {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .metric-box {
    padding: 16px;
    border-radius: var(--radius-md);
    background: var(--surface-subtle);
    border: 1px solid var(--glass-border);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .metric-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--foreground-secondary);
  }

  .metric-val {
    font-size: 24px;
    font-weight: 800;
    color: var(--foreground);
    line-height: 1.2;
  }

  .metric-val span {
    font-size: 13px;
    font-weight: 600;
    color: var(--foreground-muted);
  }

  .metric-sub {
    font-size: 12px;
    color: var(--foreground-muted);
  }

  .section-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
  }

  .section-head h2 {
    font-size: 19px;
    font-family: var(--font-sans-bold);
  }

  .section-head p {
    font-size: 13.5px;
    color: var(--foreground-secondary);
    margin-top: 2px;
  }

  .legend {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .unit-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 14px;
  }

  .unit-card {
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .unit-top {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .unit-code {
    font-size: 12px;
    font-weight: 700;
    color: var(--accent);
    padding: 2px 7px;
    border-radius: var(--radius-xs);
    background: var(--accent-softer);
  }

  .unit-pct {
    margin-left: auto;
    font-size: 12px;
    color: var(--foreground-muted);
  }

  .unit-title {
    font-size: 14.5px;
    font-weight: 700;
    line-height: 1.45;
    min-height: 42px;
  }

  .unit-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 2px;
  }

  .unit-meta {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 12px;
    color: var(--foreground-muted);
  }

  .err-tag {
    color: var(--semantic-wrong);
    font-weight: 600;
  }

  .arc-tag {
    color: var(--semantic-archive);
    font-weight: 600;
  }

  .unit-btns {
    display: flex;
    gap: 4px;
  }

  @media (max-width: 960px) {
    .hero {
      grid-template-columns: 1fr;
      padding: 20px;
    }
  }

  @media (max-width: 640px) {
    .overview {
      gap: 16px;
    }
    .hero {
      padding: 16px;
      gap: 16px;
    }
    .hero h1 {
      font-size: 20px;
    }
    .hero p {
      font-size: 13.5px;
      line-height: 1.65;
      margin-bottom: 14px;
    }
    .hero-cta {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .hero-cta .btn {
      width: 100%;
      min-height: 44px;
      padding: 9px 10px;
      font-size: 13px;
    }
    .hero-metrics {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .metric-box {
      padding: 12px;
      gap: 4px;
    }
    .metric-val {
      font-size: 20px;
    }
    .metric-sub {
      font-size: 11px;
    }
    .section-head h2 {
      font-size: 17px;
    }
    .unit-grid {
      grid-template-columns: 1fr;
      gap: 10px;
    }
    .unit-card {
      padding: 13px 14px;
      gap: 8px;
    }
    .unit-title {
      min-height: auto;
      font-size: 14px;
    }
    .unit-btns .btn {
      min-height: 34px;
      padding: 5px 10px;
    }
  }
</style>
