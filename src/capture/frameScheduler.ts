export interface FrameEvent {
  /** Callbacks since start(); not the clip's frame number (use mediaTimeSec for time). */
  frameIndex: number;
  /** Presentation timestamp in the media timeline: the time base for all physics. */
  mediaTimeSec: number;
  /** Wall-clock time of the callback (rVFC `now`), ms. For perf stats only, never physics. */
  nowMs: number;
  /** rVFC `presentedFrames`: compositor counter, used to detect missed callbacks. */
  presentedFrames: number;
  widthPx: number;
  heightPx: number;
  /** First frame, or first frame after a seek / backwards jump: don't diff across it. */
  discontinuity: boolean;
}

type FrameListener = (frame: FrameEvent) => void;

/** Emits one FrameEvent per presented video frame using requestVideoFrameCallback. */
export class FrameScheduler {
  private video: HTMLVideoElement | null = null;
  private callbackId: number | null = null;
  private frameIndex = 0;
  private lastMediaTimeSec = Number.NEGATIVE_INFINITY;
  private pendingDiscontinuity = true;
  private readonly listeners: FrameListener[] = [];

  onFrame(listener: FrameListener): void {
    this.listeners.push(listener);
  }

  start(video: HTMLVideoElement): void {
    this.stop();
    this.video = video;
    this.frameIndex = 0;
    this.lastMediaTimeSec = Number.NEGATIVE_INFINITY;
    this.pendingDiscontinuity = true;
    video.addEventListener('seeking', this.onSeeking);
    this.request();
  }

  stop(): void {
    if (this.video !== null) {
      if (this.callbackId !== null) this.video.cancelVideoFrameCallback(this.callbackId);
      this.video.removeEventListener('seeking', this.onSeeking);
    }
    this.callbackId = null;
    this.video = null;
  }

  private readonly onSeeking = (): void => {
    this.pendingDiscontinuity = true;
  };

  private request(): void {
    const video = this.video;
    if (video === null) return;
    this.callbackId = video.requestVideoFrameCallback((nowMs, metadata) => {
      const discontinuity = this.pendingDiscontinuity || metadata.mediaTime < this.lastMediaTimeSec;
      this.pendingDiscontinuity = false;
      this.lastMediaTimeSec = metadata.mediaTime;
      const frame: FrameEvent = {
        frameIndex: this.frameIndex++,
        mediaTimeSec: metadata.mediaTime,
        nowMs,
        presentedFrames: metadata.presentedFrames,
        widthPx: metadata.width,
        heightPx: metadata.height,
        discontinuity,
      };
      // Re-arm first so a throwing listener can't stop the loop.
      this.request();
      for (const listener of this.listeners) listener(frame);
    });
  }
}
