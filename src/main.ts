import { FrameScheduler } from './capture/frameScheduler';
import { FrameStats } from './capture/frameStats';
import { LoadSupersededError, VideoFileSource, type VideoInfo } from './capture/videoFileSource';
import { Hud } from './ui/hud';
import { Ema } from './util/ema';
import { PlaybackControls } from './ui/playbackControls';
import { VideoCanvas } from './ui/videoCanvas';

function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof type)) throw new Error(`Missing #${id}`);
  return el;
}

const stage = byId('stage', HTMLElement);
const stageMessage = byId('stage-message', HTMLParagraphElement);
const canvas = byId('video-canvas', HTMLCanvasElement);
const fileInput = byId('file-input', HTMLInputElement);

const source = new VideoFileSource();
const videoCanvas = new VideoCanvas(canvas);
const controls = new PlaybackControls({
  playButton: byId('play-button', HTMLButtonElement),
  seekSlider: byId('seek-slider', HTMLInputElement),
  timeLabel: byId('time-label', HTMLSpanElement),
  rateSelect: byId('rate-select', HTMLSelectElement),
});
const scheduler = new FrameScheduler();
const frameStats = new FrameStats();
const hud = new Hud(byId('hud', HTMLPreElement));

// Main-thread (JS) time spent per frame, incl. HUD writes. GPU work from drawImage is
// asynchronous and not included. Wall clock: perf HUD only, never physics.
const frameCpuMs = new Ema(0.1);

scheduler.onFrame((frame) => {
  const startMs = performance.now();
  videoCanvas.draw();
  controls.updateTime(frame.mediaTimeSec);
  frameStats.add(frame);
  updateHud(frame.mediaTimeSec, frame.frameIndex);
  frameCpuMs.add(performance.now() - startMs); // shown on the next HUD update
});

function updateHud(mediaTimeSec: number, frameIndex: number): void {
  const stats = frameStats.snapshot();
  const video = source.video;
  hud.set('capture', video.paused ? 'paused' : `${stats.captureFps.toFixed(1)} fps`);
  hud.set('clip', stats.clipFps > 0 ? `${stats.clipFps.toFixed(2)} fps` : '–');
  hud.set('missed', `${String(stats.missedFrames)} frames`);
  hud.set('decoder drops', String(video.getVideoPlaybackQuality().droppedVideoFrames));
  hud.set('seeks/jumps', String(scheduler.discontinuityCount));
  hud.set('frame cpu', Number.isNaN(frameCpuMs.value) ? '–' : `${frameCpuMs.value.toFixed(2)} ms`);
  hud.set('t', `${mediaTimeSec.toFixed(3)} s`);
  hud.set('frame', `#${String(frameIndex)}`);
}
source.video.addEventListener('pause', () => {
  hud.set('capture', 'paused');
});
source.video.addEventListener('play', () => {
  frameStats.restartCaptureWindow();
});
// The time label must follow seeks while paused, even if no frame callback fires.
// No frame callback fires if a paused seek lands on the frame already shown, so refresh here.
source.video.addEventListener('seeked', () => {
  controls.updateTime(source.video.currentTime);
  hud.set('seeks/jumps', String(scheduler.discontinuityCount));
});

function showMessage(text: string, isError: boolean): void {
  stageMessage.textContent = text;
  stageMessage.classList.toggle('error', isError);
  stageMessage.hidden = false;
  canvas.hidden = true;
}

async function openClip(load: () => Promise<VideoInfo>): Promise<void> {
  scheduler.stop();
  videoCanvas.detach();
  controls.detach();
  frameStats.reset();
  frameCpuMs.reset();
  hud.clear();
  showMessage('Loading…', false);
  try {
    const info = await load();
    videoCanvas.attach(source.video);
    controls.attach(source.video);
    scheduler.start(source.video);
    stageMessage.hidden = true;
    canvas.hidden = false;
    canvas.title = `${info.name} — ${String(info.widthPx)}×${String(info.heightPx)}`;
  } catch (err) {
    if (err instanceof LoadSupersededError) return; // a newer clip is loading; it owns the UI now
    showMessage(err instanceof Error ? err.message : String(err), true);
  }
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file !== undefined) void openClip(() => source.loadFile(file));
  fileInput.value = '';
});

// Stop a file dropped anywhere else (e.g. the toolbar) from navigating the tab to it.
for (const type of ['dragover', 'drop'] as const) {
  document.addEventListener(type, (e) => {
    e.preventDefault();
  });
}
stage.addEventListener('dragover', () => {
  stage.classList.add('drag-over');
});
stage.addEventListener('dragleave', (e) => {
  // dragleave also fires when moving onto a child element; only clear when leaving the stage.
  if (!(e.relatedTarget instanceof Node && stage.contains(e.relatedTarget))) {
    stage.classList.remove('drag-over');
  }
});
stage.addEventListener('drop', (e) => {
  stage.classList.remove('drag-over');
  const file = e.dataTransfer?.files[0];
  if (file !== undefined) void openClip(() => source.loadFile(file));
});

// Dev only: ?clip=/fixtures-private/name.mp4 loads a clip served by the Vite dev server (same origin).
if (import.meta.env.DEV) {
  const clipUrl = new URLSearchParams(location.search).get('clip');
  if (clipUrl !== null) {
    const url = new URL(clipUrl, location.origin);
    if (url.origin === location.origin) void openClip(() => source.loadUrl(url.href));
    else showMessage('?clip= must be a same-origin path (no external URLs).', true);
  }
}
