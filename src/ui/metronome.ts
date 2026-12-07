import { beatPulse, clampBpm, periodSecOf, type BeatGrid } from '../game/metronome';
import type { AudioFeedback } from './audioFeedback';

/** Ticks are scheduled this far ahead of the audio clock, by a timer that runs every `lookMs`. */
const lookAheadSec = 0.1;
const lookMs = 25;
/** The first tick comes this long after `start`, so it is scheduled in time. */
const firstTickDelaySec = 0.1;
const tickHz = 1000;
const tickSec = 0.06;
/** The reverb-like tail of an on-beat hit (SPEC 6.12): its length and level. */
const tailSec = 1.5;
const tailGain = 0.18;
/** After a stop the grid is still given for this long, so the round's last throws are judged. */
const graceAfterStopMs = 1000;

/**
 * The metronome (SPEC 6.12): ticks on the audio clock, a `BeatGrid` of when they are heard (on the
 * `performance.now()` clock, so the game can compare an apex with a beat), and the pulse that the
 * targets and trails draw. It shares the `AudioContext` of `AudioFeedback`, and so its unlock and
 * Sound switch; with the sound off the grid and pulse still run, just silently.
 */
export class Metronome {
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextTickCtxSec = 0;
  private gridNow: BeatGrid | null = null;
  private graceUntilMs = 0;
  private convolver: ConvolverNode | null = null;

  constructor(private readonly audio: AudioFeedback) {}

  get running(): boolean {
    return this.timer !== null;
  }

  /**
   * When the beats are heard, or null when it has not run (or has been stopped a while, or has no
   * audio to time it by). Kept briefly after a stop: a peak is found a little after its apex.
   */
  grid(): BeatGrid | null {
    return this.running || performance.now() < this.graceUntilMs ? this.gridNow : null;
  }

  /** 0 to 1: how strongly to draw the beat's pulse at `nowMs` (`performance.now()`). */
  pulse(nowMs: number): number {
    return this.running ? beatPulse(this.gridNow, nowMs / 1000) : 0;
  }

  /** Starts at `bpm`, the first tick a moment from now. Does nothing without a running audio context. */
  start(bpm: number): void {
    this.stop();
    this.gridNow = null;
    const ctx = this.audio.context;
    if (ctx?.state !== 'running') return;
    const periodSec = periodSecOf(clampBpm(bpm));
    this.nextTickCtxSec = ctx.currentTime + firstTickDelaySec;
    this.gridNow = { originSec: this.heardAtWallSec(ctx, this.nextTickCtxSec), periodSec };
    this.timer = setInterval(() => {
      this.schedule(periodSec);
    }, lookMs);
    this.schedule(periodSec);
  }

  /**
   * When audio-clock time `ctxSec` is heard, on the `performance.now()` clock. The context's own
   * output timestamp pairs a context time with the wall time it leaves the speaker (latency
   * included); without one, the current time plus the reported output latency.
   */
  private heardAtWallSec(ctx: AudioContext, ctxSec: number): number {
    const out = ctx.getOutputTimestamp();
    if (
      out.contextTime !== undefined &&
      out.performanceTime !== undefined &&
      out.performanceTime > 0
    ) {
      return out.performanceTime / 1000 + (ctxSec - out.contextTime);
    }
    const latencySec = ctx.outputLatency > 0 ? ctx.outputLatency : ctx.baseLatency;
    return performance.now() / 1000 + (ctxSec - ctx.currentTime) + latencySec;
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.graceUntilMs = performance.now() + graceAfterStopMs;
    }
    this.timer = null;
  }

  private schedule(periodSec: number): void {
    const ctx = this.audio.context;
    if (ctx === null) return;
    while (this.nextTickCtxSec < ctx.currentTime + lookAheadSec) {
      this.tick(ctx, this.nextTickCtxSec);
      this.nextTickCtxSec += periodSec;
    }
  }

  private tick(ctx: AudioContext, atSec: number): void {
    if (!this.audio.enabled) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = tickHz;
    gain.gain.setValueAtTime(0.0001, atSec);
    gain.gain.exponentialRampToValueAtTime(0.22, atSec + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, atSec + tickSec);
    osc.connect(gain).connect(ctx.destination);
    osc.start(atSec);
    osc.stop(atSec + tickSec + 0.02);
  }

  /** The soft, long tail after an on-beat hit: the tick's pitch, through a generated reverb, wet only. */
  playOnBeatTail(): void {
    const ctx = this.audio.context;
    if (!this.audio.enabled || ctx?.state !== 'running') return;
    this.convolver ??= makeReverb(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = tickHz;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(tailGain, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain).connect(this.convolver).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }
}

/** An impulse response of exponentially decaying stereo noise: a plain, smooth reverb. */
function makeReverb(ctx: AudioContext): ConvolverNode {
  const length = Math.floor(ctx.sampleRate * tailSec);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
    }
  }
  const convolver = ctx.createConvolver();
  convolver.buffer = impulse;
  return convolver;
}
