/**
 * Metronome rounds (SPEC 6.12): the beat grid and the judging of a hit against it. Pure: no DOM,
 * no audio, no clock. Times here are seconds on one shared wall clock (`performance.now()` / 1000)
 * at the moment the beat is heard or the apex happens for the player; `ui/metronome.ts` makes the
 * grid and `main.ts` maps a peak's media time onto that clock.
 */
import { minMarksForSuggestion } from './practice';

/** Tempo range in beats per minute: a 3-ball cascade runs about 3-5 throws per second. */
export const minBpm = 40;
export const maxBpm = 300;
export const defaultBpm = 120;

/** A hit within this long of a beat (either side) is on the beat. */
export const onBeatWindowSec = 0.06;
/** Beyond the on-beat window and up to this far before or after a beat is early or late. */
export const nearBeatWindowSec = 0.15;
/** Extra points for an on-beat hit (Points mode): a hit scores 0 to 100, so one on the beat can reach 150. */
export const onBeatBonus = 50;

export type BeatTiming = 'onBeat' | 'early' | 'late';

/** When the beats are heard: beat k is at `originSec + k * periodSec`. */
export interface BeatGrid {
  originSec: number;
  periodSec: number;
}

export function clampBpm(bpm: unknown, fallback = defaultBpm): number {
  return typeof bpm === 'number' && Number.isFinite(bpm)
    ? Math.min(maxBpm, Math.max(minBpm, Math.round(bpm)))
    : fallback;
}

export const periodSecOf = (bpm: number): number => 60 / clampBpm(bpm);

/** The signed time to the nearest beat: negative when `tSec` is before it, positive after. */
export function beatOffsetSec(grid: BeatGrid, tSec: number): number {
  const k = Math.round((tSec - grid.originSec) / grid.periodSec);
  return tSec - (grid.originSec + k * grid.periodSec);
}

/**
 * When an apex happened on the wall clock: the frame's own time, minus how long before the frame the
 * apex was (media seconds, divided by the playback rate to get real seconds). A rate of 0 or less
 * counts as 1. `frameWallSec` is when the frame physically happened (camera) or is shown (clip).
 */
export function apexWallSec(
  frameWallSec: number,
  frameMediaSec: number,
  apexMediaSec: number,
  playbackRate: number,
): number {
  const rate = playbackRate > 0 ? playbackRate : 1;
  return frameWallSec - (frameMediaSec - apexMediaSec) / rate;
}

/** On the beat, early (just before it), late (just after it), or null when it is nowhere near one. */
export function classifyTiming(offsetSec: number): BeatTiming | null {
  const a = Math.abs(offsetSec);
  if (!(a <= nearBeatWindowSec)) return null;
  if (a <= onBeatWindowSec) return 'onBeat';
  return offsetSec < 0 ? 'early' : 'late';
}

/** How long a beat's pulse lasts. */
export const beatPulseSec = 0.18;

/** 1 right at the beat, easing out to 0 at `beatPulseSec` after it; 0 before the first beat. */
export function beatPulse(grid: BeatGrid | null, nowSec: number): number {
  if (grid === null) return 0;
  const since = (nowSec - grid.originSec) % grid.periodSec;
  const s = nowSec < grid.originSec ? Number.NaN : since;
  if (!(s >= 0) || s >= beatPulseSec) return 0;
  return (1 - s / beatPulseSec) ** 2;
}

/**
 * The tempo that matches a set of throws: the median time between consecutive apexes (one beat per
 * throw), doubled in rate while it would be over the maximum. Null with too few apexes.
 */
export function bpmFromApexes(apexTimesSec: readonly number[]): number | null {
  if (apexTimesSec.length < minMarksForSuggestion) return null;
  const sorted = [...apexTimesSec].sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const gap = (sorted[i] ?? 0) - (sorted[i - 1] ?? 0);
    if (gap > 0) gaps.push(gap);
  }
  if (gaps.length === 0) return null;
  gaps.sort((a, b) => a - b);
  const mid = gaps.length >> 1;
  const median =
    gaps.length % 2 === 1 ? (gaps[mid] ?? 0) : ((gaps[mid - 1] ?? 0) + (gaps[mid] ?? 0)) / 2;
  let bpm = 60 / median;
  while (bpm > maxBpm) bpm /= 2;
  return clampBpm(bpm);
}
