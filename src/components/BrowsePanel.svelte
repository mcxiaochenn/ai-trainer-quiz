<script lang="ts">
  import { UNITS, UNIT_BY_ID } from '../data/units';
  import { QUESTIONS } from '../lib/bank';
  import { matchesSearch, tokenizeSearch } from '../lib/quiz-engine';
  import { store } from '../lib/storage.svelte';
  import type { QuestionType } from '../lib/types';
  import QuestionCard from './QuestionCard.svelte';

  const PAGE_SIZE = 25;

  let query = $state('');
  let unitFilter = $state<number | 'all'>('all');
  let typeFilter = $state<'all' | QuestionType>('all');
  let tagFilter = $state<'all' | 'high' | 'official' | 'errata' | 'mistakes' | 'bookmarks'>('all');
  let hideAnswer = $state(false);
  let page = $state(1);

  // 响应从概览页或 Ctrl+K 传来的跳转查询
  $effect(() => {
    if (store.browseJumpQuery !== '') {
      query = store.browseJumpQuery;
      store.browseJumpQuery = '';
      page = 1;
    }
    if (store.browseJumpUnit !== 'all') {
      unitFilter = store.browseJumpUnit;
      store.browseJumpUnit = 'all';
      page = 1;
    }
  });

  const terms = $derived(tokenizeSearch(query));

  // 先按搜索词、题型和标签过滤（用于计算左侧 20 个单元各自的实时命中数）
  const baseMatched = $derived.by(() => {
    return QUESTIONS.filter((q) => {
      if (typeFilter !== 'all' && q.type !== typeFilter) return false;
      if (tagFilter === 'high' && UNIT_BY_ID[q.unitId]?.relevance !== 'high') return false;
      if (tagFilter === 'official' && !q.examRef) return false;
      if (tagFilter === 'errata' && !q.errata) return false;
      if (tagFilter === 'mistakes' && !store.data.mistakes[q.id]) return false;
      if (tagFilter === 'bookmarks' && !store.data.bookmarks[q.id]) return false;
      return matchesSearch(q, terms);
    });
  });

  const unitCounts = $derived.by(() => {
    const counts: Record<number, number> = {};
    for (const u of UNITS) counts[u.id] = 0;
    for (const q of baseMatched) counts[q.unitId]++;
    return counts;
  });

  const visibleList = $derived.by(() => {
    if (unitFilter === 'all') return baseMatched;
    return baseMatched.filter((q) => q.unitId === unitFilter);
  });

  const totalPages = $derived(Math.max(1, Math.ceil(visibleList.length / PAGE_SIZE)));

  $effect(() => {
    if (page > totalPages) page = totalPages;
  });

  const pagedItems = $derived(
    visibleList.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
  );

  function goPage(nextPage: number) {
    page = Math.max(1, Math.min(totalPages, nextPage));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
</script>

<section class="browse-layout">
  <aside class="index-sidebar glass-panel">
    <div class="sidebar-head">
      <span>分类目录索引</span>
      <span class="mono total-pill">{baseMatched.length}</span>
    </div>

    <div class="index-list no-scrollbar">
      <button
        type="button"
        class="idx-item {unitFilter === 'all' ? 'active' : ''}"
        onclick={() => {
          unitFilter = 'all';
          page = 1;
        }}
      >
        <span>全部 20 单元</span>
        <span class="mono">{baseMatched.length}</span>
      </button>

      {#each UNITS as u}
        {@const cnt = unitCounts[u.id]}
        <button
          type="button"
          class="idx-item {unitFilter === u.id ? 'active' : ''} {cnt === 0 ? 'is-zero' : ''}"
          onclick={() => {
            unitFilter = u.id;
            page = 1;
          }}
        >
          <span class="idx-name">
            <strong class="mono">{u.code}</strong> {u.shortTitle}
          </span>
          <span class="mono">{cnt}</span>
        </button>
      {/each}
    </div>
  </aside>

  <div class="browse-main">
    <div class="search-panel glass-panel">
      <div class="search-row">
        <div class="search-box">
          <span class="search-ico">🔍</span>
          <input
            type="text"
            class="glass-input search-input"
            placeholder="全文检索题干、选项、题号（如：数据白化 / DBSCAN / s-137 / es#59），空格支持多词 AND 匹配…"
            bind:value={query}
            oninput={() => (page = 1)}
          />
          {#if query}
            <button
              type="button"
              class="clear-btn"
              onclick={() => {
                query = '';
                page = 1;
              }}
              aria-label="清空搜索"
            >
              ✕
            </button>
          {/if}
        </div>

        <button
          type="button"
          class="btn {hideAnswer ? 'btn-primary' : 'btn-glass'}"
          onclick={() => (hideAnswer = !hideAnswer)}
          title="开启后默认遮挡答案，适合背题自测，点击单题即可揭晓"
        >
          {hideAnswer ? '🙈 背题遮挡中（点击恢复答案）' : '👁 一键遮挡答案背题'}
        </button>
      </div>

      <div class="filters-wrap">
        <div class="chip-group no-scrollbar">
          {#each [
            { v: 'all', l: '全部题型' },
            { v: 'j', l: '判断题' },
            { v: 's', l: '单选题' },
            { v: 'm', l: '多选题' },
          ] as opt}
            <button
              type="button"
              class="chip {typeFilter === opt.v ? 'active' : ''}"
              onclick={() => {
                typeFilter = opt.v as 'all' | QuestionType;
                page = 1;
              }}
            >
              {opt.l}
            </button>
          {/each}
        </div>

        <div class="chip-group no-scrollbar">
          {#each [
            { v: 'all', l: '全部' },
            { v: 'high', l: '世赛高相关 450' },
            { v: 'official', l: '官方模拟卷 190' },
            { v: 'errata', l: '已勘误 24' },
            { v: 'mistakes', l: '错题库内' },
            { v: 'bookmarks', l: '已收藏' },
          ] as opt}
            <button
              type="button"
              class="chip {tagFilter === opt.v ? 'active' : ''}"
              onclick={() => {
                tagFilter = opt.v as typeof tagFilter;
                page = 1;
              }}
            >
              {opt.l}
            </button>
          {/each}
        </div>
      </div>

      <div class="result-meta">
        <span>
          当前命中 <strong class="mono">{visibleList.length}</strong> 题
          {#if unitFilter !== 'all'}
            · {UNIT_BY_ID[unitFilter]?.code} {UNIT_BY_ID[unitFilter]?.title}
          {/if}
        </span>
        <span class="mono">第 {page} / {totalPages} 页</span>
      </div>
    </div>

    {#if pagedItems.length === 0}
      <div class="empty-card glass-panel">
        <p>未匹配到符合条件的题目</p>
        <button
          type="button"
          class="btn btn-glass btn-sm"
          onclick={() => {
            query = '';
            unitFilter = 'all';
            typeFilter = 'all';
            tagFilter = 'all';
            page = 1;
          }}
        >
          清空所有筛选
        </button>
      </div>
    {:else}
      <div class="browse-list">
        {#each pagedItems as q (q.id)}
          <QuestionCard
            question={q}
            mode="browse"
            surface="light"
            {hideAnswer}
            highlightTerms={terms}
          />
        {/each}
      </div>

      {#if totalPages > 1}
        <nav class="pager glass-panel" aria-label="分页导航">
          <button type="button" class="btn btn-glass btn-sm" disabled={page <= 1} onclick={() => goPage(page - 1)}>
            ← 上一页
          </button>
          <div class="pager-pages mono">
            第 <strong>{page}</strong> / {totalPages} 页（共 {visibleList.length} 题）
          </div>
          <button
            type="button"
            class="btn btn-glass btn-sm"
            disabled={page >= totalPages}
            onclick={() => goPage(page + 1)}
          >
            下一页 →
          </button>
        </nav>
      {/if}
    {/if}
  </div>
</section>

<style>
  .browse-layout {
    display: grid;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
    gap: 18px;
    align-items: start;
  }

  .index-sidebar {
    position: sticky;
    top: calc(var(--header-height) + 16px);
    max-height: calc(100vh - var(--header-height) - 32px);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .sidebar-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 14px;
    font-size: 13px;
    font-weight: 700;
    border-bottom: 1px solid var(--glass-border);
  }

  .total-pill {
    padding: 2px 8px;
    border-radius: var(--radius-full);
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 12px;
  }

  .index-list {
    padding: 8px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .idx-item {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid transparent;
    font-size: 12.5px;
    text-align: left;
    transition: all var(--duration-fast) var(--ease-material);
  }

  .idx-item:hover {
    background: var(--accent-softer);
  }

  .idx-item.active {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent);
    font-weight: 700;
  }

  .idx-item.is-zero {
    opacity: 0.45;
  }

  .idx-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .browse-main {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
  }

  .search-panel {
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .search-row {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }

  .search-box {
    position: relative;
    flex: 1;
    min-width: 240px;
  }

  .search-ico {
    position: absolute;
    left: 12px;
    top: 50%;
    transform: translateY(-50%);
    font-size: 14px;
    pointer-events: none;
  }

  .search-input {
    padding-left: 36px;
    padding-right: 34px;
  }

  .clear-btn {
    position: absolute;
    right: 10px;
    top: 50%;
    transform: translateY(-50%);
    width: 22px;
    height: 22px;
    border-radius: var(--radius-full);
    background: var(--surface-subtle);
    color: var(--foreground-secondary);
    font-size: 12px;
  }

  .filters-wrap {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .chip-group {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .result-meta {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12.5px;
    color: var(--foreground-secondary);
    padding-top: 6px;
    border-top: 1px dashed var(--glass-border);
  }

  .browse-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .pager {
    padding: 12px 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .pager-pages {
    font-size: 13px;
    color: var(--foreground-secondary);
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
    .browse-layout {
      grid-template-columns: 1fr;
      gap: 10px;
    }
    .index-sidebar {
      position: static;
      max-height: none;
    }
    .sidebar-head {
      padding: 8px 12px;
      font-size: 12px;
    }
    .index-list {
      flex-direction: row;
      overflow-x: auto;
      padding: 6px 8px;
      scroll-snap-type: x proximity;
    }
    .idx-item {
      width: auto;
      min-width: 112px;
      padding: 6px 9px;
      flex-shrink: 0;
      scroll-snap-align: start;
    }
  }

  @media (max-width: 768px) {
    .search-panel {
      padding: 12px;
      gap: 10px;
    }
    .search-row {
      flex-direction: column;
      align-items: stretch;
      gap: 8px;
    }
    .search-box {
      min-width: 0;
    }
    .search-row .btn {
      width: 100%;
      min-height: 42px;
    }
    .filters-wrap {
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
    }
    .chip-group {
      flex-wrap: nowrap;
      overflow-x: auto;
      padding-bottom: 2px;
    }
    .chip-group .chip {
      flex-shrink: 0;
      padding: 5px 10px;
      font-size: 12.5px;
    }
    .result-meta {
      flex-wrap: wrap;
      gap: 4px 10px;
      font-size: 12px;
    }
    .pager {
      padding: 10px 12px;
      gap: 8px;
    }
    .pager .btn {
      min-height: 40px;
    }
    .pager-pages {
      font-size: 12px;
      text-align: center;
    }
  }
</style>
