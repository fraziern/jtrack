/**
 * How many balls the player juggles (SPEC 7.1). The player picks it; the tracker uses it to be
 * stricter about new tracks once that many balls are known, and the HUD says when fewer or more
 * are tracked. Pure: no DOM, no clock.
 */

export const ballCounts = [3, 4, 5] as const;
export type BallCount = (typeof ballCounts)[number];
export const defaultBallCount: BallCount = 3;

export function isBallCount(v: unknown): v is BallCount {
  return ballCounts.some((n) => n === v);
}

/**
 * A stored number or a menu's text as a ball count; anything else is the default. Settings use
 * `isBallCount` instead, so a saved string is rejected there but a menu's text is accepted here.
 */
export function parseBallCount(v: unknown): BallCount {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return isBallCount(n) ? n : defaultBallCount;
}

/** How long the tracked count must differ from the ball count before it is reported. */
export const mismatchSec = 2;

/**
 * Tells when the number of tracked balls has not matched the player's ball count for
 * `mismatchSec` in a row. Paused or empty video resets it: a ball count of 0 while nobody is
 * juggling (or a clip is paused) is not a mismatch.
 */
export class BallCountWatch {
  private sinceSec: number | null = null;

  /**
   * @param tSec the frame's media time
   * @param tracked confirmed balls: active plus held tracks
   * @param expected the player's ball count
   * @param juggling whether anything is moving: at least one active (airborne or caught) ball
   * @returns the mismatch (tracked - expected) once it has lasted, else null
   */
  update(tSec: number, tracked: number, expected: number, juggling: boolean): number | null {
    if (!juggling || tracked === expected) {
      this.sinceSec = null;
      return null;
    }
    // A seek or loop back in time starts the count again.
    if (this.sinceSec !== null && tSec < this.sinceSec) this.sinceSec = null;
    this.sinceSec ??= tSec;
    return tSec - this.sinceSec >= mismatchSec ? tracked - expected : null;
  }

  reset(): void {
    this.sinceSec = null;
  }
}

/** HUD text for the tracked count, e.g. "4 of 5 balls (1 missing)". */
export function ballCountText(tracked: number, expected: number): string {
  const diff = tracked - expected;
  if (diff === 0) return `${String(tracked)} of ${String(expected)} balls`;
  const word = diff < 0 ? `${String(-diff)} missing` : `${String(diff)} extra`;
  return `${String(tracked)} of ${String(expected)} balls (${word})`;
}
