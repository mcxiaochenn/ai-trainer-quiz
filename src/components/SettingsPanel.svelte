<script lang="ts">
  import { PRESSURE_META } from '../lib/pressure-engine';
  import { store } from '../lib/storage.svelte';
  import type { PressureLevel } from '../lib/types';

  let pendingPressureLevel = $state<PressureLevel | null>(null);
  let fileInput = $state<HTMLInputElement | null>(null);

  const levels: PressureLevel[] = [0, 1, 2, 3];
  const currentLevel = $derived(store.data.prefs.pressureLevel);
  const currentMeta = $derived(PRESSURE_META[currentLevel]);
  const pendingMeta = $derived(
    pendingPressureLevel !== null ? PRESSURE_META[pendingPressureLevel] : null,
  );

  const activeMistakeCount = $derived(
    Object.values(store.data.mistakes).filter((m) => m.status === 'active').length,
  );
  const archivedMistakeCount = $derived(
    Object.values(store.data.mistakes).filter((m) => m.status === 'archived').length,
  );
  const practicedCount = $derived(Object.keys(store.data.practice).length);
  const bookmarkCount = $derived(Object.keys(store.data.bookmarks).length);
  const noteCount = $derived(Object.keys(store.data.notes).length);

  function requestPressureLevel(nextLevel: PressureLevel) {
    if (nextLevel === currentLevel) return;
    const meta = PRESSURE_META[nextLevel];
    // 升入重度压力（2）或往死里压力（3）前，强制弹出二次警告确认
    if (meta.requiresConfirm && nextLevel > currentLevel) {
      pendingPressureLevel = nextLevel;
      return;
    }
    store.setPressureLevel(nextLevel);
    store.notify(
      nextLevel === 0
        ? '已关闭压力模式，恢复清净刷题'
        : `已切换至「${meta.label}」模式`,
      nextLevel === 0 ? 'info' : 'warn',
    );
  }

  function handleSliderInput(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const nextLevel = Number(input.value) as PressureLevel;
    const meta = PRESSURE_META[nextLevel];
    if (meta.requiresConfirm && nextLevel > currentLevel) {
      // 立即把原生滑块视觉位置拉回原档位，等待二次确认后再真正前进
      input.value = String(currentLevel);
      pendingPressureLevel = nextLevel;
      return;
    }
    requestPressureLevel(nextLevel);
  }

  function confirmPressureUpgrade() {
    if (pendingPressureLevel === null) return;
    const target = pendingPressureLevel;
    pendingPressureLevel = null;
    store.setPressureLevel(target);
    store.notify(`已开启「${PRESSURE_META[target].label}」——祝你心态稳住！`, 'error');
  }

  function cancelPressureUpgrade() {
    pendingPressureLevel = null;
  }

  function exportSaveFile() {
    const content = store.exportJson();
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
    a.href = url;
    a.download = `dusklight-ai3-save-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    store.notify('存档 JSON 已导出', 'success');
  }

  function handleImportFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        store.importJson(String(reader.result ?? ''));
      } catch (err) {
        store.notify(
          `导入失败：${err instanceof Error ? err.message : 'JSON 格式不正确'}`,
          'error',
        );
      } finally {
        input.value = '';
      }
    };
    reader.readAsText(file);
  }

  function handleResetAllPractice() {
    if (!confirm('确定清空全部 900 题的刷题进度？（错题沉淀库、收藏夹、笔记和模拟考记录均不受影响）')) {
      return;
    }
    store.resetPracticeUnit('all');
  }
</script>

<section class="settings-wrap">
  <header class="settings-hero glass-panel">
    <div>
      <h1>⚙️ 偏好设置与压力模式</h1>
      <p>
        所有低频开关、错题归档规则、压力施压强度与本地存档均集中于此，改动实时保存在当前浏览器本地。
      </p>
    </div>
    <button
      type="button"
      class="btn btn-glass btn-sm"
      onclick={() => (store.activeTab = 'practice')}
    >
      返回智能刷题 →
    </button>
  </header>

  <!-- 1. 压力模式 -->
  <section class="settings-card glass-panel pressure-card is-level-{currentLevel}">
    <div class="card-head">
      <div>
        <h2>🔥 压力模式</h2>
        <p class="card-sub">
          通过阶梯式语言刺激与视觉压迫专治手滑、走神与老错题反复翻车。默认关闭，可随时切回清净模式。
        </p>
      </div>
      <span class="level-pill mono is-level-{currentLevel}">
        {currentMeta.icon} {currentMeta.label}
      </span>
    </div>

    <div class="slider-panel">
      <div class="slider-track-wrap">
        <input
          type="range"
          min="0"
          max="3"
          step="1"
          value={currentLevel}
          oninput={handleSliderInput}
          class="pressure-slider is-level-{currentLevel}"
          aria-label="压力模式强度滑块"
        />
      </div>

      <div class="slider-ticks">
        {#each levels as lv}
          {@const meta = PRESSURE_META[lv]}
          <button
            type="button"
            class="tick-btn {currentLevel === lv ? 'is-active' : ''} is-lv-{lv}"
            onclick={() => requestPressureLevel(lv)}
          >
            <span class="tick-icon">{meta.icon}</span>
            <span class="tick-label">{meta.label}</span>
            {#if meta.requiresConfirm}
              <span class="tick-warn mono">需确认</span>
            {/if}
          </button>
        {/each}
      </div>
    </div>

    <div class="level-detail glass-surface is-level-{currentLevel}">
      <div class="detail-top">
        <strong>{currentMeta.icon} {currentMeta.label}</strong>
        {#if currentMeta.quoteCount > 0}
          <span class="badge badge-exam mono">内置 {currentMeta.quoteCount} 句不重样语录</span>
        {/if}
      </div>
      <p class="detail-tagline">{currentMeta.tagline}</p>
      <div class="detail-grid">
        <div>
          <span class="detail-k">触发条件</span>
          <span class="detail-v">{currentMeta.triggerDesc}</span>
        </div>
        <div>
          <span class="detail-k">提醒表现</span>
          <span class="detail-v">{currentMeta.styleDesc}</span>
        </div>
      </div>

      <div class="pressure-footer">
        <label class="switch-row compact">
          <span class="switch-copy">
            <strong>压力音效（Web Audio 合成）</strong>
            <small>触发时播放对应强度的提示/警报音，图书馆或安静环境可一键静音</small>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={store.data.prefs.pressureSoundEnabled}
            aria-label="压力模式音效开关"
            class="toggle-switch {store.data.prefs.pressureSoundEnabled ? 'is-on' : ''}"
            onclick={() =>
              store.updatePrefs({ pressureSoundEnabled: !store.data.prefs.pressureSoundEnabled })}
          >
            <span class="toggle-knob"></span>
          </button>
        </label>

        {#if currentLevel > 0}
          <button
            type="button"
            class="btn btn-danger btn-sm"
            onclick={() => store.previewPressure(currentLevel as 1 | 2 | 3)}
          >
            ⚡ 立刻试压一次
          </button>
        {/if}
      </div>
    </div>
  </section>

  <!-- 2. 刷题行为偏好 -->
  <section class="settings-card glass-panel">
    <div class="card-head">
      <div>
        <h2>⚡ 刷题行为偏好</h2>
        <p class="card-sub">控制刷题流转速度、跳过逻辑、默认视图与键盘操作习惯。</p>
      </div>
    </div>

    <div class="setting-list">
      <div class="setting-row has-switch">
        <div class="setting-copy">
          <strong>答对自动切换下一题</strong>
          <small>单题专注模式下答对后短暂延迟自动前进；答错始终停留以便复盘解析。</small>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={store.data.prefs.autoNextOnCorrect}
          aria-label="答对自动切换下一题"
          class="toggle-switch {store.data.prefs.autoNextOnCorrect ? 'is-on' : ''}"
          onclick={() =>
            store.updatePrefs({ autoNextOnCorrect: !store.data.prefs.autoNextOnCorrect })}
        >
          <span class="toggle-knob"></span>
        </button>
      </div>

      {#if store.data.prefs.autoNextOnCorrect}
        <div class="setting-subrow">
          <span class="sub-label">自动切题延迟：</span>
          <div class="chip-group">
            {#each [
              { v: 350, l: '350ms 极速' },
              { v: 650, l: '650ms 推荐' },
              { v: 1000, l: '1000ms 稳健' },
              { v: 1500, l: '1500ms 慢看' },
            ] as opt}
              <button
                type="button"
                class="chip {store.data.prefs.autoNextDelayMs === opt.v ? 'active' : ''}"
                onclick={() => store.updatePrefs({ autoNextDelayMs: opt.v })}
              >
                {opt.l}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      <div class="setting-row has-switch">
        <div class="setting-copy">
          <strong>刷题跳过已作答题目</strong>
          <small>与刷题页工具栏实时同步：切单元、点下一题和列表连刷时自动过滤历史已答题目。</small>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={store.data.prefs.skipAnswered}
          aria-label="刷题跳过已作答题目"
          class="toggle-switch {store.data.prefs.skipAnswered ? 'is-on' : ''}"
          onclick={() => store.updatePrefs({ skipAnswered: !store.data.prefs.skipAnswered })}
        >
          <span class="toggle-knob"></span>
        </button>
      </div>

      <div class="setting-row">
        <div class="setting-copy">
          <strong>默认刷题视图</strong>
          <small>单题专注适合键盘高效连刷与 2 秒压力模式；列表连刷适合批量速览。</small>
        </div>
        <div class="chip-group">
          <button
            type="button"
            class="chip {store.data.prefs.practiceViewMode === 'focus' ? 'active' : ''}"
            onclick={() => store.updatePrefs({ practiceViewMode: 'focus' })}
          >
            单题专注
          </button>
          <button
            type="button"
            class="chip {store.data.prefs.practiceViewMode === 'list' ? 'active' : ''}"
            onclick={() => store.updatePrefs({ practiceViewMode: 'list' })}
          >
            列表连刷
          </button>
        </div>
      </div>

      <div class="setting-row has-switch">
        <div class="setting-copy">
          <strong>启用全局答题键盘快捷键</strong>
          <small>支持字母键（T/F、A–E）与数字/小键盘（1=T/A，2=F/B，3=C，4=D，5=E）、Enter 确认、←/→ 切题。</small>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={store.data.prefs.shortcutsEnabled}
          aria-label="启用全局答题键盘快捷键"
          class="toggle-switch {store.data.prefs.shortcutsEnabled ? 'is-on' : ''}"
          onclick={() =>
            store.updatePrefs({ shortcutsEnabled: !store.data.prefs.shortcutsEnabled })}
        >
          <span class="toggle-knob"></span>
        </button>
      </div>

      <div class="kbd-sheet glass-surface">
        <span><kbd>T / 1</kbd> 正确</span>
        <span><kbd>F / 2</kbd> 错误</span>
        <span><kbd>A–E / 1–5</kbd> 选答（含小键盘）</span>
        <span><kbd>Enter</kbd> 多选提交 / 下一题</span>
        <span><kbd>← / →</kbd> 切题</span>
        <span><kbd>Ctrl+K</kbd> 全局搜题</span>
      </div>
    </div>
  </section>

  <!-- 3. 错题沉淀策略 -->
  <section class="settings-card glass-panel">
    <div class="card-head">
      <div>
        <h2>🗂️ 错题永久沉淀策略</h2>
        <p class="card-sub">
          错题做对绝不直接删除，连对达标后自动转入「已归档沉淀」永久保留；后续再错自动回流「待攻克」。
        </p>
      </div>
    </div>

    <div class="setting-row">
      <div class="setting-copy">
        <strong>自动转入「已归档沉淀」连对阈值</strong>
        <small>选择需要连续答对几次才自动归档；设为「仅手动归档」则完全由你手动确认。</small>
      </div>
      <div class="chip-group">
        {#each [
          { v: 0, l: '仅手动归档' },
          { v: 1, l: '答对 1 次' },
          { v: 2, l: '连对 2 次' },
          { v: 3, l: '连对 3 次' },
        ] as opt}
          <button
            type="button"
            class="chip {store.data.prefs.autoArchiveThreshold === opt.v ? 'active' : ''}"
            onclick={() => store.updatePrefs({ autoArchiveThreshold: opt.v })}
          >
            {opt.l}
          </button>
        {/each}
      </div>
    </div>
  </section>

  <!-- 4. 外观与主题 -->
  <section class="settings-card glass-panel">
    <div class="card-head">
      <div>
        <h2>🎨 外观与主题</h2>
        <p class="card-sub">Dusklight OKLCH 青碧色相（--hue: 170）分层磨砂玻璃视觉体系。</p>
      </div>
    </div>

    <div class="theme-grid">
      {#each [
        { v: 'system', icon: '◐', label: '跟随系统', desc: '自动匹配操作系统昼夜外观' },
        { v: 'light', icon: '☀️', label: '晨雾浅色', desc: '通透轻盈的青碧雾感浅色表面' },
        { v: 'dark', icon: '🌙', label: '暮夜暗色', desc: '炭灰冷灰描边，夜间长时间刷题护眼' },
      ] as opt}
        <button
          type="button"
          class="theme-card glass-surface {store.data.prefs.theme === opt.v ? 'is-active' : ''}"
          onclick={() => store.setTheme(opt.v as 'system' | 'light' | 'dark')}
        >
          <span class="theme-ico">{opt.icon}</span>
          <strong>{opt.label}</strong>
          <small>{opt.desc}</small>
        </button>
      {/each}
    </div>
  </section>

  <!-- 5. 本地数据与存档管理 -->
  <section class="settings-card glass-panel">
    <div class="card-head">
      <div>
        <h2>💾 本地存档与数据管理</h2>
        <p class="card-sub">
          所有刷题进度、错题沉淀、错因笔记、收藏与模拟考记录均保存在当前浏览器本地。支持导出备份，且兼容直接导入原版 HTML 的 <code>ai3-save-*.json</code> 存档。
        </p>
      </div>
    </div>

    <div class="data-stats">
      <div class="stat-box glass-surface">
        <span class="mono stat-val">{practicedCount}</span>
        <span class="stat-k">已刷题数</span>
      </div>
      <div class="stat-box glass-surface">
        <span class="mono stat-val err-txt">{activeMistakeCount}</span>
        <span class="stat-k">待攻克错题</span>
      </div>
      <div class="stat-box glass-surface">
        <span class="mono stat-val arc-txt">{archivedMistakeCount}</span>
        <span class="stat-k">已归档沉淀</span>
      </div>
      <div class="stat-box glass-surface">
        <span class="mono stat-val">{store.data.examHistory.length}</span>
        <span class="stat-k">模考记录</span>
      </div>
      <div class="stat-box glass-surface">
        <span class="mono stat-val">{bookmarkCount}</span>
        <span class="stat-k">收藏题目</span>
      </div>
      <div class="stat-box glass-surface">
        <span class="mono stat-val">{noteCount}</span>
        <span class="stat-k">个人笔记</span>
      </div>
    </div>

    <div class="data-actions">
      <button type="button" class="btn btn-primary" onclick={exportSaveFile}>
        ⬇ 导出 JSON 存档
      </button>
      <button type="button" class="btn btn-glass" onclick={() => fileInput?.click()}>
        ⬆ 导入存档（新版 & 旧版）
      </button>
      <button type="button" class="btn btn-danger" onclick={handleResetAllPractice}>
        🗑 清空全部刷题进度
      </button>
      <input
        bind:this={fileInput}
        type="file"
        accept="application/json,.json"
        class="hidden-file"
        onchange={handleImportFile}
      />
    </div>
  </section>
</section>

<!-- 重度压力 / 往死里压力 二次确认警告弹窗 -->
{#if pendingMeta && pendingPressureLevel !== null}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="modal-mask" onclick={cancelPressureUpgrade}>
    <div
      class="modal-card glass-panel-elevated is-confirm-lv-{pendingPressureLevel}"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="pressure-confirm-title"
      onclick={(e) => e.stopPropagation()}
    >
      <div class="modal-head">
        <h3 id="pressure-confirm-title">{pendingMeta.confirmTitle}</h3>
        <button type="button" class="btn btn-ghost btn-xs" onclick={cancelPressureUpgrade}>✕</button>
      </div>
      <p class="modal-desc">{pendingMeta.confirmBody}</p>
      {#if pendingMeta.confirmBullets}
        <ul class="confirm-bullets">
          {#each pendingMeta.confirmBullets as item}
            <li>{item}</li>
          {/each}
        </ul>
      {/if}
      <div class="modal-actions">
        <button type="button" class="btn btn-glass" onclick={cancelPressureUpgrade}>
          {pendingMeta.cancelBtn ?? '取消'}
        </button>
        <button
          type="button"
          class="btn {pendingPressureLevel === 3 ? 'btn-extreme-confirm' : 'btn-danger'}"
          onclick={confirmPressureUpgrade}
        >
          {pendingMeta.confirmBtn ?? '确认开启'}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .settings-wrap {
    max-width: 880px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .settings-hero {
    padding: 20px 22px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }

  .settings-hero h1 {
    font-size: 20px;
    font-family: var(--font-sans-bold);
    margin-bottom: 4px;
  }

  .settings-hero p {
    font-size: 13.5px;
    color: var(--foreground-secondary);
  }

  .settings-card {
    padding: 20px 22px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .card-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    flex-wrap: wrap;
  }

  .card-head h2 {
    font-size: 16.5px;
    font-family: var(--font-sans-bold);
    margin-bottom: 3px;
  }

  .card-sub {
    font-size: 13px;
    color: var(--foreground-secondary);
    line-height: 1.6;
  }

  .card-sub code {
    font-family: var(--font-mono);
    font-size: 12px;
    padding: 1px 5px;
    border-radius: 4px;
    background: var(--surface-subtle);
  }

  /* Pressure Card */
  .pressure-card.is-level-1 {
    border-color: var(--semantic-warn-border);
  }
  .pressure-card.is-level-2 {
    border-color: oklch(0.62 0.21 32 / 0.55);
  }
  .pressure-card.is-level-3 {
    border-color: oklch(0.60 0.24 22 / 0.72);
    box-shadow: 0 10px 30px oklch(0.60 0.24 22 / 0.18), var(--glass-highlight);
  }

  .level-pill {
    padding: 5px 12px;
    border-radius: var(--radius-full);
    font-size: 12.5px;
    font-weight: 700;
    border: 1px solid var(--glass-border);
    background: var(--surface-subtle);
    color: var(--foreground-secondary);
    white-space: nowrap;
  }
  .level-pill.is-level-1 {
    background: var(--semantic-warn-bg);
    border-color: var(--semantic-warn-border);
    color: var(--semantic-warn);
  }
  .level-pill.is-level-2 {
    background: oklch(0.64 0.21 35 / 0.16);
    border-color: oklch(0.64 0.21 35 / 0.45);
    color: oklch(0.58 0.21 30);
  }
  :root[data-theme='dark'] .level-pill.is-level-2 {
    color: oklch(0.76 0.19 35);
  }
  .level-pill.is-level-3 {
    background: oklch(0.58 0.24 24 / 0.20);
    border-color: oklch(0.62 0.24 24 / 0.65);
    color: oklch(0.56 0.24 24);
  }
  :root[data-theme='dark'] .level-pill.is-level-3 {
    color: oklch(0.74 0.22 24);
  }

  .slider-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .slider-track-wrap {
    padding: 4px 6px;
  }

  .pressure-slider {
    width: 100%;
    height: 10px;
    appearance: none;
    -webkit-appearance: none;
    border-radius: var(--radius-full);
    background: linear-gradient(
      90deg,
      var(--accent) 0%,
      oklch(0.76 0.16 85) 36%,
      oklch(0.66 0.21 38) 68%,
      oklch(0.58 0.24 22) 100%
    );
    outline: none;
    cursor: pointer;
    box-shadow: inset 0 1px 2px oklch(0 0 0 / 0.18);
  }

  .pressure-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 24px;
    height: 24px;
    border-radius: var(--radius-full);
    background: #fff;
    border: 3px solid var(--accent);
    box-shadow: 0 4px 12px oklch(0 0 0 / 0.26);
    cursor: pointer;
    transition: transform var(--duration-fast) var(--ease-material), border-color var(--duration-fast);
  }

  .pressure-slider.is-level-1::-webkit-slider-thumb {
    border-color: var(--semantic-warn);
  }
  .pressure-slider.is-level-2::-webkit-slider-thumb {
    border-color: oklch(0.62 0.21 34);
  }
  .pressure-slider.is-level-3::-webkit-slider-thumb {
    border-color: oklch(0.58 0.25 22);
    box-shadow: 0 0 0 4px oklch(0.58 0.25 22 / 0.25), 0 4px 12px oklch(0 0 0 / 0.32);
  }

  .pressure-slider::-webkit-slider-thumb:hover {
    transform: scale(1.12);
  }

  .pressure-slider::-moz-range-thumb {
    width: 24px;
    height: 24px;
    border-radius: var(--radius-full);
    background: #fff;
    border: 3px solid var(--accent);
    box-shadow: 0 4px 12px oklch(0 0 0 / 0.26);
    cursor: pointer;
  }

  .slider-ticks {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .tick-btn {
    padding: 10px 8px;
    border-radius: var(--radius-md);
    border: 1px solid var(--glass-border);
    background: var(--surface-subtle);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    font-size: 13px;
    font-weight: 600;
    color: var(--foreground-secondary);
    transition: all var(--duration-fast) var(--ease-material);
  }

  .tick-btn:hover {
    border-color: var(--accent);
    color: var(--foreground);
  }

  .tick-btn.is-active.is-lv-0 {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--accent);
  }
  .tick-btn.is-active.is-lv-1 {
    border-color: var(--semantic-warn-border);
    background: var(--semantic-warn-bg);
    color: var(--semantic-warn);
  }
  .tick-btn.is-active.is-lv-2 {
    border-color: oklch(0.64 0.21 35 / 0.55);
    background: oklch(0.64 0.21 35 / 0.15);
    color: oklch(0.58 0.21 30);
  }
  :root[data-theme='dark'] .tick-btn.is-active.is-lv-2 {
    color: oklch(0.76 0.19 35);
  }
  .tick-btn.is-active.is-lv-3 {
    border-color: oklch(0.60 0.24 24 / 0.72);
    background: oklch(0.60 0.24 24 / 0.18);
    color: oklch(0.56 0.24 24);
  }
  :root[data-theme='dark'] .tick-btn.is-active.is-lv-3 {
    color: oklch(0.75 0.22 24);
  }

  .tick-icon {
    font-size: 18px;
    line-height: 1.1;
  }

  .tick-warn {
    font-size: 10.5px;
    opacity: 0.75;
  }

  .level-detail {
    padding: 15px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .detail-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 14.5px;
  }

  .detail-tagline {
    font-size: 13.5px;
    color: var(--foreground-secondary);
  }

  .detail-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    padding-top: 8px;
    border-top: 1px dashed var(--glass-border);
  }

  .detail-grid > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .detail-k {
    font-size: 11.5px;
    font-weight: 700;
    color: var(--foreground-muted);
  }

  .detail-v {
    font-size: 13px;
    color: var(--foreground);
    line-height: 1.55;
  }

  .pressure-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding-top: 10px;
    border-top: 1px dashed var(--glass-border);
  }

  .switch-row {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .switch-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .switch-copy strong {
    font-size: 13px;
  }

  .switch-copy small {
    font-size: 12px;
    color: var(--foreground-muted);
  }

  /* Setting Rows */
  .setting-list {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .setting-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
    padding-top: 12px;
    border-top: 1px solid var(--border-subtle);
  }

  .setting-list > .setting-row:first-child,
  .settings-card > .setting-row {
    border-top: 0;
    padding-top: 0;
  }

  .setting-row.has-switch {
    flex-wrap: nowrap;
  }

  .setting-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    min-width: 0;
  }

  .setting-copy strong {
    font-size: 14px;
  }

  .setting-copy small {
    font-size: 12.5px;
    color: var(--foreground-muted);
    line-height: 1.5;
  }

  .setting-subrow {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 10px 12px;
    border-radius: var(--radius-md);
    background: var(--surface-subtle);
  }

  .sub-label {
    font-size: 12.5px;
    font-weight: 700;
    color: var(--foreground-secondary);
  }

  .chip-group {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  /* Toggle Switch */
  .toggle-switch {
    width: 46px;
    height: 26px;
    border-radius: var(--radius-full);
    background: var(--surface-3);
    border: 1px solid var(--glass-border);
    padding: 2px;
    position: relative;
    flex-shrink: 0;
    transition: background var(--duration-fast) var(--ease-material), border-color var(--duration-fast);
  }

  .toggle-switch.is-on {
    background: var(--accent);
    border-color: var(--accent);
  }

  .toggle-knob {
    display: block;
    width: 20px;
    height: 20px;
    border-radius: var(--radius-full);
    background: #fff;
    box-shadow: 0 2px 5px oklch(0 0 0 / 0.22);
    transition: transform var(--duration-fast) var(--ease-material);
  }

  .toggle-switch.is-on .toggle-knob {
    transform: translateX(20px);
  }

  .kbd-sheet {
    padding: 11px 14px;
    display: flex;
    gap: 12px 18px;
    flex-wrap: wrap;
    font-size: 12.5px;
    color: var(--foreground-secondary);
  }

  .kbd-sheet kbd {
    font-family: var(--font-mono);
    font-size: 11.5px;
    padding: 2px 6px;
    border-radius: 5px;
    background: var(--surface-subtle);
    border: 1px solid var(--glass-border);
    color: var(--foreground);
    margin-right: 4px;
  }

  /* Theme Cards */
  .theme-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  .theme-card {
    padding: 14px;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 4px;
    transition: all var(--duration-fast) var(--ease-material);
  }

  .theme-card.is-active {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .theme-ico {
    font-size: 20px;
  }

  .theme-card strong {
    font-size: 14px;
  }

  .theme-card small {
    font-size: 12px;
    color: var(--foreground-muted);
    line-height: 1.45;
  }

  /* Data Stats */
  .data-stats {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 8px;
  }

  .stat-box {
    padding: 10px 8px;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .stat-val {
    font-size: 19px;
    font-weight: 800;
  }

  .stat-k {
    font-size: 11.5px;
    color: var(--foreground-muted);
  }

  .err-txt {
    color: var(--semantic-wrong);
  }

  .arc-txt {
    color: var(--semantic-archive);
  }

  .data-actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .hidden-file {
    display: none;
  }

  /* Secondary Confirmation Modal */
  .modal-mask {
    position: fixed;
    inset: 0;
    z-index: 260;
    background: oklch(0.08 0.015 var(--hue) / 0.58);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .modal-card {
    width: 100%;
    max-width: 500px;
    padding: 22px 24px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    border-width: 1.5px;
  }

  .modal-card.is-confirm-lv-2 {
    border-color: oklch(0.64 0.21 35 / 0.65);
  }

  .modal-card.is-confirm-lv-3 {
    border-color: oklch(0.60 0.25 22 / 0.85);
    box-shadow: 0 20px 60px oklch(0.55 0.25 22 / 0.35), var(--glass-highlight);
  }

  .modal-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }

  .modal-head h3 {
    font-size: 17px;
    font-family: var(--font-sans-bold);
  }

  .modal-desc {
    font-size: 13.5px;
    color: var(--foreground-secondary);
    line-height: 1.65;
  }

  .confirm-bullets {
    padding-left: 18px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--foreground);
  }

  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 4px;
  }

  .btn-extreme-confirm {
    background: linear-gradient(135deg, oklch(0.55 0.25 24), oklch(0.46 0.24 12));
    color: #fff;
    box-shadow: 0 8px 22px oklch(0.55 0.25 24 / 0.42);
  }

  .btn-extreme-confirm:hover {
    filter: brightness(1.08);
  }

  @media (max-width: 720px) {
    .settings-wrap {
      gap: 14px;
    }
    .settings-hero,
    .settings-card {
      padding: 15px 14px;
      gap: 13px;
    }
    .settings-hero h1 {
      font-size: 18px;
    }
    .slider-ticks {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
    }
    .tick-btn {
      padding: 9px 6px;
      min-height: 62px;
    }
    .pressure-slider::-webkit-slider-thumb {
      width: 28px;
      height: 28px;
    }
    .pressure-slider::-moz-range-thumb {
      width: 28px;
      height: 28px;
    }
    .detail-grid {
      grid-template-columns: 1fr;
    }
    .pressure-footer {
      flex-direction: column;
      align-items: stretch;
    }
    .switch-row {
      justify-content: space-between;
    }
    .theme-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 7px;
    }
    .theme-card {
      padding: 11px 8px;
      align-items: center;
      text-align: center;
    }
    .theme-card small {
      display: none;
    }
    .data-stats {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .data-actions {
      display: grid;
      grid-template-columns: 1fr;
      gap: 8px;
    }
    .data-actions .btn {
      width: 100%;
      min-height: 44px;
    }
    .modal-card {
      max-height: 86dvh;
      overflow-y: auto;
      padding: 18px;
    }
  }
</style>
