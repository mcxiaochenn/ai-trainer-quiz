<script lang="ts">
  import { untrack } from 'svelte';
  import { store } from '../lib/storage.svelte';

  interface TopBannerState {
    id: number;
    level: 1 | 2;
    badge: string;
    headline: string;
  }

  interface DanmakuItem {
    id: number;
    text: string;
    topPct: number;
    delayMs: number;
    durationMs: number;
    fontSizePx: number;
    color: string;
    opacity: number;
    tiltDeg: number;
  }

  interface CenterSplashState {
    id: number;
    text: string;
    badge: string;
  }

  const DANMAKU_COLORS = [
    '#ff3b30',
    '#ff6b2b',
    '#ffd60a',
    '#ff2d55',
    '#ffffff',
    '#ff9f0a',
    '#ff453a',
    '#ff5ca8',
  ];

  // 11 条全屏横向轨道：避开最顶部导航栏，中段轨道透明度略降以保证底下题干清晰可读
  const LANE_TOPS = [9, 15, 21, 28, 36, 44, 53, 62, 71, 79, 87];
  const MAX_CONCURRENT_DANMAKU = 65;

  let topBanner = $state<TopBannerState | null>(null);
  let danmakuList = $state<DanmakuItem[]>([]);
  let centerSplash = $state<CenterSplashState | null>(null);
  let vignettePulse = $state<'none' | 'heavy' | 'extreme'>('none');

  let lastHandledSeq = 0;
  let itemSeq = 0;
  let bannerTimer: ReturnType<typeof setTimeout> | null = null;
  let splashTimer: ReturnType<typeof setTimeout> | null = null;
  let pulseTimer: ReturnType<typeof setTimeout> | null = null;

  function clearAllOverlays() {
    topBanner = null;
    danmakuList = [];
    centerSplash = null;
    vignettePulse = 'none';
    if (bannerTimer) clearTimeout(bannerTimer);
    if (splashTimer) clearTimeout(splashTimer);
    if (pulseTimer) clearTimeout(pulseTimer);
    bannerTimer = null;
    splashTimer = null;
    pulseTimer = null;
  }

  // 当用户把压力模式切回关闭时，立刻清屏
  $effect(() => {
    const lv = store.data.prefs.pressureLevel;
    if (lv === 0) {
      untrack(() => clearAllOverlays());
    }
  });

  // 监听压力事件派发
  $effect(() => {
    const ev = store.pressureEvent;
    if (!ev || ev.seq === lastHandledSeq) return;
    lastHandledSeq = ev.seq;

    untrack(() => {
      if (ev.level === 1 || ev.level === 2) {
        if (bannerTimer) clearTimeout(bannerTimer);
        topBanner = {
          id: ev.seq,
          level: ev.level,
          badge: ev.badge,
          headline: ev.headline,
        };
        bannerTimer = setTimeout(
          () => {
            if (topBanner?.id === ev.seq) topBanner = null;
          },
          ev.level === 1 ? 3500 : 4300,
        );

        if (ev.pulse) {
          triggerPulse('heavy', 750);
        }
        return;
      }

      // level === 3：往死里压力（18-22 条全屏弹幕 + 半透明居中超大字 + 血色脉冲）
      if (ev.centerText) {
        if (splashTimer) clearTimeout(splashTimer);
        centerSplash = {
          id: ev.seq,
          text: ev.centerText,
          badge: ev.badge,
        };
        splashTimer = setTimeout(() => {
          if (centerSplash?.id === ev.seq) centerSplash = null;
        }, 2050);
      }

      triggerPulse('extreme', 1350);

      const lines = ev.danmaku ?? [];
      if (lines.length > 0) {
        const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 640;
        const maxConcurrent = isNarrow ? 42 : MAX_CONCURRENT_DANMAKU;
        const created: DanmakuItem[] = lines.map((text, idx) => {
          const lane = LANE_TOPS[(idx + Math.floor(Math.random() * 3)) % LANE_TOPS.length];
          const jitterTop = lane + (Math.random() * 3.4 - 1.7);
          const isMiddleBand = jitterTop >= 30 && jitterTop <= 66;
          const delayMs = Math.round((idx * 42) + Math.random() * 240);
          const durationMs = Math.round(3300 + Math.random() * 2900);
          const fontSizePx = isNarrow
            ? Math.round(13 + Math.random() * 6)
            : Math.round(16 + Math.random() * 11);
          const color = DANMAKU_COLORS[Math.floor(Math.random() * DANMAKU_COLORS.length)];
          const opacity = isMiddleBand
            ? Number((0.62 + Math.random() * 0.14).toFixed(2))
            : Number((0.86 + Math.random() * 0.12).toFixed(2));
          const tiltDeg = Number((Math.random() * 4 - 2).toFixed(1));
          const id = ++itemSeq;

          setTimeout(() => {
            danmakuList = danmakuList.filter((d) => d.id !== id);
          }, delayMs + durationMs + 320);

          return {
            id,
            text,
            topPct: jitterTop,
            delayMs,
            durationMs,
            fontSizePx,
            color,
            opacity,
            tiltDeg,
          };
        });

        danmakuList = [...danmakuList, ...created].slice(-maxConcurrent);
      }
    });
  });

  function triggerPulse(kind: 'heavy' | 'extreme', durationMs: number) {
    if (pulseTimer) clearTimeout(pulseTimer);
    vignettePulse = 'none';
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => {
        vignettePulse = kind;
      });
    } else {
      vignettePulse = kind;
    }
    pulseTimer = setTimeout(() => {
      vignettePulse = 'none';
      pulseTimer = null;
    }, durationMs);
  }
</script>

<!-- 全局压力覆盖层：强制 pointer-events: none 与 user-select: none，绝不阻塞看题与点击 -->
<div class="pressure-stage" aria-live="polite" aria-atomic="false">
  {#if vignettePulse !== 'none'}
    <div class="vignette-flash is-{vignettePulse}"></div>
  {/if}

  {#if topBanner}
    {#key topBanner.id}
      <div class="top-banner is-lv-{topBanner.level}">
        <span class="banner-badge mono">{topBanner.badge}</span>
        <span class="banner-text">{topBanner.headline}</span>
      </div>
    {/key}
  {/if}

  {#if danmakuList.length > 0}
    <div class="danmaku-layer">
      {#each danmakuList as item (item.id)}
        <div
          class="danmaku-item"
          style="
            top: {item.topPct}%;
            font-size: {item.fontSizePx}px;
            color: {item.color};
            --dm-opacity: {item.opacity};
            --dm-delay: {item.delayMs}ms;
            --dm-dur: {item.durationMs}ms;
            --dm-tilt: {item.tiltDeg}deg;
          "
        >
          {item.text}
        </div>
      {/each}
    </div>
  {/if}

  {#if centerSplash}
    {#key centerSplash.id}
      <div class="center-splash">
        <div class="splash-badge mono">{centerSplash.badge}</div>
        <div class="splash-word">{centerSplash.text}</div>
      </div>
    {/key}
  {/if}

  {#if store.data.prefs.pressureLevel === 3 && store.pressureTiltCount > 0 && (store.activeTab === 'practice' || store.activeTab === 'mistakes')}
    <div class="tilt-counter mono">
      💀 往死里压力 · 本次已破防 ×{store.pressureTiltCount}
    </div>
  {/if}
</div>

<style>
  .pressure-stage {
    position: fixed;
    inset: 0;
    z-index: 320;
    pointer-events: none;
    user-select: none;
    overflow: hidden;
  }

  .pressure-stage * {
    pointer-events: none;
    user-select: none;
  }

  /* Edge Crimson Vignette Pulse */
  .vignette-flash {
    position: absolute;
    inset: 0;
  }

  .vignette-flash.is-heavy {
    box-shadow: inset 0 0 70px oklch(0.58 0.24 25 / 0.34);
    animation: vignette-pulse-heavy 720ms ease-out forwards;
  }

  .vignette-flash.is-extreme {
    box-shadow: inset 0 0 120px oklch(0.56 0.26 22 / 0.50);
    animation: vignette-pulse-extreme 1300ms ease-out forwards;
  }

  @keyframes vignette-pulse-heavy {
    0% { opacity: 0; }
    20% { opacity: 1; }
    100% { opacity: 0; }
  }

  @keyframes vignette-pulse-extreme {
    0% { opacity: 0; }
    12% { opacity: 1; }
    32% { opacity: 0.45; }
    52% { opacity: 0.95; }
    100% { opacity: 0; }
  }

  /* Level 1 & Level 2 Top Drop-down Banner */
  .top-banner {
    position: fixed;
    top: calc(var(--header-height) + 18px);
    left: 50%;
    transform: translateX(-50%);
    max-width: min(92vw, 640px);
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 11px 18px;
    border-radius: var(--radius-full);
    backdrop-filter: blur(16px) saturate(180%);
    -webkit-backdrop-filter: blur(16px) saturate(180%);
    box-shadow: var(--shadow-lg);
  }

  .top-banner.is-lv-1 {
    background: oklch(0.98 0.015 80 / 0.88);
    border: 1.5px solid var(--semantic-warn-border);
    color: var(--foreground);
    animation: mild-drop 3500ms var(--ease-material) forwards;
  }

  :global(:root[data-theme='dark']) .top-banner.is-lv-1 {
    background: oklch(0.21 0.025 80 / 0.90);
  }

  .top-banner.is-lv-2 {
    padding: 13px 22px;
    border-radius: var(--radius-lg);
    background: oklch(0.97 0.03 24 / 0.92);
    border: 2px solid oklch(0.58 0.23 24 / 0.85);
    color: oklch(0.24 0.08 24);
    box-shadow:
      0 14px 36px oklch(0.58 0.24 24 / 0.34),
      0 0 0 4px oklch(0.58 0.24 24 / 0.14);
    animation: heavy-slam 4300ms var(--ease-material) forwards;
  }

  :global(:root[data-theme='dark']) .top-banner.is-lv-2 {
    background: oklch(0.20 0.06 24 / 0.94);
    color: oklch(0.96 0.02 24);
  }

  .banner-badge {
    font-size: 11.5px;
    font-weight: 800;
    padding: 2px 9px;
    border-radius: var(--radius-full);
    white-space: nowrap;
    flex-shrink: 0;
  }

  .is-lv-1 .banner-badge {
    background: var(--semantic-warn-bg);
    color: var(--semantic-warn);
  }

  .is-lv-2 .banner-badge {
    background: oklch(0.56 0.24 24);
    color: #fff;
  }

  .banner-text {
    font-size: 14px;
    font-weight: 700;
    line-height: 1.45;
  }

  .is-lv-2 .banner-text {
    font-size: 15.5px;
  }

  @keyframes mild-drop {
    0% {
      opacity: 0;
      transform: translate(-50%, -26px) scale(0.96);
    }
    10% {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
    86% {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
    100% {
      opacity: 0;
      transform: translate(-50%, -18px) scale(0.97);
    }
  }

  @keyframes heavy-slam {
    0% {
      opacity: 0;
      transform: translate(-50%, -36px) scale(0.92);
    }
    7% {
      opacity: 1;
      transform: translate(-50%, 4px) scale(1.03);
    }
    10% {
      transform: translate(calc(-50% - 7px), 0) scale(1);
    }
    13% {
      transform: translate(calc(-50% + 7px), 0) scale(1);
    }
    16% {
      transform: translate(calc(-50% - 4px), 0) scale(1);
    }
    19% {
      transform: translate(-50%, 0) scale(1);
    }
    88% {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
    100% {
      opacity: 0;
      transform: translate(-50%, -20px) scale(0.96);
    }
  }

  /* Level 3 Danmaku Barrage */
  .danmaku-layer {
    position: absolute;
    inset: 0;
  }

  .danmaku-item {
    position: absolute;
    left: 0;
    white-space: nowrap;
    font-family: var(--font-sans-bold);
    font-weight: 900;
    letter-spacing: 0.02em;
    opacity: 0;
    text-shadow:
      0 2px 6px rgba(0, 0, 0, 0.78),
      -1.5px -1.5px 0 rgba(0, 0, 0, 0.72),
      1.5px -1.5px 0 rgba(0, 0, 0, 0.72),
      -1.5px 1.5px 0 rgba(0, 0, 0, 0.72),
      1.5px 1.5px 0 rgba(0, 0, 0, 0.72);
    will-change: transform, opacity;
    animation: danmaku-fly var(--dm-dur) linear var(--dm-delay) forwards;
  }

  @keyframes danmaku-fly {
    0% {
      opacity: var(--dm-opacity);
      transform: translate3d(104vw, 0, 0) rotate(var(--dm-tilt));
    }
    92% {
      opacity: var(--dm-opacity);
    }
    100% {
      opacity: 0;
      transform: translate3d(-115%, 0, 0) rotate(var(--dm-tilt));
    }
  }

  /* Level 3 Giant Centered Splash — 高冲击且半透明穿透，不遮挡底下看题 */
  .center-splash {
    position: fixed;
    left: 50%;
    top: 48%;
    transform: translate(-50%, -50%);
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    max-width: 94vw;
    animation: splash-blast 2000ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .splash-badge {
    font-size: 13px;
    font-weight: 800;
    padding: 4px 14px;
    border-radius: var(--radius-full);
    background: rgba(220, 38, 38, 0.62);
    color: #fff;
    letter-spacing: 0.04em;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
  }

  .splash-word {
    font-family: var(--font-sans-bold);
    font-size: clamp(2.5rem, 7.6vw, 5.4rem);
    font-weight: 900;
    line-height: 1.08;
    letter-spacing: 0.04em;
    color: rgba(255, 59, 48, 0.74);
    -webkit-text-stroke: 2px rgba(255, 255, 255, 0.72);
    text-shadow:
      0 6px 26px rgba(220, 38, 38, 0.55),
      0 2px 8px rgba(0, 0, 0, 0.55);
  }

  @keyframes splash-blast {
    0% {
      opacity: 0;
      transform: translate(-50%, -50%) scale(1.65) rotate(-5deg);
    }
    11% {
      opacity: 0.62;
      transform: translate(-50%, -50%) scale(0.98) rotate(2deg);
    }
    20% {
      opacity: 0.42;
      transform: translate(calc(-50% + 5px), calc(-50% - 3px)) scale(1.03) rotate(-1.5deg);
    }
    30% {
      opacity: 0.30;
      transform: translate(calc(-50% - 4px), calc(-50% + 2px)) scale(1) rotate(1deg);
    }
    76% {
      opacity: 0.26;
      transform: translate(-50%, -50%) scale(1.02) rotate(0deg);
    }
    100% {
      opacity: 0;
      transform: translate(-50%, -56%) scale(1.12) rotate(0deg);
    }
  }

  /* Corner Tilt Counter */
  .tilt-counter {
    position: fixed;
    left: 16px;
    bottom: 16px;
    padding: 6px 12px;
    border-radius: var(--radius-full);
    background: oklch(0.22 0.09 24 / 0.80);
    border: 1px solid oklch(0.62 0.24 24 / 0.65);
    color: #ffe4e6;
    font-size: 12px;
    font-weight: 700;
    box-shadow: 0 6px 20px oklch(0.55 0.25 24 / 0.28);
  }

  @media (max-width: 768px) {
    .top-banner {
      top: calc(64px + env(safe-area-inset-top));
      width: calc(100vw - 24px);
      max-width: 440px;
      padding: 10px 14px;
      border-radius: var(--radius-md);
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }

    .top-banner.is-lv-2 {
      padding: 11px 15px;
    }

    .banner-text,
    .is-lv-2 .banner-text {
      font-size: 13.5px;
    }

    .splash-word {
      font-size: clamp(1.85rem, 9.2vw, 3.2rem);
      -webkit-text-stroke: 1.5px rgba(255, 255, 255, 0.72);
      word-break: keep-all;
    }

    .tilt-counter {
      left: 12px;
      bottom: calc(78px + env(safe-area-inset-bottom));
      font-size: 11px;
      padding: 5px 10px;
    }
  }
</style>
