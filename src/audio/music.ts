/**
 * Music: the CD's intro song on the title and menus; a theme per cup for Grand Prix, Time Trials
 * and Battle; the three original race tracks taking turns in Quick Race and online; one-shot
 * jingles for the results screen and the trophy ceremony.
 *
 * Two <audio> "decks" take turns so one track can fade into the next. They're routed through
 * Web Audio because iPhone Safari ignores an audio element's own volume, and they're reused
 * (only the file changes) because iOS only lets an element play after a tap has started it once.
 */

type Track = 'intro' | 'race' | 'trophy' | 'results';
/** A race theme: a cup's name, 'battle' or 'timetrial'. Anything else uses the original three. */
export type Theme = string | undefined;

const FILES = {
  intro: ['music/intro.mp3'],
  race: ['music/race-1.mp3', 'music/race-2.mp3', 'music/race-3.mp3'],
  trophy: ['music/trophy.mp3'],
  results: ['music/results.mp3'],
};
const THEMES: Record<string, string[]> = {
  'Tropical Cup': ['music/tropical.mp3'],
  'Chill Cup': ['music/chill.mp3'],
  'Neon Cup': ['music/neon.mp3'],
  'Chaos Cup': ['music/chaos.mp3'],
  'Mana Cup': ['music/mana.mp3'],
  battle: ['music/battle-1.mp3', 'music/battle-2.mp3'],
  timetrial: ['music/timetrial.mp3'],
};
const ONE_SHOT = new Set([...FILES.trophy, ...FILES.results]);

/** Every music file (for tests and the asset list). */
export const MUSIC_FILES = [...FILES.intro, ...FILES.race, ...FILES.trophy, ...FILES.results, ...Object.values(THEMES).flat()];

/** Which files a track can play (a random one is picked; the original race tracks rotate). */
export function musicPool(track: Track, theme?: Theme): string[] {
  return track === 'race' ? (theme && THEMES[theme]) || FILES.race : FILES[track];
}

const VOLUME = 0.5;

interface Deck {
  el: HTMLAudioElement;
  gain: GainNode | null;
  src: string;
  /** Bumped on every change so a late fade-out can't pause the deck's next song. */
  gen: number;
}

export class Music {
  private ctx: AudioContext | null = null;
  private decks: Deck[] = [];
  private live: Deck | null = null;
  private want: Track | null = null;
  private wantTheme: Theme;
  private wantKey = '';
  private raceIndex = Math.floor(Math.random() * FILES.race.length);
  private duckLevel = 1;
  /** Where the menu song was, so coming back to the menu carries on rather than restarting. */
  private introAt = 0;
  enabled = true;

  constructor() {
    for (let i = 0; i < 2; i++) {
      const el = new Audio();
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      const deck: Deck = { el, gain: null, src: '', gen: 0 };
      // A jingle hands back to the menu song when it ends.
      el.addEventListener('ended', () => {
        if (this.live === deck && ONE_SHOT.has(deck.src)) this.play('intro');
      });
      this.decks.push(deck);
    }
    this.load(this.decks[0], FILES.intro[0]);
  }

  private load(d: Deck, src: string): void {
    if (d.src !== src) {
      d.src = src;
      d.el.src = src;
    }
    d.el.loop = !ONE_SHOT.has(src);
  }

  private route(d: Deck): void {
    if (!this.ctx || d.gain) return;
    try {
      const node = this.ctx.createMediaElementSource(d.el);
      d.gain = this.ctx.createGain();
      d.gain.gain.value = 0;
      node.connect(d.gain).connect(this.ctx.destination);
    } catch {
      d.gain = null;
    }
  }

  /**
   * Call from a tap (browsers only start audio after one). Routes both decks through the audio
   * context and starts each once, so later songs can start without a tap (iOS).
   */
  unlock(ctx: AudioContext | null): void {
    if (!ctx || this.ctx) return;
    this.ctx = ctx;
    for (const d of this.decks) {
      this.route(d);
      if (!d.src) this.load(d, FILES.results[0]);
      if (d !== this.live) {
        const gen = d.gen;
        d.el.play().then(() => {
          if (d !== this.live && d.gen === gen) d.el.pause();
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
      this.wantKey = '';
      this.play(w, this.wantTheme);
    }
  }

  /** Lower the music (pause menu, Chill Mode); 1 = normal. */
  duck(level: number): void {
    if (Math.abs(level - this.duckLevel) < 0.01) return;
    this.duckLevel = level;
    if (this.live) this.fadeTo(this.live, VOLUME * level, 0.4);
  }

  play(track: Track, theme?: Theme): void {
    const key = track === 'race' ? `race:${theme ?? ''}` : track;
    // The same menu song or jingle carries on; a new race always starts its song from the top.
    if (this.wantKey === key && this.live && track !== 'race') return;
    this.want = track;
    this.wantTheme = theme;
    this.wantKey = key;
    if (!this.enabled) return;
    const pool = musicPool(track, theme);
    const src = pool === FILES.race
      ? FILES.race[(this.raceIndex = (this.raceIndex + 1) % FILES.race.length)]
      : pool[Math.floor(Math.random() * pool.length)];
    const prev = this.live;
    if (prev?.src === FILES.intro[0]) this.introAt = prev.el.currentTime;
    // Use the other deck so the old song can fade out while the new one fades in.
    const next = this.decks.find((d) => d !== prev) ?? this.decks[0];
    next.gen++;
    this.load(next, src);
    this.live = next;
    this.duckLevel = 1;
    if (prev) this.fadeOut(prev);
    next.el.playbackRate = 1;
    try {
      next.el.currentTime = track === 'intro' ? this.introAt : 0;
    } catch {
      /* not loaded yet: it starts from the top */
    }
    void next.el.play().catch(() => undefined);
    this.fadeTo(next, VOLUME, track === 'race' ? 0.8 : 1.2);
  }

  /** Final lap: the race music picks up a little (1 = normal). */
  setRate(rate: number): void {
    const el = this.live?.el as (HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }) | undefined;
    if (!el) return;
    el.preservesPitch = false;
    el.webkitPreservesPitch = false;
    el.playbackRate = rate;
  }

  /** The tab went to the background: pause, and pick up again when it comes back. */
  suspend(hidden: boolean): void {
    const d = this.live;
    if (!d) return;
    if (hidden) d.el.pause();
    else if (this.enabled) void d.el.play().catch(() => undefined);
  }

  stop(): void {
    this.want = null;
    this.wantKey = '';
    this.stopAll();
  }

  private stopAll(): void {
    for (const d of this.decks) this.fadeOut(d);
    this.live = null;
  }

  private fadeOut(d: Deck): void {
    this.fadeTo(d, 0, 0.8);
    const gen = d.gen;
    setTimeout(() => {
      if (this.live !== d && d.gen === gen) d.el.pause();
    }, 900);
  }

  private fadeTo(d: Deck, vol: number, secs: number): void {
    if (d.gain && this.ctx) {
      const t = this.ctx.currentTime;
      d.gain.gain.cancelScheduledValues(t);
      d.gain.gain.setValueAtTime(d.gain.gain.value, t);
      d.gain.gain.linearRampToValueAtTime(vol, t + secs);
    } else {
      // Not routed yet (no tap so far): element volume works on desktop browsers.
      d.el.volume = Math.max(0, Math.min(1, vol));
    }
  }
}
