import { describe, expect, it } from 'vitest';
import {
  beatOffsetSec,
  beatPulse,
  bpmFromApexes,
  classifyTiming,
  clampBpm,
  defaultBpm,
  maxBpm,
  minBpm,
  periodSecOf,
  beatPulseSec,
  apexWallSec,
} from './metronome';

const grid = { originSec: 10, periodSec: 0.5 };

describe('bpm', () => {
  it('clamps, rounds, and falls back for non-numbers', () => {
    expect(clampBpm(5)).toBe(minBpm);
    expect(clampBpm(999)).toBe(maxBpm);
    expect(clampBpm(120.4)).toBe(120);
    expect(clampBpm('x')).toBe(defaultBpm);
    expect(clampBpm(Number.NaN, 90)).toBe(90);
    expect(periodSecOf(120)).toBe(0.5);
  });
});

describe('beatOffsetSec', () => {
  it('is the signed distance to the nearest beat', () => {
    expect(beatOffsetSec(grid, 10)).toBeCloseTo(0);
    expect(beatOffsetSec(grid, 10.03)).toBeCloseTo(0.03);
    expect(beatOffsetSec(grid, 10.47)).toBeCloseTo(-0.03);
    expect(beatOffsetSec(grid, 12.51)).toBeCloseTo(0.01);
    expect(beatOffsetSec(grid, 9.9)).toBeCloseTo(-0.1);
  });
});

describe('classifyTiming', () => {
  it('has on-beat, early and late windows with null beyond', () => {
    expect(classifyTiming(0)).toBe('onBeat');
    expect(classifyTiming(0.06)).toBe('onBeat');
    expect(classifyTiming(-0.06)).toBe('onBeat');
    expect(classifyTiming(-0.1)).toBe('early');
    expect(classifyTiming(0.1)).toBe('late');
    expect(classifyTiming(0.15)).toBe('late');
    expect(classifyTiming(-0.16)).toBeNull();
    expect(classifyTiming(0.2)).toBeNull();
    expect(classifyTiming(Number.NaN)).toBeNull();
  });
});

describe('beatPulse', () => {
  it('peaks at a beat and eases out to zero', () => {
    expect(beatPulse(grid, 10)).toBe(1);
    expect(beatPulse(grid, 10.5)).toBeCloseTo(1);
    const mid = beatPulse(grid, 10 + beatPulseSec / 2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(beatPulse(grid, 10 + beatPulseSec)).toBeCloseTo(0);
    expect(beatPulse(grid, 10 + beatPulseSec + 0.01)).toBe(0);
    expect(beatPulse(grid, 10.4)).toBe(0);
  });

  it('is 0 without a grid and before the first beat', () => {
    expect(beatPulse(null, 10)).toBe(0);
    expect(beatPulse(grid, 9.9)).toBe(0);
  });
});

describe('apexWallSec', () => {
  it('puts an apex before its frame by the media time between them', () => {
    expect(apexWallSec(100, 5.2, 5.0, 1)).toBeCloseTo(99.8);
    expect(apexWallSec(100, 5.2, 5.0, 0.5)).toBeCloseTo(99.6); // slow motion: real time is longer
    expect(apexWallSec(100, 5.2, 5.0, 2)).toBeCloseTo(99.9);
    expect(apexWallSec(100, 5.2, 5.0, 0)).toBeCloseTo(99.8); // a stopped clip: as at normal speed
  });
});

describe('bpmFromApexes', () => {
  it('is the median interval as a tempo, ignoring jitter and one outlier', () => {
    const t = [0, 0.5, 1.0, 1.51, 2.0, 2.5, 4.5, 5.0];
    expect(bpmFromApexes(t)).toBe(120);
  });

  it('halves a tempo that is over the maximum, and needs enough apexes', () => {
    expect(bpmFromApexes([0, 0.1, 0.2, 0.3, 0.4])).toBe(300); // 600 -> 300
    expect(bpmFromApexes([0, 0.5, 1])).toBeNull();
    expect(bpmFromApexes([])).toBeNull();
  });

  it('does not depend on the order given', () => {
    expect(bpmFromApexes([1.5, 0, 1, 0.5, 2])).toBe(120);
  });
});
