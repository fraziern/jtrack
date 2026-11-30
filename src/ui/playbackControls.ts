import { formatTimeSec } from './format';

export const playbackRates = [0.1, 0.25, 0.5, 1, 1.5, 2] as const;

interface PlaybackControlsElements {
  playButton: HTMLButtonElement;
  seekSlider: HTMLInputElement;
  timeLabel: HTMLElement;
  rateSelect: HTMLSelectElement;
}

/** Play/pause, seek and playback-rate controls bound to one <video> at a time. */
export class PlaybackControls {
  private video: HTMLVideoElement | null = null;
  private isScrubbing = false;

  constructor(private readonly el: PlaybackControlsElements) {
    for (const rate of playbackRates) {
      const option = document.createElement('option');
      option.value = String(rate);
      option.textContent = `${String(rate)}×`;
      option.selected = rate === 1;
      el.rateSelect.append(option);
    }

    el.playButton.addEventListener('click', () => {
      this.togglePlay();
    });
    el.seekSlider.addEventListener('pointerdown', () => {
      this.isScrubbing = true;
    });
    el.seekSlider.addEventListener('input', () => {
      if (this.video !== null) this.video.currentTime = Number(el.seekSlider.value);
    });
    el.seekSlider.addEventListener('change', () => {
      this.isScrubbing = false;
    });
    el.rateSelect.addEventListener('change', () => {
      if (this.video !== null) this.video.playbackRate = Number(el.rateSelect.value);
    });
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        this.togglePlay();
      }
    });
    this.setEnabled(false);
  }

  attach(video: HTMLVideoElement): void {
    this.video = video;
    video.playbackRate = Number(this.el.rateSelect.value);
    video.addEventListener('play', this.updatePlayButton);
    video.addEventListener('pause', this.updatePlayButton);
    video.addEventListener('ended', this.updatePlayButton);
    this.el.seekSlider.max = String(video.duration);
    this.setEnabled(true);
    this.updatePlayButton();
    this.updateTime(video.currentTime);
  }

  /** Call on every drawn frame so the slider and time label track the presented frame. */
  updateTime(mediaTimeSec: number): void {
    if (this.video === null) return;
    if (!this.isScrubbing) this.el.seekSlider.value = String(mediaTimeSec);
    this.el.timeLabel.textContent = `${formatTimeSec(mediaTimeSec)} / ${formatTimeSec(this.video.duration)}`;
  }

  private togglePlay(): void {
    const video = this.video;
    if (video === null) return;
    if (video.paused || video.ended) {
      video.play().catch((err: unknown) => {
        console.error('Playback failed', err);
      });
    } else {
      video.pause();
    }
  }

  private readonly updatePlayButton = (): void => {
    const playing = this.video !== null && !this.video.paused && !this.video.ended;
    this.el.playButton.textContent = playing ? 'Pause' : 'Play';
  };

  private setEnabled(enabled: boolean): void {
    this.el.playButton.disabled = !enabled;
    this.el.seekSlider.disabled = !enabled;
    this.el.rateSelect.disabled = !enabled;
  }
}
