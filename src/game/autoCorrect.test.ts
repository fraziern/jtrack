import { describe, expect, it } from 'vitest';
import type { Peak } from '../track/peakDetector';
import {
  AutoCorrector,
  correctionShift,
  isWorthMoving,
  peakLagSec,
  rebuildRun,
  rescore,
  windowSec,
  type RunPeak,
} from './autoCorrect';
import { dropSec } from './drop';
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

describe('rebuildRun and the metronome (SPEC 6.12)', () => {
  it('keeps each peak’s timing: the bonus goes to a hit that is on the beat after rescoring', () => {
    const onBeatHit: RunPeak = { ...runPeak(400, 300, 1), timing: 'onBeat' };
    const onBeatMiss: RunPeak = { ...runPeak(400, 500, 2), timing: 'onBeat' }; // a miss: no bonus
    const early: RunPeak = { ...runPeak(800, 300, 3), timing: 'early' };
    const { stats } = rebuildRun([onBeatHit, onBeatMiss, early], new RoundTimeline());
    expect([stats.onBeat, stats.early, stats.late]).toEqual([1, 1, 0]);
    // A shift that moves the first throw out of its target loses the bonus with the hit.
    const moved = rescore([onBeatHit], { dxPx: 0, dyPx: 200 });
    expect(rebuildRun(moved, new RoundTimeline()).stats.onBeat).toBe(0);
  });
});

describe('AutoCorrector', () => {
  /** Four scored throws, 0.5 s apart from `tSec`, `dyPx` below the targets. */
  const throws = (a: AutoCorrector, tSec: number, dyPx = 20): void => {
    [400, 800, 400, 800].forEach((x, i) => {
      a.add(runPeak(x, 300 + dyPx, tSec + 0.5 * i));
    });
  };
  /** A throw every second from `fromSec` through `toSec`, alternating sides, so there is no drop. */
  const keepThrowing = (a: AutoCorrector, fromSec: number, toSec: number, dyPx = 20): void => {
    for (let t = fromSec; t <= toSec; t++) a.add(runPeak(t % 2 === 0 ? 400 : 800, 300 + dyPx, t));
  };

  it('waits for the window after the first scored throw, then fires once', () => {
    const a = new AutoCorrector();
    a.arm();
    a.add(runPeak(400, 900, 0)); // too low: does not start the window
    throws(a, 2);
    keepThrowing(a, 4, 7);
    expect(a.take(2 + windowSec - 0.1)).toBeNull();
    expect(a.take(2 + windowSec)).toEqual({ shift: { dxPx: 0, dyPx: 20 }, from: 0 });
    expect(a.active).toBe(true); // still collecting, for the drop
    expect(a.take(100)).toBeNull();
  });

  it('waits past the window until there are enough throws', () => {
    const a = new AutoCorrector();
    a.arm();
    a.add(runPeak(400, 320, 0));
    expect(a.take(20)).toBeNull();
    throws(a, 21);
    expect(a.take(26)).not.toBeNull();
  });

  it('turns back on after a drop, measuring and rescoring only the throws since', () => {
    const a = new AutoCorrector();
    a.arm();
    throws(a, 0);
    const first = a.take(windowSec);
    expect(first).not.toBeNull();
    if (first === null) return;
    a.apply(first);
    expect(a.checkDrop(1.5 + dropSec)).toBe(false); // the next peak may still be on its way
    expect(a.checkDrop(1.5 + dropSec + peakLagSec)).toBe(true);
    expect(a.checkDrop(30)).toBe(false); // said once per drop
    expect(a.take(30)).toBeNull(); // the window waits for the next throw
    throws(a, 40, -30);
    keepThrowing(a, 42, 45, -30);
    expect(a.take(40 + windowSec - 0.1)).toBeNull();
    const second = a.take(40 + windowSec);
    // Measured against the targets as they were thrown at (the same pair here), 30 px high.
    expect(second).toEqual({ shift: { dxPx: 0, dyPx: -30 }, from: 4 });
    if (second === null) return;
    const { before, after, run } = a.apply(second);
    expect(before).toHaveLength(after.length);
    expect(run).toHaveLength(4 + after.length);
    expect(after.map((p) => p.result?.dyPx)).toEqual(after.map(() => 0));
    expect(run[0]?.result?.dyPx).toBe(0); // as the first correction left it
    expect(rebuildRun(run, new RoundTimeline()).stats.hits).toBe(run.length);
  });

  it('goes by the apexes when a throw is found around the drop length', () => {
    const corrected = (): AutoCorrector => {
      const a = new AutoCorrector();
      a.arm();
      throws(a, 0);
      const first = a.take(windowSec);
      if (first !== null) a.apply(first);
      return a;
    };
    // Apex just short of a drop, found after the drop length: no drop.
    const short = corrected();
    expect(short.checkDrop(1.5 + dropSec + 0.1)).toBe(false);
    short.add(runPeak(400, 320, 1.5 + dropSec - 0.1));
    expect(short.checkDrop(1.5 + dropSec + 0.2)).toBe(false);
    // Apex a full drop later, found before the clock alone would call it: a drop, said once.
    const long = corrected();
    long.add(runPeak(400, 320, 1.5 + dropSec));
    expect(long.checkDrop(1.5 + dropSec + 0.2)).toBe(true);
    expect(long.checkDrop(1.5 + dropSec + 0.3)).toBe(false);
  });

  it('starts the first window over, silently, after a drop before it was taken', () => {
    const a = new AutoCorrector();
    a.arm();
    throws(a, 0);
    expect(a.checkDrop(1.5 + dropSec + peakLagSec)).toBe(false);
    expect(a.take(20)).toBeNull();
    throws(a, 20);
    keepThrowing(a, 22, 25);
    expect(a.take(25)?.from).toBe(4);
  });

  it('does not count low peaks as throws', () => {
    const a = new AutoCorrector();
    a.arm();
    throws(a, 0);
    a.add(runPeak(400, 900, 3));
    expect(a.checkDrop(1.5 + dropSec + peakLagSec)).toBe(false);
    expect(a.take(20)).toBeNull(); // the drop started the measurement over
  });

  it('does nothing unless armed, and clear forgets the throws', () => {
    const a = new AutoCorrector();
    throws(a, 0);
    expect(a.take(10)).toBeNull();
    a.arm();
    throws(a, 0);
    a.clear();
    expect(a.take(10)).toBeNull();
    expect(a.checkDrop(10)).toBe(false);
    expect(a.active).toBe(true);
    throws(a, 10);
    a.disarm();
    expect(a.checkDrop(30)).toBe(false);
    expect(a.take(30)).toBeNull();
  });
});
