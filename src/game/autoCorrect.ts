/**
 * Auto-correcting the targets early in a round (SPEC 5.9). Pure: no DOM, no clock; times are
 * seconds of footage on the round timeline, positions unmirrored video pixels.
 *
 * Once per run, `windowSec` after the first scored throw (or as soon after as there are enough
 * throws), both targets are shifted together by how far the throws peaked from them, and the run's
 * peaks so far are scored again against the shifted targets.
 */
import type { Peak } from '../track/peakDetector';
import { median } from '../util/median';
import { evaluatePeak, type HitResult } from './hits';
import { roundThrow, type RoundThrow, type RoundTimeline } from './roundLog';
import { addResult, emptyStats, type SessionStats } from './stats';
import type { TargetPair } from './targets';

export const windowSec = 5;
/** Fewest scored throws a correction is made from, at least one of them on each side. */
export const minThrows = 4;
/** A shift smaller than this many target radii is not worth moving for. */
export const minShiftRadii = 0.1;

export interface Shift {
  dxPx: number;
  dyPx: number;
}

/** A peak of the run, with what is needed to score it again. */
export interface RunPeak {
  peak: Peak;
  /** The targets it was scored against. */
  targets: TargetPair;
  /** The apex on the round timeline, and the timeline's segment (see `RoundThrow`). */
  tSec: number;
  segment: number;
  /** Null for a peak too low to count. */
  result: HitResult | null;
}

/**
 * The shift that centers the targets on the throws: each side's median offset from its target,
 * then the average of the two sides, so uneven numbers of throws do not bias it. Only hits and
 * misses count. Null with too few of them or none on one side.
 */
export function correctionShift(results: readonly HitResult[]): Shift | null {
  const left = results.filter((r) => r.side === 'left');
  const right = results.filter((r) => r.side === 'right');
  if (results.length < minThrows || left.length === 0 || right.length === 0) return null;
  const meanOfSideMedians = (of: (r: HitResult) => number): number =>
    (median(left.map(of)) + median(right.map(of))) / 2;
  return { dxPx: meanOfSideMedians((r) => r.dxPx), dyPx: meanOfSideMedians((r) => r.dyPx) };
}

export function isWorthMoving(shift: Shift, radiusPx: number): boolean {
  return Math.hypot(shift.dxPx, shift.dyPx) >= minShiftRadii * radiusPx;
}

export function translatePair(pair: TargetPair, shift: Shift): TargetPair {
  const move = (c: TargetPair['left']): TargetPair['left'] => ({
    xPx: c.xPx + shift.dxPx,
    yPx: c.yPx + shift.dyPx,
    radiusPx: c.radiusPx,
  });
  return { left: move(pair.left), right: move(pair.right) };
}

/**
 * The peaks scored again as if their targets had been `shift` from where they were (each keeps the
 * radius it was thrown at). A peak that was too low may now count, and the reverse.
 */
export function rescore(peaks: readonly RunPeak[], shift: Shift): RunPeak[] {
  return peaks.map((p) => {
    const targets = translatePair(p.targets, shift);
    return { ...p, targets, result: evaluatePeak(p.peak, targets) };
  });
}

/** The run's stats and dashboard throws, built afresh from its peaks (after `rescore`). */
export function rebuildRun(
  peaks: readonly RunPeak[],
  timeline: RoundTimeline,
): { stats: SessionStats; throws: RoundThrow[] } {
  let stats = emptyStats();
  const throws: RoundThrow[] = [];
  for (const { result, tSec, segment } of peaks) {
    if (result === null) continue;
    stats = addResult(stats, result);
    // The time and segment the peak had when it was thrown, not the timeline's now.
    throws.push({ ...roundThrow(result, timeline), tSec, segment });
  }
  return { stats, throws };
}

/** Collects a run's peaks and says, once, when and how far to move the targets. */
export class AutoCorrector {
  private armed = false;
  private peaks: RunPeak[] = [];

  /** A run begins. */
  arm(): void {
    this.armed = true;
    this.peaks = [];
  }

  /** The run is over, was corrected, or the targets were set by hand. */
  disarm(): void {
    this.armed = false;
    this.peaks = [];
  }

  /** Forgets the peaks (the stats were reset); the window starts over. */
  clear(): void {
    this.peaks = [];
  }

  get active(): boolean {
    return this.armed;
  }

  add(peak: RunPeak): void {
    if (this.armed) this.peaks.push(peak);
  }

  /**
   * At round time `nowSec`: null until the window has passed and there are enough throws. Then,
   * once, the shift and the run's peaks, and the corrector disarms.
   */
  take(nowSec: number): { shift: Shift; peaks: RunPeak[] } | null {
    if (!this.armed) return null;
    const results = this.peaks.flatMap((p) => (p.result === null ? [] : [p.result]));
    const first = this.peaks.find((p) => p.result !== null);
    if (first === undefined || nowSec - first.tSec < windowSec) return null;
    const shift = correctionShift(results);
    if (shift === null) return null;
    const peaks = this.peaks;
    this.disarm();
    return { shift, peaks };
  }
}
