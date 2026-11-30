/**
 * Draws a <video> onto a canvas at the video's native resolution; CSS scales it to fit.
 * Redraws on every presented frame (requestVideoFrameCallback) and after seeks while paused.
 */
export class VideoCanvas {
  private readonly ctx: CanvasRenderingContext2D;
  private video: HTMLVideoElement | null = null;
  private frameCallbackId: number | null = null;
  private readonly onFrameListeners: ((mediaTimeSec: number) => void)[] = [];

  constructor(readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (ctx === null) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
  }

  /** Called after each drawn frame with the frame's presentation time. */
  onFrame(listener: (mediaTimeSec: number) => void): void {
    this.onFrameListeners.push(listener);
  }

  attach(video: HTMLVideoElement): void {
    this.detach();
    this.video = video;
    this.canvas.width = video.videoWidth;
    this.canvas.height = video.videoHeight;
    video.addEventListener('seeked', this.onSeeked);
    this.draw(video.currentTime);
    this.requestFrame();
  }

  detach(): void {
    if (this.video !== null) {
      if (this.frameCallbackId !== null) this.video.cancelVideoFrameCallback(this.frameCallbackId);
      this.video.removeEventListener('seeked', this.onSeeked);
    }
    this.frameCallbackId = null;
    this.video = null;
  }

  private requestFrame(): void {
    if (this.video === null) return;
    this.frameCallbackId = this.video.requestVideoFrameCallback((_now, metadata) => {
      this.draw(metadata.mediaTime);
      this.requestFrame();
    });
  }

  private readonly onSeeked = (): void => {
    if (this.video !== null) this.draw(this.video.currentTime);
  };

  private draw(mediaTimeSec: number): void {
    if (this.video === null) return;
    this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
    for (const listener of this.onFrameListeners) listener(mediaTimeSec);
  }
}
