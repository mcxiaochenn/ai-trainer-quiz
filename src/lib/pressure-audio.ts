/**
 * 压力模式纯 Web Audio API 合成音效（零外部音频依赖，SSR 安全，自动捕获浏览器自动播放限制）
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(
  ctx: AudioContext,
  opts: {
    type: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    startOffset: number;
    duration: number;
    gain: number;
  },
) {
  const now = ctx.currentTime + opts.startOffset;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freqStart, now);
  if (opts.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), now + opts.duration);
  }

  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(opts.gain, now + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + opts.duration + 0.02);
}

export function playPressureSound(level: 1 | 2 | 3, isTimeout = false) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (level === 1) {
      // 温和两段下行小提醒
      playTone(ctx, { type: 'sine', freqStart: 580, freqEnd: 520, startOffset: 0, duration: 0.11, gain: 0.06 });
      playTone(ctx, { type: 'sine', freqStart: 440, freqEnd: 390, startOffset: 0.11, duration: 0.14, gain: 0.05 });
      return;
    }

    if (level === 2) {
      // 低沉错误蜂鸣双响
      playTone(ctx, { type: 'sawtooth', freqStart: 240, freqEnd: 170, startOffset: 0, duration: 0.16, gain: 0.08 });
      playTone(ctx, { type: 'sawtooth', freqStart: 190, freqEnd: 130, startOffset: 0.17, duration: 0.22, gain: 0.09 });
      return;
    }

    // level === 3：高能急促三连蜂鸣 + 低频重击
    if (isTimeout) {
      playTone(ctx, { type: 'square', freqStart: 880, freqEnd: 660, startOffset: 0, duration: 0.09, gain: 0.09 });
      playTone(ctx, { type: 'square', freqStart: 920, freqEnd: 620, startOffset: 0.11, duration: 0.09, gain: 0.1 });
      playTone(ctx, { type: 'square', freqStart: 980, freqEnd: 540, startOffset: 0.22, duration: 0.14, gain: 0.11 });
    } else {
      playTone(ctx, { type: 'sawtooth', freqStart: 320, freqEnd: 95, startOffset: 0, duration: 0.24, gain: 0.12 });
      playTone(ctx, { type: 'square', freqStart: 620, freqEnd: 420, startOffset: 0.05, duration: 0.1, gain: 0.08 });
      playTone(ctx, { type: 'sawtooth', freqStart: 180, freqEnd: 75, startOffset: 0.2, duration: 0.26, gain: 0.11 });
    }
  } catch {
    // 静默忽略浏览器音频策略异常
  }
}
