/**
 * Music: the CD's intro song on the title and menus, and the three race tracks taking turns.
 * Tracks stream from <audio> elements routed through Web Audio, because iPhone Safari ignores
 * an audio element's own volume: fades and ducking go through a gain node instead.
 */

type Track = 'intro' | 'race';

const FILES = {
  intro: ['music/intro.mp3'],
  race: ['music/race-1.mp3', 'music/race-2.mp3', 'music/race-3.mp3'],
};

const VOLUME = 0.5;

interface Voice {
  el: HTMLAudioElement;
  gain: GainNode | null;
}

export class Music {
  private ctx: AudioContext | null = null;
  private voices = new Map<string, Voice>();
  private current: string | null = null;
  private want: Track | null = null;
  private raceIndex = Math.floor(Math.random() * FILES.race.length);
  private duckLevel = 1;
  enabled = true;

  private voice(src: string): Voice {
    let v = this.voices.get(src);
    if (!v) {
      const el = new Audio(src);
      el.loop = true;
      el.preload = src === FILES.intro[0] ? 'auto' : 'none';
      el.crossOrigin = 'anonymous';
      v = { el, gain: null };
      this.voices.set(src, v);
      if (this.ctx) this.route(v);
    }
    return v;
  }

  private route(v: Voice): void {
    if (!this.ctx || v.gain) return;
    try {
      const src = this.ctx.createMediaElementSource(v.el);
      v.gain = this.ctx.createGain();
      v.gain.gain.value = 0;
      src.connect(v.gain).connect(this.ctx.destination);
    } catch {
      v.gain = null;
    }
  }

  /**
   * Call from a tap (browsers only start audio after one). Routes every track through the
   * audio context and briefly starts each one so later starts work without a tap (iOS).
   */
  unlock(ctx: AudioContext | null): void {
    if (!ctx || this.ctx) return;
    this.ctx = ctx;
    for (const src of [...FILES.intro, ...FILES.race]) {
      const v = this.voice(src);
      this.route(v);
      if (src !== this.current) {
        v.el.play().then(() => {
          if (src !== this.current) v.el.pause();
        }).catch(() => undefined);
      }
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.stopAll();
    else if (this.want) {
      const w = this.want;
      this.want = null;
      this.play(w);
    }
  }

  /** Lower the music (pause menu, Chill Mode); 1 = normal. */
  duck(level: number): void {
    if (Math.abs(level - this.duckLevel) < 0.01) return;
    this.duckLevel = level;
    const v = this.current ? this.voices.get(this.current) : null;
    if (v) this.fadeTo(v, VOLUME * level, 0.4);
  }

  play(track: Track): void {
    if (this.want === track && this.current) return;
    this.want = track;
    if (!this.enabled) return;
    const src = track === 'intro' ? FILES.intro[0] : FILES.race[(this.raceIndex = (this.raceIndex + 1) % FILES.race.length)];
    const prev = this.current ? this.voices.get(this.current) : null;
    const next = this.voice(src);
    this.current = src;
    this.duckLevel = 1;
    if (prev && prev !== next) this.fadeOut(prev);
    next.el.currentTime = track === 'race' ? 0 : next.el.currentTime;
    void next.el.play().catch(() => undefined);
    this.fadeTo(next, VOLUME, 1.2);
  }

  /** The tab went to the background: pause, and pick up again when it comes back. */
  suspend(hidden: boolean): void {
    const v = this.current ? this.voices.get(this.current) : null;
    if (!v) return;
    if (hidden) v.el.pause();
    else if (this.enabled) void v.el.play().catch(() => undefined);
  }

  stop(): void {
    this.want = null;
    this.stopAll();
  }

  private stopAll(): void {
    for (const v of this.voices.values()) this.fadeOut(v);
    this.current = null;
  }

  private fadeOut(v: Voice): void {
    this.fadeTo(v, 0, 0.8);
    setTimeout(() => {
      if (this.voices.get(this.current ?? '') !== v) v.el.pause();
    }, 900);
  }

  private fadeTo(v: Voice, vol: number, secs: number): void {
    if (v.gain && this.ctx) {
      const t = this.ctx.currentTime;
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setValueAtTime(v.gain.gain.value, t);
      v.gain.gain.linearRampToValueAtTime(vol, t + secs);
    } else {
      // Not routed yet (no tap so far): element volume works on desktop browsers.
      v.el.volume = Math.max(0, Math.min(1, vol));
    }
  }
}
