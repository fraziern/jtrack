/**
 * Draws a <video> onto a canvas at the video's native resolution; CSS scales it to fit.
 * The frame scheduler calls draw() per presented frame; seeks while paused also redraw here
 * so scrubbing always shows the current frame.
 */
export class VideoCanvas {
  private readonly ctx: CanvasRenderingContext2D;
  private video: HTMLVideoElement | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (ctx === null) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
  }

  attach(video: HTMLVideoElement): void {
    this.detach();
    this.video = video;
    this.canvas.width = video.videoWidth;
    this.canvas.height = video.videoHeight;
    video.addEventListener('seeked', this.draw);
    this.draw();
  }

  detach(): void {
    this.video?.removeEventListener('seeked', this.draw);
    this.video = null;
  }

  readonly draw = (): void => {
    if (this.video === null) return;
    this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
  };
}
