import { describe, expect, it } from 'vitest';
import type { Peak } from '../track/peakDetector';
import {
  AutoCorrector,
  correctionShift,
  isWorthMoving,
  rebuildRun,
  rescore,
  windowSec,
  type RunPeak,
} from './autoCorrect';
import { evaluatePeak, type HitResult } from './hits';
import { RoundTimeline } from './roundLog';
import type { TargetPair } from './targets';

const pair: TargetPair = {
  left: { xPx: 400, yPx: 300, radiusPx: 50 },
  right: { xPx: 800, yPx: 300, radiusPx: 50 },
};

const peakAt = (xPx: number, yPx: number): Peak => ({
  trackId: 1,
  classId: 0,
  tSec: 0,
  detectedSec: 0,
  xPx,
  yPx,
  rmsPx: 0,
  samples: 5,
});

const runPeak = (xPx: number, yPx: number, tSec = 0): RunPeak => {
  const peak = peakAt(xPx, yPx);
  return { peak, targets: pair, tSec, segment: 0, result: evaluatePeak(peak, pair) };
};

const results = (...at: [number, number][]): HitResult[] =>
  at.flatMap(([x, y]) => {
    const r = evaluatePeak(peakAt(x, y), pair);
    return r === null ? [] : [r];
  });

describe('correctionShift', () => {
  it('is the offset common to both sides', () => {
    const shift = correctionShift(results([430, 320], [430, 320], [830, 320], [830, 320]));
    expect(shift).toEqual({ dxPx: 30, dyPx: 20 });
  });

  it('leaves the center alone when the throws are only narrower than the targets', () => {
    const shift = correctionShift(results([420, 300], [420, 300], [780, 300], [780, 300]));
    expect(shift).toEqual({ dxPx: 0, dyPx: 0 });
  });

  it('weighs the sides equally and ignores a stray throw', () => {
    const shift = correctionShift(
      results([400, 310], [400, 310], [400, 310], [400, 310], [400, 100], [800, 330]),
    );
    expect(shift).toEqual({ dxPx: 0, dyPx: 20 });
  });

  it('needs enough throws, on both sides', () => {
    expect(correctionShift(results([400, 300], [800, 300], [800, 300]))).toBeNull();
    expect(correctionShift(results([800, 300], [800, 300], [800, 300], [800, 300]))).toBeNull();
  });
});

describe('isWorthMoving', () => {
  it('ignores a tiny shift', () => {
    expect(isWorthMoving({ dxPx: 3, dyPx: 3 }, 50)).toBe(false);
    expect(isWorthMoving({ dxPx: 0, dyPx: 5 }, 50)).toBe(true);
  });
});

describe('rescore', () => {
  it('scores every peak against the shifted targets, in both directions', () => {
    // Low enough to be ignored before; high enough above to count before and not after.
    const low = runPeak(400, 420);
    const high = runPeak(800, 230);
    expect(low.result).toBeNull();
    expect(high.result?.hit).toBe(false);
    const [lowAfter, highAfter] = rescore([low, high], { dxPx: 0, dyPx: 100 });
    expect(lowAfter?.result?.hit).toBe(true);
    expect(highAfter?.result?.dyPx).toBe(-170);
    const [highUp] = rescore([runPeak(800, 390)], { dxPx: 0, dyPx: -100 });
    expect(highUp?.result).toBeNull();
  });
});

describe('rescore with other radii, and rebuildRun', () => {
  it('keeps each throw’s radius, time and segment, and counts streaks afresh', () => {
    const small: TargetPair = {
      left: { ...pair.left, radiusPx: 20 },
      right: { ...pair.right, radiusPx: 20 },
    };
    const peak = peakAt(400, 330);
    const thrownSmall: RunPeak = {
      ...runPeak(400, 330, 1),
      targets: small,
      result: evaluatePeak(peak, small),
    };
    const after = rescore([thrownSmall, { ...runPeak(800, 330, 2), segment: 1 }], {
      dxPx: 0,
      dyPx: 30,
    });
    expect(after.map((p) => p.result?.radiusPx)).toEqual([20, 50]);
    const { stats, throws } = rebuildRun(after, new RoundTimeline());
    expect(stats).toMatchObject({ scored: 2, hits: 2, bestStreak: 2 });
    expect(throws.map((t) => [t.tSec, t.segment])).toEqual([
      [1, 0],
      [2, 1],
    ]);
  });
});

describe('AutoCorrector', () => {
  const throws = (a: AutoCorrector, tSec: number): void => {
    for (const x of [400, 800, 400, 800]) a.add(runPeak(x, 320, tSec));
  };

  it('waits for the window after the first scored throw, then fires once', () => {
    const a = new AutoCorrector();
    a.arm();
    a.add(runPeak(400, 900, 0)); // too low: does not start the window
    throws(a, 2);
    expect(a.take(2 + windowSec - 0.1)).toBeNull();
    const due = a.take(2 + windowSec);
    expect(due?.shift).toEqual({ dxPx: 0, dyPx: 20 });
    expect(due?.peaks).toHaveLength(5);
    expect(a.active).toBe(false);
    expect(a.take(100)).toBeNull();
  });

  it('waits past the window until there are enough throws', () => {
    const a = new AutoCorrector();
    a.arm();
    a.add(runPeak(400, 320, 0));
    expect(a.take(20)).toBeNull();
    throws(a, 21);
    expect(a.take(21)).not.toBeNull();
  });

  it('does nothing unless armed, and clear forgets the throws', () => {
    const a = new AutoCorrector();
    throws(a, 0);
    expect(a.take(10)).toBeNull();
    a.arm();
    throws(a, 0);
    a.clear();
    expect(a.take(10)).toBeNull();
    expect(a.active).toBe(true);
    throws(a, 10);
    a.disarm();
    expect(a.take(30)).toBeNull();
  });
});
