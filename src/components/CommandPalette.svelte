<script lang="ts">
  import { UNIT_BY_ID } from '../data/units';
  import { QUESTIONS } from '../lib/bank';
  import { formatAnswer, getTypeShort, matchesSearch, tokenizeSearch } from '../lib/quiz-engine';
  import { store } from '../lib/storage.svelte';
  import HighlightText from './HighlightText.svelte';

  let query = $state('');
  let inputEl = $state<HTMLInputElement | null>(null);

  const terms = $derived(tokenizeSearch(query));
  const results = $derived.by(() => {
    if (!terms.length) return [];
    const hits = [];
    for (const q of QUESTIONS) {
      if (matchesSearch(q, terms)) {
        hits.push(q);
        if (hits.length >= 18) break;
      }
    }
    return hits;
  });

  $effect(() => {
    if (store.commandOpen) {
      query = '';
      setTimeout(() => inputEl?.focus(), 20);
    }
  });

  function close() {
    store.commandOpen = false;
  }

  function openInBrowse(qText: string, unitId: number | 'all' = 'all') {
    store.jumpToBrowse(qText, unitId);
    close();
  }
</script>

{#if store.commandOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="cmd-backdrop" onclick={close}>
    <div class="cmd-modal glass-panel-elevated" onclick={(e) => e.stopPropagation()}>
      <div class="cmd-top">
        <span class="cmd-icon">⌘</span>
        <input
          bind:this={inputEl}
          type="text"
          class="cmd-input"
          placeholder="搜索全部 900 题（支持多词如：白化 冗余 / DBSCAN / s-137）…"
          bind:value={query}
          onkeydown={(e) => {
            if (e.key === 'Escape') close();
            if (e.key === 'Enter' && query.trim()) openInBrowse(query.trim());
          }}
        />
        <button type="button" class="btn btn-ghost btn-xs mono" onclick={close}>ESC</button>
      </div>

      <div class="cmd-body">
        {#if !terms.length}
          <div class="cmd-quick">
            <div class="cmd-section-title">快捷跳转</div>
            <div class="quick-grid">
              <button type="button" class="quick-btn" onclick={() => { store.activeTab = 'browse'; close(); }}>
                📖 题库阅览（含全部答案）
              </button>
              <button type="button" class="quick-btn" onclick={() => { store.activeTab = 'practice'; close(); }}>
                ⚡ 智能刷题（支持快捷键）
              </button>
              <button type="button" class="quick-btn" onclick={() => { store.activeTab = 'mistakes'; close(); }}>
                🗂️ 错题沉淀库（待攻克 / 归档）
              </button>
              <button type="button" class="quick-btn" onclick={() => { store.activeTab = 'exam'; close(); }}>
                📝 模拟考试（官方 190 题）
              </button>
            </div>
          </div>
        {:else if results.length === 0}
          <div class="cmd-empty">未找到匹配「{query}」的题目，试试精简关键词</div>
        {:else}
          <div class="cmd-section-title">
            命中预览（回车在「题库阅览」中查看全部匹配）
          </div>
          <div class="cmd-list">
            {#each results as q}
              {@const u = UNIT_BY_ID[q.unitId]}
              <button
                type="button"
                class="cmd-row"
                onclick={() => openInBrowse(q.id, q.unitId)}
              >
                <div class="cmd-row-top">
                  <span class="badge badge-{q.type}">{getTypeShort(q.type)}</span>
                  <span class="mono cmd-id">{q.id.toUpperCase()}</span>
                  <span class="cmd-unit">{u?.code} {u?.shortTitle}</span>
                  <span class="cmd-ans mono">答：{formatAnswer(q)}</span>
                </div>
                <div class="cmd-stem">
                  <HighlightText text={q.stem} terms={terms} />
                </div>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .cmd-backdrop {
    position: fixed;
    inset: 0;
    z-index: 200;
    background: oklch(0.10 0.01 var(--hue) / 0.48);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: 10vh 16px 24px;
  }

  .cmd-modal {
    width: 100%;
    max-width: 680px;
    max-height: 76vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .cmd-top {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 16px;
    border-bottom: 1px solid var(--glass-border);
  }

  .cmd-icon {
    color: var(--accent);
    font-weight: 700;
    font-size: 16px;
  }

  .cmd-input {
    flex: 1;
    border: 0;
    background: transparent;
    font-size: 15px;
    outline: none;
  }

  .cmd-body {
    padding: 12px 14px 16px;
    overflow-y: auto;
  }

  .cmd-section-title {
    font-size: 12px;
    font-weight: 700;
    color: var(--foreground-muted);
    margin-bottom: 10px;
    padding: 0 4px;
  }

  .quick-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .quick-btn {
    padding: 12px 14px;
    text-align: left;
    border-radius: var(--radius-md);
    background: var(--surface-subtle);
    border: 1px solid var(--glass-border);
    font-size: 13.5px;
    font-weight: 600;
    transition: all var(--duration-fast) var(--ease-material);
  }

  .quick-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
    background: var(--accent-softer);
  }

  .cmd-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .cmd-row {
    width: 100%;
    text-align: left;
    padding: 10px 12px;
    border-radius: var(--radius-md);
    border: 1px solid var(--glass-border);
    background: var(--surface-subtle);
    display: flex;
    flex-direction: column;
    gap: 4px;
    transition: all var(--duration-fast) var(--ease-material);
  }

  .cmd-row:hover {
    border-color: var(--accent);
    background: var(--accent-softer);
  }

  .cmd-row-top {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 12px;
  }

  .cmd-id {
    font-weight: 700;
    color: var(--accent);
  }

  .cmd-unit {
    color: var(--foreground-secondary);
  }

  .cmd-ans {
    margin-left: auto;
    color: var(--semantic-correct);
    font-weight: 700;
  }

  .cmd-stem {
    font-size: 13.5px;
    line-height: 1.5;
    color: var(--foreground);
  }

  .cmd-empty {
    padding: 28px 12px;
    text-align: center;
    color: var(--foreground-muted);
    font-size: 14px;
  }

  @media (max-width: 640px) {
    .cmd-backdrop {
      padding: max(12px, env(safe-area-inset-top)) 10px 16px;
    }
    .cmd-modal {
      max-height: 82dvh;
      border-radius: var(--radius-lg);
    }
    .cmd-top {
      padding: 12px;
    }
    .cmd-input {
      font-size: 16px;
    }
    .quick-grid {
      grid-template-columns: 1fr;
    }
    .quick-btn {
      min-height: 46px;
    }
  }
</style>
