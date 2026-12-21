<script lang="ts">
  import { onMount } from 'svelte';
  import { PRESSURE_META } from '../lib/pressure-engine';
  import { store } from '../lib/storage.svelte';
  import type { NavTab } from '../lib/types';
  import BrowsePanel from './BrowsePanel.svelte';
  import CommandPalette from './CommandPalette.svelte';
  import ExamPanel from './ExamPanel.svelte';
  import MistakePanel from './MistakePanel.svelte';
  import OverviewPanel from './OverviewPanel.svelte';
  import PracticePanel from './PracticePanel.svelte';
  import PressureOverlay from './PressureOverlay.svelte';
  import SettingsPanel from './SettingsPanel.svelte';

  const buildCommit = typeof __BUILD_COMMIT__ !== 'undefined' ? __BUILD_COMMIT__ : 'local';
  const buildTime = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '';

  const pressureLevel = $derived(store.data.prefs.pressureLevel);
  const pressureMeta = $derived(PRESSURE_META[pressureLevel]);

  onMount(() => {
    store.hydrate();
  });

  const activeMistakeCount = $derived(
    Object.values(store.data.mistakes).filter((m) => m.status === 'active').length,
  );

  const navItems: { id: NavTab; label: string; icon: string }[] = [
    { id: 'overview', label: '仪表盘', icon: '✦' },
    { id: 'practice', label: '智能刷题', icon: '⚡' },
    { id: 'browse', label: '题库阅览', icon: '📖' },
    { id: 'exam', label: '模拟考试', icon: '📝' },
    { id: 'mistakes', label: '错题沉淀', icon: '🗂️' },
  ];

  function cycleTheme() {
    const order: ('system' | 'light' | 'dark')[] = ['system', 'light', 'dark'];
    const idx = order.indexOf(store.data.prefs.theme);
    const next = order[(idx + 1) % order.length];
    store.setTheme(next);
  }

  const themeLabel = $derived(
    store.data.prefs.theme === 'dark'
      ? '🌙 暮夜'
      : store.data.prefs.theme === 'light'
        ? '☀️ 晨雾'
        : '◐ 自动',
  );

  function handleGlobalKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      store.commandOpen = !store.commandOpen;
      return;
    }
    if (e.key === '/' && !store.commandOpen) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        store.commandOpen = true;
      }
    }
  }
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<div class="app-shell">
  <header class="top-nav">
    <div class="nav-inner glass-panel">
      <button type="button" class="brand" onclick={() => (store.activeTab = 'overview')}>
        <span class="brand-orb"></span>
        <span class="brand-text">
          <strong>AI 训练师三级</strong>
          <small class="mono">Dusklight</small>
        </span>
      </button>

      <nav class="nav-tabs" aria-label="主导航">
        {#each navItems as item}
          <button
            type="button"
            class="nav-pill {store.activeTab === item.id ? 'active' : ''}"
            onclick={() => (store.activeTab = item.id)}
          >
            <span>{item.icon}</span>
            <span>{item.label}</span>
            {#if item.id === 'mistakes' && activeMistakeCount > 0}
              <span class="nav-badge mono">{activeMistakeCount}</span>
            {/if}
          </button>
        {/each}
      </nav>

      <div class="nav-tools">
        <button
          type="button"
          class="tool-btn search-trigger"
          onclick={() => (store.commandOpen = true)}
          title="全局搜索题目 (Ctrl+K 或 /)"
        >
          <span>🔍 搜题</span>
          <kbd class="mono">Ctrl K</kbd>
        </button>

        <button type="button" class="tool-btn" onclick={cycleTheme} title="切换浅色 / 暗色 / 跟随系统">
          {themeLabel}
        </button>

        <button
          type="button"
          class="tool-btn settings-btn {store.activeTab === 'settings' ? 'is-active' : ''} {pressureLevel > 0 ? `is-pressure-${pressureLevel}` : ''}"
          onclick={() => (store.activeTab = 'settings')}
          title="偏好设置、压力模式与本地存档"
        >
          <span>⚙️ 设置</span>
          {#if pressureLevel > 0}
            <span class="pressure-chip mono is-lv-{pressureLevel}">{pressureMeta.shortLabel}</span>
          {/if}
        </button>
      </div>
    </div>
  </header>

  <main
    class="page-container {store.pressureShakeClass !== 'none'
      ? `is-pressure-shake-${store.pressureShakeClass}`
      : ''}"
  >
    {#if store.activeTab === 'overview'}
      <OverviewPanel />
    {:else if store.activeTab === 'practice'}
      <PracticePanel />
    {:else if store.activeTab === 'browse'}
      <BrowsePanel />
    {:else if store.activeTab === 'exam'}
      <ExamPanel />
    {:else if store.activeTab === 'settings'}
      <SettingsPanel />
    {:else}
      <MistakePanel />
    {/if}
  </main>

  <footer class="app-footer">
    <span>
      人工智能训练师（三级）刷题工作台 · 原始题库来源开源社区（24 处冲突已勘误统一，答案仅供学习参考）
    </span>
    <span class="build-stamp mono">
      commit <strong>{buildCommit}</strong>{#if buildTime} · built {buildTime}{/if}
    </span>
  </footer>
</div>

<CommandPalette />
<PressureOverlay />

{#if store.toasts.length > 0}
  <div class="toast-stack" role="status" aria-live="polite">
    {#each store.toasts as t (t.id)}
      <div class="toast glass-panel-elevated is-{t.tone}">{t.message}</div>
    {/each}
  </div>
{/if}

<style>
  .app-shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .top-nav {
    position: sticky;
    top: 0;
    z-index: 120;
    padding: 10px 16px 0;
  }

  .nav-inner {
    max-width: var(--container-max);
    margin: 0 auto;
    min-height: var(--header-height);
    padding: 8px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-align: left;
  }

  .brand-orb {
    width: 28px;
    height: 28px;
    border-radius: 10px;
    background: linear-gradient(135deg, var(--accent), var(--accent-2));
    box-shadow: 0 6px 16px oklch(from var(--accent) l c h / 0.32), inset 0 1px 0 oklch(1 0 0 / 0.35);
  }

  .brand-text {
    display: flex;
    flex-direction: column;
    line-height: 1.15;
  }

  .brand-text strong {
    font-size: 14.5px;
    font-family: var(--font-sans-bold);
  }

  .brand-text small {
    font-size: 11px;
    color: var(--accent);
    font-weight: 600;
  }

  .nav-tabs {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }

  .nav-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 13px;
    border-radius: var(--radius-md);
    font-size: 13.5px;
    font-weight: 600;
    color: var(--foreground-secondary);
    transition: all var(--duration-fast) var(--ease-material);
  }

  .nav-pill:hover {
    color: var(--accent);
    background: var(--accent-softer);
  }

  .nav-pill.active {
    color: var(--accent);
    background: var(--accent-soft);
  }

  .nav-badge {
    padding: 1px 6px;
    border-radius: var(--radius-full);
    font-size: 11px;
    background: var(--semantic-wrong);
    color: #fff;
  }

  .nav-tools {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .tool-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 11px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--glass-border);
    background: var(--surface-subtle);
    font-size: 12.5px;
    font-weight: 600;
    color: var(--foreground-secondary);
    transition: all var(--duration-fast) var(--ease-material);
  }

  .tool-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .settings-btn.is-active {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--accent);
  }

  .pressure-chip {
    font-size: 10.5px;
    font-weight: 800;
    padding: 1px 6px;
    border-radius: var(--radius-full);
    line-height: 1.35;
  }

  .pressure-chip.is-lv-1 {
    background: var(--semantic-warn-bg);
    color: var(--semantic-warn);
  }

  .pressure-chip.is-lv-2 {
    background: oklch(0.64 0.21 35 / 0.18);
    color: oklch(0.56 0.21 30);
  }
  :global(:root[data-theme='dark']) .pressure-chip.is-lv-2 {
    color: oklch(0.78 0.18 35);
  }

  .pressure-chip.is-lv-3 {
    background: oklch(0.58 0.25 22);
    color: #fff;
  }

  .search-trigger kbd {
    font-size: 10.5px;
    padding: 1px 5px;
    border-radius: 5px;
    background: var(--surface-card);
    border: 1px solid var(--glass-border);
  }

  .page-container {
    width: 100%;
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 18px 16px 40px;
    flex: 1;
  }

  .app-footer {
    max-width: var(--container-max);
    width: 100%;
    margin: 0 auto;
    padding: 0 16px 24px;
    text-align: center;
    font-size: 12px;
    color: var(--foreground-muted);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .build-stamp {
    font-size: 11.5px;
    opacity: 0.85;
  }

  .build-stamp strong {
    color: var(--accent);
    font-weight: 700;
  }

  .toast-stack {
    position: fixed;
    right: 18px;
    bottom: 18px;
    z-index: 250;
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 360px;
  }

  .toast {
    padding: 11px 16px;
    font-size: 13.5px;
    font-weight: 600;
    border-left: 4px solid var(--accent);
  }

  .toast.is-success { border-left-color: var(--semantic-correct); }
  .toast.is-warn { border-left-color: var(--semantic-warn); }
  .toast.is-error { border-left-color: var(--semantic-wrong); }

  @media (max-width: 860px) {
    .nav-inner {
      justify-content: center;
    }
    .search-trigger kbd {
      display: none;
    }
  }
</style>
