export interface VideoInfo {
  name: string;
  widthPx: number;
  heightPx: number;
  durationSec: number;
}

/**
 * Plays a local video file (or, in dev, a same-origin URL) in a hidden <video> element.
 * Frames are drawn elsewhere; this class only owns loading and the element's lifecycle.
 */
export class VideoFileSource {
  readonly video: HTMLVideoElement;
  private objectUrl: string | null = null;

  constructor() {
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.preload = 'auto';
  }

  loadFile(file: File): Promise<VideoInfo> {
    this.revokeObjectUrl();
    this.objectUrl = URL.createObjectURL(file);
    return this.load(this.objectUrl, file.name);
  }

  loadUrl(url: string): Promise<VideoInfo> {
    this.revokeObjectUrl();
    return this.load(url, url.split('/').pop() ?? url);
  }

  dispose(): void {
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
    this.revokeObjectUrl();
  }

  private load(src: string, name: string): Promise<VideoInfo> {
    const video = this.video;
    return new Promise<VideoInfo>((resolve, reject) => {
      const cleanup = (): void => {
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onError);
      };
      const onLoaded = (): void => {
        cleanup();
        resolve({
          name,
          widthPx: video.videoWidth,
          heightPx: video.videoHeight,
          durationSec: video.duration,
        });
      };
      const onError = (): void => {
        cleanup();
        const code = video.error?.code;
        const hint =
          code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
            ? ' The format or codec is not supported by this browser (e.g. HEVC/H.265 .mov); try H.264 .mp4 or .webm.'
            : '';
        reject(new Error(`Could not load "${name}".${hint}`));
      };
      video.addEventListener('loadeddata', onLoaded);
      video.addEventListener('error', onError);
      video.src = src;
      video.load();
    });
  }

  private revokeObjectUrl(): void {
    if (this.objectUrl !== null) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}
