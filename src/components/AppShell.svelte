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

  const navItems: { id: NavTab; label: string; shortLabel: string; icon: string }[] = [
    { id: 'overview', label: '仪表盘', shortLabel: '概览', icon: '✦' },
    { id: 'practice', label: '智能刷题', shortLabel: '刷题', icon: '⚡' },
    { id: 'browse', label: '题库阅览', shortLabel: '阅览', icon: '📖' },
    { id: 'exam', label: '模拟考试', shortLabel: '模考', icon: '📝' },
    { id: 'mistakes', label: '错题沉淀', shortLabel: '错题', icon: '🗂️' },
  ];

  function cycleTheme() {
    const order: ('system' | 'light' | 'dark')[] = ['system', 'light', 'dark'];
    const idx = order.indexOf(store.data.prefs.theme);
    const next = order[(idx + 1) % order.length];
    store.setTheme(next);
  }

  const themeIcon = $derived(
    store.data.prefs.theme === 'dark'
      ? '🌙'
      : store.data.prefs.theme === 'light'
        ? '☀️'
        : '◐',
  );

  const themeWord = $derived(
    store.data.prefs.theme === 'dark'
      ? '暮夜'
      : store.data.prefs.theme === 'light'
        ? '晨雾'
        : '自动',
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
          aria-label="全局搜索题目"
        >
          <span>🔍</span>
          <span class="tool-label">搜题</span>
          <kbd class="mono">Ctrl K</kbd>
        </button>

        <button
          type="button"
          class="tool-btn"
          onclick={cycleTheme}
          title="切换浅色 / 暗色 / 跟随系统"
          aria-label="切换主题"
        >
          <span>{themeIcon}</span>
          <span class="tool-label">{themeWord}</span>
        </button>

        <button
          type="button"
          class="tool-btn settings-btn {store.activeTab === 'settings' ? 'is-active' : ''} {pressureLevel > 0 ? `is-pressure-${pressureLevel}` : ''}"
          onclick={() => (store.activeTab = 'settings')}
          title="偏好设置、压力模式与本地存档"
          aria-label="偏好设置"
        >
          <span>⚙️</span>
          <span class="tool-label {pressureLevel > 0 ? 'hide-xs' : ''}">设置</span>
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

  <!-- 移动端底部悬浮毛玻璃 TabBar（仅 <= 768px 显示） -->
  <nav class="mobile-tabbar glass-panel-elevated" aria-label="移动端主导航">
    {#each navItems as item}
      <button
        type="button"
        class="m-tab {store.activeTab === item.id ? 'active' : ''}"
        onclick={() => {
          store.activeTab = item.id;
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      >
        <span class="m-tab-ico">
          {item.icon}
          {#if item.id === 'mistakes' && activeMistakeCount > 0}
            <span class="m-tab-badge mono">{activeMistakeCount > 99 ? '99+' : activeMistakeCount}</span>
          {/if}
        </span>
        <span class="m-tab-label">{item.shortLabel}</span>
      </button>
    {/each}
  </nav>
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

  .mobile-tabbar {
    display: none;
  }

  @media (max-width: 960px) {
    .search-trigger kbd {
      display: none;
    }
  }

  @media (max-width: 768px) {
    .top-nav {
      padding: max(8px, env(safe-area-inset-top)) 10px 0;
    }

    .nav-inner {
      min-height: 50px;
      padding: 6px 10px;
      gap: 8px;
      flex-wrap: nowrap;
      justify-content: space-between;
      border-radius: var(--radius-lg);
    }

    .brand {
      gap: 8px;
      min-width: 0;
    }

    .brand-orb {
      width: 24px;
      height: 24px;
      border-radius: 8px;
      flex-shrink: 0;
    }

    .brand-text strong {
      font-size: 13.5px;
      white-space: nowrap;
    }

    .brand-text small {
      display: none;
    }

    .nav-tabs {
      display: none;
    }

    .nav-tools {
      gap: 5px;
      flex-shrink: 0;
    }

    .tool-btn {
      padding: 6px 9px;
      min-height: 36px;
      font-size: 12px;
      gap: 4px;
    }

    .tool-label {
      display: none;
    }

    .settings-btn .tool-label:not(.hide-xs) {
      display: inline;
    }

    .page-container {
      padding: 12px 12px 24px;
    }

    .app-footer {
      padding: 0 12px calc(86px + env(safe-area-inset-bottom));
      font-size: 11px;
    }

    .mobile-tabbar {
      position: fixed;
      left: 10px;
      right: 10px;
      bottom: max(8px, env(safe-area-inset-bottom));
      z-index: 150;
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      padding: 4px;
      border-radius: 20px;
    }

    .m-tab {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-height: 50px;
      border-radius: 15px;
      color: var(--foreground-secondary);
      transition: background var(--duration-fast) var(--ease-material), color var(--duration-fast);
    }

    .m-tab.active {
      background: var(--accent-soft);
      color: var(--accent);
    }

    .m-tab-ico {
      position: relative;
      font-size: 17px;
      line-height: 1.1;
    }

    .m-tab-label {
      font-size: 11px;
      font-weight: 700;
      line-height: 1.1;
    }

    .m-tab-badge {
      position: absolute;
      top: -5px;
      right: -12px;
      min-width: 16px;
      height: 16px;
      padding: 0 4px;
      border-radius: var(--radius-full);
      background: var(--semantic-wrong);
      color: #fff;
      font-size: 10px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .toast-stack {
      left: 12px;
      right: 12px;
      bottom: calc(80px + env(safe-area-inset-bottom));
      max-width: none;
      align-items: center;
    }

    .toast {
      width: 100%;
      max-width: 420px;
    }
  }

  @media (max-width: 390px) {
    .settings-btn .tool-label {
      display: none;
    }
  }
</style>
