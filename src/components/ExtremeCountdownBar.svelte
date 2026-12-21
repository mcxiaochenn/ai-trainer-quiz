<script lang="ts">
  import { untrack } from 'svelte';
  import {
    EXTREME_REPEAT_COOLDOWN_MS,
    EXTREME_TIMEOUT_MS,
  } from '../lib/pressure-engine';
  import { isTypingTarget } from '../lib/shortcuts';

  interface Props {
    active: boolean;
    questionKey: string;
    paused?: boolean;
    onTimeout: (elapsedMs: number) => void;
  }

  let { active, questionKey, paused = false, onTimeout }: Props = $props();

  let elapsedMs = $state(0);
  let timeoutHits = $state(0);
  let docHidden = $state(false);
  let typingFocused = $state(false);

  const isRunning = $derived(active && !paused && !docHidden && !typingFocused);
  const remainingMs = $derived(Math.max(0, EXTREME_TIMEOUT_MS - elapsedMs));
  const progressPct = $derived(Math.max(0, Math.min(100, (remainingMs / EXTREME_TIMEOUT_MS) * 100)));
  const isUrgent = $derived(remainingMs > 0 && remainingMs <= 800);
  const isOverdue = $derived(elapsedMs >= EXTREME_TIMEOUT_MS);
  const overdueSec = $derived(((elapsedMs - EXTREME_TIMEOUT_MS) / 1000).toFixed(1));

  // 切出浏览器标签页或在输入框（如写错因笔记）打字时自动暂停，避免后台无意义狂刷弹幕
  $effect(() => {
    if (typeof document === 'undefined') return;
    docHidden = document.visibilityState === 'hidden';
    const onVis = () => {
      docHidden = document.visibilityState === 'hidden';
    };
    const onFocusChange = () => {
      typingFocused = isTypingTarget(document.activeElement);
    };
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('focusin', onFocusChange);
    document.addEventListener('focusout', onFocusChange);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('focusin', onFocusChange);
      document.removeEventListener('focusout', onFocusChange);
    };
  });

  // 切换题目或退出活跃态时重置计时
  let lastKey = '';
  $effect(() => {
    const key = active ? questionKey : '';
    if (key !== lastKey) {
      lastKey = key;
      untrack(() => {
        elapsedMs = 0;
        timeoutHits = 0;
      });
    }
  });

  // 50ms 精度计时，超过 2.0s 立刻触发，此后每 3.5s 补喷一轮
  $effect(() => {
    if (!isRunning) return;
    let lastTick = performance.now();
    const handle = setInterval(() => {
      const now = performance.now();
      const delta = Math.max(0, Math.min(250, now - lastTick));
      lastTick = now;
      elapsedMs += delta;

      const expectedHits =
        elapsedMs < EXTREME_TIMEOUT_MS
          ? 0
          : 1 + Math.floor((elapsedMs - EXTREME_TIMEOUT_MS) / EXTREME_REPEAT_COOLDOWN_MS);
      if (expectedHits > timeoutHits) {
        timeoutHits = expectedHits;
        onTimeout(elapsedMs);
      }
    }, 50);

    return () => clearInterval(handle);
  });
</script>

{#if active}
  <div class="extreme-bar {isOverdue ? 'is-overdue' : isUrgent ? 'is-urgent' : ''}" role="timer">
    <div class="bar-top">
      <span class="bar-label">
        {#if paused || docHidden || typingFocused}
          ⏸ 往死里倒计时已暂停
        {:else if isOverdue}
          💀 已超时 <strong class="mono">+{overdueSec}s</strong> · 还在发呆？！赶紧选！！
        {:else}
          💣 往死里 2 秒催命：快选出来！
        {/if}
      </span>
      <span class="bar-clock mono">
        {isOverdue ? `炸屏 ×${timeoutHits}` : `${(remainingMs / 1000).toFixed(1)}s`}
      </span>
    </div>
    <div class="bar-track">
      <div
        class="bar-fill"
        style="width: {isOverdue ? 100 : progressPct}%"
      ></div>
    </div>
  </div>
{/if}

<style>
  .extreme-bar {
    padding: 9px 14px;
    border-radius: var(--radius-md);
    border: 1.5px solid oklch(0.62 0.22 30 / 0.45);
    background: oklch(0.60 0.22 28 / 0.10);
    display: flex;
    flex-direction: column;
    gap: 6px;
    transition: border-color var(--duration-fast), background var(--duration-fast);
  }

  .extreme-bar.is-urgent {
    border-color: oklch(0.60 0.25 24 / 0.85);
    background: oklch(0.60 0.25 24 / 0.17);
    animation: urgent-jitter 160ms linear infinite;
  }

  .extreme-bar.is-overdue {
    border-color: oklch(0.58 0.26 22);
    background: oklch(0.56 0.26 22 / 0.22);
    box-shadow: 0 0 0 3px oklch(0.58 0.26 22 / 0.16);
    animation: overdue-pulse 560ms ease-in-out infinite;
  }

  .bar-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    font-size: 12.5px;
    font-weight: 700;
  }

  .bar-label {
    color: var(--semantic-wrong);
  }

  .bar-clock {
    font-size: 13px;
    font-weight: 800;
    color: var(--semantic-wrong);
  }

  .bar-track {
    width: 100%;
    height: 6px;
    border-radius: var(--radius-full);
    background: oklch(0.58 0.20 25 / 0.18);
    overflow: hidden;
  }

  .bar-fill {
    height: 100%;
    border-radius: var(--radius-full);
    background: linear-gradient(90deg, oklch(0.68 0.20 45), oklch(0.58 0.25 22));
    transition: width 50ms linear;
  }

  .is-overdue .bar-fill {
    background: oklch(0.56 0.26 22);
  }

  @keyframes urgent-jitter {
    0%, 100% { transform: translateX(0); }
    25% { transform: translateX(-2px); }
    75% { transform: translateX(2px); }
  }

  @keyframes overdue-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.78; }
  }
</style>
