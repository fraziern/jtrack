import { describe, expect, it } from 'vitest';
import { generatePattern, observe, type PatternKind } from '../../test/synth/cascade';
import { PeakDetector, peakOptionsForFrame, type Peak } from './peakDetector';
import { TrackManager, trackerOptionsForFrame } from './trackManager';

/**
 * The tracker and peak detector on 4- and 5-ball patterns (SPEC 7.2), with the app's options on a
 * 720 px high frame. `plain` balls come with no color (every box class `unknown`): identity from
 * motion alone, as for the unlit plain balls.
 */
interface Case {
  name: string;
  balls: number;
  pattern: PatternKind;
}
const cases: Case[] = [
  { name: '4-ball fountain', balls: 4, pattern: 'fountain' },
  { name: '4-ball sync', balls: 4, pattern: 'sync' },
  { name: '5-ball cascade', balls: 5, pattern: 'cascade' },
];

interface RunResult {
  /** Share of frames (after warm-up) with exactly `balls` confirmed tracks. */
  fullShare: number;
  /** IDs given out in the run. */
  issued: number;
  exactPeaks: number;
  missed: number;
  /** Peaks reported that no throw explains. */
  stray: number;
  maxErrPx: number;
  /** Mean ms per frame of tracking plus peak detection. */
  msPerFrame: number;
}

function run(
  c: Case,
  opts: { plain: boolean; dropProb: number; seed: number; durationSec?: number },
): RunResult {
  const durationSec = opts.durationSec ?? 30;
  const pat = generatePattern({ balls: c.balls, pattern: c.pattern, durationSec, fps: 60 });
  const dets = observe(pat.frames, {
    noiseSigmaPx: 2,
    dropProb: opts.dropProb,
    seed: opts.seed,
    plainBalls: opts.plain,
  });
  const mgr = new TrackManager(trackerOptionsForFrame(720));
  const detector = new PeakDetector(peakOptionsForFrame(720));
  const found: Peak[] = [];
  let full = 0;
  let counted = 0;
  let issued = 0;
  let ms = 0;
  const warmupFrames = 180; // 3 s: births, the first catches and gravity settle here
  pat.frames.forEach((frame, i) => {
    const t0 = performance.now();
    mgr.advance(frame.tSec);
    mgr.ingest(frame.tSec, dets[i] ?? []);
    found.push(...detector.update(frame.tSec, mgr.tracks, mgr.gravityPxPerS2));
    ms += performance.now() - t0;
    issued = Math.max(issued, ...mgr.tracks.map((t) => t.id));
    if (i < warmupFrames) return;
    counted++;
    if (mgr.tracks.filter((t) => t.status !== 'tentative').length === c.balls) full++;
  });
  // A throw's peak is the reported one within 0.15 s and 100 px: with two hands throwing at once
  // (sync), time alone would pair the wrong two.
  const exact = pat.peaks.filter((p) => p.tSec > 3 && p.tSec < durationSec - 1);
  const explains = (f: Peak, e: { tSec: number; xPx: number }): boolean =>
    Math.abs(f.tSec - e.tSec) <= 0.15 && Math.abs(f.xPx - e.xPx) < 100;
  let missed = 0;
  let maxErrPx = 0;
  for (const e of exact) {
    const near = found.filter((f) => explains(f, e));
    const best = near.sort((a, b) => Math.abs(a.tSec - e.tSec) - Math.abs(b.tSec - e.tSec))[0];
    if (best === undefined) missed++;
    else maxErrPx = Math.max(maxErrPx, Math.hypot(best.xPx - e.xPx, best.yPx - e.yPx));
  }
  const stray = found.filter(
    (f) => f.tSec > 3 && f.tSec < durationSec - 1 && !exact.some((e) => explains(f, e)),
  ).length;
  return {
    fullShare: full / counted,
    issued,
    exactPeaks: exact.length,
    missed,
    stray,
    maxErrPx,
    msPerFrame: ms / pat.frames.length,
  };
}

describe.each(cases)('$name', (c) => {
  for (const plain of [false, true]) {
    const kind = plain ? 'plain balls (no color)' : 'colored balls';

    it(`${kind}: keeps every ball tracked, with 30% dropped detections`, () => {
      for (const seed of [1, 2, 3]) {
        const r = run(c, { plain, dropProb: 0.3, seed });
        expect(r.fullShare).toBeGreaterThan(0.99);
        // At most one ball is re-born under a new ID in 30 s.
        expect(r.issued).toBeLessThanOrEqual(c.balls + 1);
      }
    });

    it(`${kind}: every apex is reported within 6 px, with no stray peaks (no drops)`, () => {
      for (const seed of [1, 2]) {
        const r = run(c, { plain, dropProb: 0, seed, durationSec: 20 });
        expect(r.exactPeaks).toBeGreaterThan(50);
        expect(r.missed / r.exactPeaks).toBeLessThan(0.02);
        expect(r.stray).toBe(0);
        expect(r.maxErrPx).toBeLessThan(6);
      }
    });
  }
});

describe('5-ball cascade peaks with dropped detections', () => {
  it('finds every apex with 30% dropped detections, as the 3-ball cascade does', () => {
    for (const seed of [1, 2, 3]) {
      const r = run(cases[2] as Case, { plain: false, dropProb: 0.3, seed });
      expect(r.missed / r.exactPeaks).toBeLessThan(0.05);
      expect(r.stray).toBeLessThanOrEqual(2);
      expect(r.maxErrPx).toBeLessThan(10);
    }
  });
});

describe('straight-up throws (fountain, sync): apexes lost with dropped detections', () => {
  // KNOWN LIMITATION (SPEC 7.3). A ball thrown straight up is slow for a stretch around its apex
  // (under heldSpeedPxPerS for about 0.12 s at this gravity), and two missed detections there send
  // the track dormant as if held, so the apex is never reported. Without drops every apex is found;
  // with 10% drops about a quarter are lost (13% at 5%, 60% at 30%). A cascade does not suffer: its
  // throws also move sideways. `it.fails` turns this into a failure when the tracker is fixed, so
  // the test is then changed to a plain `it`.
  it.fails.each([cases[0] as Case, cases[1] as Case])(
    '$name: at least 95% of the apexes are found with 10% dropped detections',
    (c) => {
      const r = run(c, { plain: false, dropProb: 0.1, seed: 1 });
      expect(r.missed / r.exactPeaks).toBeLessThan(0.05);
    },
  );
});

describe('tracker cost', () => {
  it('tracking and peak detection take well under 3 ms a frame for 5 balls (SPEC 2.5)', () => {
    const r = run(cases[2] as Case, { plain: false, dropProb: 0.3, seed: 1 });
    expect(r.msPerFrame).toBeLessThan(3);
  });
});
