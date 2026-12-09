import type { Arc, Hand } from '../game/persistentArcs';
import { smoothPath } from '../game/trailShape';
import type { OverlayView } from './videoCanvas';

/** One color for each of the juggler's hands, chosen to stay clear of the ball and result colors. */
export const handColors: Record<Hand, string> = {
  left: '#22d3ee', // cyan
  right: '#fb923c', // orange
};

/**
 * Draws the persistent trails (SPEC 8.1): each kept arc as one smooth curve in its hand's color,
 * over a darker line so it reads on any background. A VideoCanvas overlay in unmirrored video
 * pixels; the canvas clips whatever lies above the frame.
 */
export function drawPersistentArcs(
  ctx: CanvasRenderingContext2D,
  view: OverlayView,
  arcs: readonly Arc[],
): void {
  if (arcs.length === 0) return;
  const widthPx = Math.max(3, view.heightPx / 300);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const arc of arcs) {
    const path = smoothPath(arc.points, 3);
    const first = path[0];
    if (first === undefined) continue;
    ctx.beginPath();
    ctx.moveTo(first.xPx, first.yPx);
    for (const p of path) ctx.lineTo(p.xPx, p.yPx);
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = widthPx + 2;
    ctx.stroke();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = handColors[arc.hand];
    ctx.lineWidth = widthPx;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
