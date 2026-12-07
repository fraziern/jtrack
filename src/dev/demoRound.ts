/**
 * Dev only (`?demodash`): a made-up finished round for looking at the dashboard without juggling
 * one. A cascade throws about 2.4 apexes a second, alternating sides, with a slow drift, noise and
 * one drop. Not shipped: `main.ts` imports it only under `import.meta.env.DEV`.
 */
import type { Side } from '../game/hits';
import type { RoundThrow } from '../game/roundLog';
import { emptyStats, summarize, type StatsSummary } from '../game/stats';
import type { DashboardData } from '../ui/dashboard/dashboardView';

/** A small deterministic generator, so the demo is the same every time. */
function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function demoRound(mirrored: boolean): DashboardData {
  const rand = rng(7);
  const noise = (): number => (rand() + rand() + rand() - 1.5) * 0.8;
  const throws: RoundThrow[] = [];
  const durationSec = 60;
  let side: Side = 'left';
  for (let t = 1; t < durationSec; t += 0.42 + rand() * 0.1) {
    if (t > 31 && t < 36) continue; // a drop
    const up = 0.3 * Math.sin(t / 9) + noise() * 0.7;
    const out = (side === 'left' ? 0.25 : -0.15) + 0.002 * t + noise() * 0.6;
    const dist = Math.hypot(up, out);
    const hit = dist <= 1;
    throws.push({
      tSec: t,
      segment: 0,
      side,
      hit,
      score: hit ? Math.round(100 * (1 - dist)) : 0,
      xPx: 0,
      yPx: 0,
      upRadii: up,
      outRadii: out,
    });
    side = side === 'left' ? 'right' : 'left';
  }
  const base = summarize(emptyStats());
  const hits = throws.filter((t) => t.hit).length;
  const sideSummary = (s: Side): StatsSummary['left'] => {
    const own = throws.filter((t) => t.side === s);
    const h = own.filter((t) => t.hit).length;
    return {
      scored: own.length,
      hits: h,
      score: own.reduce((a, t) => a + t.score, 0),
      accuracy: own.length > 0 ? h / own.length : null,
    };
  };
  let run = 0;
  let best = 0;
  for (const t of throws) {
    run = t.hit ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const summary: StatsSummary = {
    ...base,
    scored: throws.length,
    hits,
    misses: throws.length - hits,
    accuracy: hits / throws.length,
    meanScore: throws.reduce((a, t) => a + t.score, 0) / throws.length,
    totalScore: throws.reduce((a, t) => a + t.score, 0),
    streak: run,
    bestStreak: best,
    left: sideSummary('left'),
    right: sideSummary('right'),
  };
  return {
    throws,
    endSec: durationSec,
    durationSec,
    plannedSec: durationSec,
    history: [],
    summary,
    mode: 'points',
    mirrored,
    targets: {
      left: { xPx: 400, yPx: 200, radiusPx: 60 },
      right: { xPx: 880, yPx: 200, radiusPx: 60 },
    },
    frame: { widthPx: 1280, heightPx: 720 },
    stillUrl: null,
    bpm: null,
  };
}
