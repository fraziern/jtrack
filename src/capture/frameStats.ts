export interface FrameSample {
  /** Wall-clock time the frame callback ran (performance.now() / rVFC `now`), ms. */
  nowMs: number;
  /** Presentation timestamp of the frame in the media timeline, seconds. */
  mediaTimeSec: number;
  /** rVFC `presentedFrames`: frames the compositor has presented so far. */
  presentedFrames: number;
  /** True after a seek / backwards jump: deltas across it are meaningless. */
  discontinuity: boolean;
}

export interface FrameStatsSnapshot {
  /** Frame callbacks per wall-clock second (scales with playback rate). */
  captureFps: number;
  /** The clip's own frame rate from media-time deltas (independent of playback rate). */
  clipFps: number;
  /** Frames presented that the callback never saw, since the last reset. */
  droppedFrames: number;
}

/**
 * Rolling frame-rate and dropped-frame statistics. Pure: no DOM or clock access,
 * so it can be unit-tested and replayed.
 */
export class FrameStats {
  private readonly wallTimesMs: number[] = [];
  private readonly mediaDeltasSec: number[] = [];
  private lastSample: FrameSample | null = null;
  private droppedFrames = 0;

  /**
   * @param windowMs wall-clock window for captureFps
   * @param maxDeltas number of recent media-time deltas used for clipFps (median)
   */
  constructor(
    private readonly windowMs = 1000,
    private readonly maxDeltas = 120,
  ) {}

  reset(): void {
    this.wallTimesMs.length = 0;
    this.mediaDeltasSec.length = 0;
    this.lastSample = null;
    this.droppedFrames = 0;
  }

  add(sample: FrameSample): void {
    const last = this.lastSample;
    if (sample.discontinuity || last === null) {
      // Restart rate windows; drops can't be judged across a seek.
      this.wallTimesMs.length = 0;
      this.mediaDeltasSec.length = 0;
    } else {
      const missed = sample.presentedFrames - last.presentedFrames - 1;
      if (missed > 0) this.droppedFrames += missed;
      const deltaSec = sample.mediaTimeSec - last.mediaTimeSec;
      if (deltaSec > 0) {
        // A missed callback spans several frames; dividing keeps the per-frame delta.
        const framesSpanned = Math.max(1, sample.presentedFrames - last.presentedFrames);
        this.mediaDeltasSec.push(deltaSec / framesSpanned);
        if (this.mediaDeltasSec.length > this.maxDeltas) this.mediaDeltasSec.shift();
      }
    }
    this.wallTimesMs.push(sample.nowMs);
    while (
      this.wallTimesMs.length > 0 &&
      (this.wallTimesMs[0] ?? sample.nowMs) < sample.nowMs - this.windowMs
    ) {
      this.wallTimesMs.shift();
    }
    this.lastSample = sample;
  }

  snapshot(): FrameStatsSnapshot {
    return {
      captureFps: this.captureFps(),
      clipFps: this.clipFps(),
      droppedFrames: this.droppedFrames,
    };
  }

  private captureFps(): number {
    const n = this.wallTimesMs.length;
    const first = this.wallTimesMs[0];
    const last = this.wallTimesMs[n - 1];
    if (n < 2 || first === undefined || last === undefined || last <= first) return 0;
    return ((n - 1) * 1000) / (last - first);
  }

  private clipFps(): number {
    if (this.mediaDeltasSec.length === 0) return 0;
    const sorted = [...this.mediaDeltasSec].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const medianSec =
      sorted.length % 2 === 1
        ? (sorted[mid] ?? 0)
        : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
    return medianSec > 0 ? 1 / medianSec : 0;
  }
}
