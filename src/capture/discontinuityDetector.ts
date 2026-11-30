/**
 * Decides whether a frame follows a break in the media timeline (seek, loop, big jump),
 * so downstream code (stats, tracker) never diffs across it. Pure: fed by the scheduler.
 *
 * A seek is reported for every frame from `seeking` until the first frame after `seeked`.
 * That is deliberately conservative: a pre-seek frame can still arrive after `seeking`,
 * and it must not clear the flag before the first post-seek frame is seen.
 */
export class DiscontinuityDetector {
  private seekInProgress = false;
  private pending = true; // the very first frame is a discontinuity
  private lastMediaTimeSec = Number.NEGATIVE_INFINITY;

  /** @param maxForwardJumpSec a forward step bigger than this is treated as a jump */
  constructor(private readonly maxForwardJumpSec = 0.5) {}

  reset(): void {
    this.seekInProgress = false;
    this.pending = true;
    this.lastMediaTimeSec = Number.NEGATIVE_INFINITY;
  }

  onSeeking(): void {
    this.seekInProgress = true;
    this.pending = true;
  }

  onSeeked(): void {
    this.seekInProgress = false;
    this.pending = true;
  }

  /** Call once per presented frame, in order. */
  check(mediaTimeSec: number): boolean {
    const deltaSec = mediaTimeSec - this.lastMediaTimeSec;
    const jumped =
      this.lastMediaTimeSec !== Number.NEGATIVE_INFINITY &&
      (deltaSec < 0 || deltaSec > this.maxForwardJumpSec);
    const discontinuity = this.pending || this.seekInProgress || jumped;
    if (!this.seekInProgress) this.pending = false;
    this.lastMediaTimeSec = mediaTimeSec;
    return discontinuity;
  }
}
