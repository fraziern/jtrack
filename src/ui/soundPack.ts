import type { ArcadeKind } from '../game/arcade';
import type { AudioFeedback } from './audioFeedback';

/** The sound effects, one per popup kind: `tosses.mp3`, `streak.mp3`, `groove.mp3` (.ogg and .wav work too). */
const extensions = ['mp3', 'ogg', 'wav'];

/** `public/sounds/<kind>.<ext>`, tried in order; a missing file means that popup is silent. */
function candidates(kind: ArcadeKind): string[] {
  return extensions.map((ext) => `${import.meta.env.BASE_URL}sounds/${kind}.${ext}`);
}

/** Decoded effects, loaded the first time one is wanted (after the audio unlock). */
export class SoundPack {
  private buffers = new Map<ArcadeKind, AudioBuffer | null>();
  private loading = new Set<ArcadeKind>();

  constructor(private readonly audio: AudioFeedback) {}

  /** Starts fetching every effect; safe to call again. */
  preload(): void {
    for (const kind of ['tosses', 'streak', 'groove'] as const) void this.load(kind);
  }

  play(kind: ArcadeKind): void {
    const ctx = this.audio.context;
    if (!this.audio.enabled || ctx === null) return;
    const buffer = this.buffers.get(kind);
    if (buffer === undefined) {
      void this.load(kind);
      return;
    }
    if (buffer === null) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start();
  }

  private async load(kind: ArcadeKind): Promise<void> {
    const ctx = this.audio.context;
    if (ctx === null || this.loading.has(kind) || this.buffers.has(kind)) return;
    this.loading.add(kind);
    try {
      for (const url of candidates(kind)) {
        try {
          const response = await fetch(url);
          const type = response.headers.get('content-type') ?? '';
          if (!response.ok || type.includes('text/html')) continue; // a dev server answers a miss with the page
          this.buffers.set(kind, await ctx.decodeAudioData(await response.arrayBuffer()));
          return;
        } catch {
          // Not this one: try the next.
        }
      }
      this.buffers.set(kind, null);
    } finally {
      this.loading.delete(kind);
    }
  }
}
