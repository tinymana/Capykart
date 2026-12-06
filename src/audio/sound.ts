/**
 * Web Audio sound: a synthesized engine, drift squeal and arcade sound effects. Everything is
 * generated, so there are no audio files to license. Names map to sounds through REGISTRY so a
 * recorded sound pack or announcer lines can replace any entry later.
 */

type Synth = (s: Sound, t: number) => void;

/**
 * Recorded sounds (the CD's ElevenLabs clips). Any name listed here plays a recording, picking a
 * random take each time; everything else falls back to the synthesized version below.
 */
const SAMPLES: Partial<Record<string, { files: string[]; rate?: number; vol?: number }>> = {
  menu: { files: ['sfx/menu-1.mp3', 'sfx/menu-2.mp3'], vol: 0.8 },
  back: { files: ['sfx/menu-1.mp3', 'sfx/menu-2.mp3'], rate: 0.75, vol: 0.8 },
  beep: { files: ['sfx/count.mp3'], vol: 0.9 },
  go: { files: ['sfx/go.mp3'], rate: 1.5, vol: 1 },
  coin: { files: ['sfx/coin-1.mp3', 'sfx/coin-2.mp3', 'sfx/coin-3.mp3', 'sfx/coin-4.mp3'], vol: 0.8 },
  boost: { files: ['sfx/rocket-1.mp3', 'sfx/rocket-2.mp3', 'sfx/boost.mp3'], vol: 0.7 },
  hop: { files: ['sfx/hop.mp3'], vol: 0.6 },
  tier1: { files: ['sfx/spark-1.mp3'], vol: 0.7 },
  tier2: { files: ['sfx/spark-2.mp3'], vol: 0.75 },
  tier3: { files: ['sfx/spark-3.mp3'], vol: 0.8 },
  trick: { files: ['sfx/trick.mp3'], vol: 0.8 },
  land: { files: ['sfx/land.mp3'], vol: 0.8 },
  wall: { files: ['sfx/wall.mp3'], vol: 0.8 },
  final: { files: ['sfx/final-1.mp3', 'sfx/final-2.mp3', 'sfx/final-3.mp3', 'sfx/final-4.mp3'], vol: 0.9 },
  finish: { files: ['sfx/finish.mp3'], vol: 0.9 },
  crowd: { files: ['sfx/crowd.mp3'], vol: 0.6 },
  wrong: { files: ['sfx/wrong.mp3'], vol: 0.8 },
  lap: { files: ['sfx/lap.mp3'], vol: 0.85 },
  freeze: { files: ['sfx/freeze.mp3'], vol: 0.9 },
  chillReady: { files: ['sfx/chill-ready.mp3'], vol: 0.8 },
  chill: { files: ['sfx/chill.mp3'], vol: 0.85 },
  box: { files: ['sfx/box.mp3'], vol: 0.8 },
  roulette: { files: ['sfx/roulette-1.mp3', 'sfx/roulette-2.mp3', 'sfx/roulette-3.mp3'], vol: 0.6 },
  item: { files: ['sfx/item.mp3'], vol: 0.8 },
  throw: { files: ['sfx/throw.mp3'], vol: 0.8 },
  drop: { files: ['sfx/splat.mp3'], vol: 0.8 },
  splat: { files: ['sfx/spinout.mp3'], vol: 0.9 },
  slip: { files: ['sfx/slip-1.mp3', 'sfx/slip-2.mp3'], vol: 0.9 },
  burst: { files: ['sfx/citrus.mp3'], vol: 0.9 },
  coconut: { files: ['sfx/coconut.mp3'], vol: 0.9 },
  bamboo: { files: ['sfx/bamboo.mp3'], vol: 0.9 },
  quack: { files: ['sfx/quack.mp3'], vol: 0.9 },
  shield: { files: ['sfx/bubble.mp3'], vol: 0.9 },
  blocked: { files: ['sfx/blocked.mp3'], vol: 0.9 },
  sleepy: { files: ['sfx/sleepy.mp3'], vol: 0.9 },
  pelican: { files: ['sfx/pelican.mp3'], vol: 0.9 },
  stampede: { files: ['sfx/stampede.mp3'], vol: 0.9 },
  golden: { files: ['sfx/golden.mp3'], vol: 0.8 },
  squeak: { files: ['sfx/squeak-1.mp3', 'sfx/squeak-2.mp3', 'sfx/squeak-3.mp3', 'sfx/squeak-4.mp3', 'sfx/squeak-5.mp3', 'sfx/squeak-6.mp3'], vol: 0.8 },
  bump: { files: ['sfx/kart-bump.mp3'], vol: 0.8 },
  horn_beep: { files: ['sfx/horn-beep.mp3'] },
  horn_toot: { files: ['sfx/horn-toot.mp3'] },
  horn_quack: { files: ['sfx/quack.mp3'], rate: 1.1 },
  horn_squeak: { files: ['sfx/squeak-2.mp3', 'sfx/squeak-5.mp3'], rate: 1.15 },
  horn_fanfare: { files: ['sfx/horn-fanfare-1.mp3', 'sfx/horn-fanfare-2.mp3'] },
};
/** Announcer clips (the CD's recording, cut by tools/voice). Missing files just stay quiet. */
import VOICE_MANIFEST from '../../tools/voice/manifest.json';
export const VOICE_CLIPS: string[] = (VOICE_MANIFEST as { clip: string }[]).map((m) => m.clip);
/** Clips for a line: `go` matches go_1 and go_2; an exact name matches itself. */
export const voiceTakes = (line: string) => VOICE_CLIPS.filter((c) => c === line || new RegExp(`^${line}_\\d$`).test(c));

const ENGINE_LOOP = 'sfx/engine.wav';
const DRIFT_LOOP = 'sfx/drift.wav';
const CHILL_LOOP = 'sfx/chill-loop.wav';

export class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private engineOsc: OscillatorNode[] = [];
  private engineGain!: GainNode;
  private engineFilter!: BiquadFilterNode;
  private squeal!: GainNode;
  private noise!: AudioBuffer;
  private buffers = new Map<string, AudioBuffer>();
  private engineSrc: AudioBufferSourceNode | null = null;
  private engineSampleGain: GainNode | null = null;
  private driftGain: GainNode | null = null;
  private chillGain: GainNode | null = null;
  enabled = true;
  /** Announcer on/off (Options). */
  voiceOn = true;
  private voiceSrc: AudioBufferSourceNode | null = null;
  private voiceEnd = 0;
  private voicePri = 0;
  private lastTake = new Map<string, string>();

  /** Must be called from a user gesture (browsers block audio until then). */
  unlock(): void {
    try {
      if (!this.ctx) {
        const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new C();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = this.enabled ? 0.55 : 0;
        this.master.connect(ctx.destination);
        const len = ctx.sampleRate;
        this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        // Engine: two detuned oscillators through a low-pass.
        this.engineFilter = ctx.createBiquadFilter();
        this.engineFilter.type = 'lowpass';
        this.engineFilter.frequency.value = 700;
        this.engineGain = ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engineFilter.connect(this.engineGain).connect(this.master);
        for (const [type, det] of [['sawtooth', 0], ['square', 7]] as const) {
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.value = 60;
          o.detune.value = det;
          o.connect(this.engineFilter);
          o.start();
          this.engineOsc.push(o);
        }
        // Drift squeal: band-passed looping noise.
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        src.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2400;
        bp.Q.value = 6;
        this.squeal = ctx.createGain();
        this.squeal.gain.value = 0;
        src.connect(bp).connect(this.squeal).connect(this.master);
        src.start();
        void this.loadSamples();
      }
      if (this.ctx.state !== 'running') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  /** Fetch and decode the recorded clips; synthesized sounds cover anything not loaded yet. */
  private async loadSamples(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    const files = new Set<string>([ENGINE_LOOP, DRIFT_LOOP, CHILL_LOOP]);
    for (const v of Object.values(SAMPLES)) v?.files.forEach((f) => files.add(f));
    await Promise.all(
      [...files].map(async (f) => {
        try {
          const data = await (await fetch(f)).arrayBuffer();
          this.buffers.set(f, await ctx.decodeAudioData(data));
        } catch {
          /* keep the synth fallback */
        }
      }),
    );
    // The announcer loads after the effects (it's never needed in the first second).
    void Promise.all(
      VOICE_CLIPS.map(async (c) => {
        const f = `voice/${c}.mp3`;
        try {
          const res = await fetch(f);
          if (res.ok) this.buffers.set(f, await ctx.decodeAudioData(await res.arrayBuffer()));
        } catch {
          /* not recorded yet */
        }
      }),
    );
    // Recorded engine: one seamless loop, pitched by speed.
    const eb = this.buffers.get(ENGINE_LOOP);
    if (eb) {
      const src = ctx.createBufferSource();
      src.buffer = eb;
      src.loop = true;
      this.engineSampleGain = ctx.createGain();
      this.engineSampleGain.gain.value = 0;
      src.connect(this.engineSampleGain).connect(this.master);
      src.start();
      this.engineSrc = src;
    }
    // Chill Mode's lo-fi ukulele loop, faded in while Chill Mode lasts.
    const cb = this.buffers.get(CHILL_LOOP);
    if (cb) {
      const src = ctx.createBufferSource();
      src.buffer = cb;
      src.loop = true;
      this.chillGain = ctx.createGain();
      this.chillGain.gain.value = 0;
      src.connect(this.chillGain).connect(this.master);
      src.start();
    }
    // Recorded tyre squeal replaces the noise squeal while drifting.
    const db = this.buffers.get(DRIFT_LOOP);
    if (db) {
      const src = ctx.createBufferSource();
      src.buffer = db;
      src.loop = true;
      this.driftGain = ctx.createGain();
      this.driftGain.gain.value = 0;
      src.connect(this.driftGain).connect(this.master);
      src.start();
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.05);
  }

  /** Called every frame while a race is on screen. */
  engine(speed: number, boosting: boolean, drifting: boolean, on: boolean): void {
    const c = this.ctx;
    if (!c) return;
    if (c.state !== 'running') void c.resume();
    const t = c.currentTime;
    const sp = Math.min(1.4, Math.abs(speed) / 27);
    if (this.engineSrc && this.engineSampleGain) {
      // Recorded engine, revving up with speed (and a touch more on boost).
      this.engineSrc.playbackRate.setTargetAtTime(0.62 + sp * 0.72 + (boosting ? 0.12 : 0), t, 0.06);
      this.engineSampleGain.gain.setTargetAtTime(on ? 0.22 + sp * 0.18 : 0, t, 0.1);
      this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    } else {
      const f = 55 + Math.abs(speed) * 5.2 + (boosting ? 40 : 0);
      this.engineOsc[0].frequency.setTargetAtTime(f, t, 0.05);
      this.engineOsc[1].frequency.setTargetAtTime(f * 1.5, t, 0.05);
      this.engineFilter.frequency.setTargetAtTime(500 + Math.abs(speed) * 50, t, 0.08);
      this.engineGain.gain.setTargetAtTime(on ? 0.07 + sp * 0.06 : 0, t, 0.1);
    }
    if (this.driftGain) {
      this.driftGain.gain.setTargetAtTime(on && drifting ? 0.28 : 0, t, 0.05);
      this.squeal.gain.setTargetAtTime(0, t, 0.05);
    } else this.squeal.gain.setTargetAtTime(on && drifting ? 0.05 : 0, t, 0.05);
  }

  /** Fade the Chill Mode loop in or out. Returns false if it isn't loaded (use the synth melody). */
  chillLoop(on: boolean): boolean {
    if (!this.chillGain || !this.ctx) return false;
    this.chillGain.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, on ? 0.25 : 0.4);
    return true;
  }

  private rainGain: GainNode | null = null;
  /** Rain on the track: soft filtered noise, made on first use. */
  rainLoop(on: boolean): void {
    const c = this.ctx;
    if (!c || !this.noise) return;
    if (!this.rainGain) {
      if (!on) return;
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 900;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5200;
      this.rainGain = c.createGain();
      this.rainGain.gain.value = 0;
      src.connect(hp).connect(lp).connect(this.rainGain).connect(this.master);
      src.start();
    }
    this.rainGain.gain.setTargetAtTime(on ? 0.11 : 0, c.currentTime, 0.6);
  }

  /** True while the announcer is talking (the music ducks under it). */
  get speaking(): boolean {
    return !!this.ctx && this.ctx.currentTime < this.voiceEnd;
  }

  /**
   * The announcer says a line (a random take, never the same twice running). One voice at a
   * time: a line only interrupts one of lower priority, otherwise it's skipped. Returns whether
   * it played (false if that line isn't recorded or the announcer is off).
   */
  say(line: string, priority = 1): boolean {
    const c = this.ctx;
    if (!c || !this.enabled || !this.voiceOn) return false;
    const takes = voiceTakes(line).filter((t) => this.buffers.has(`voice/${t}.mp3`));
    if (!takes.length) return false;
    if (c.currentTime < this.voiceEnd && priority <= this.voicePri) return false;
    const fresh = takes.length > 1 ? takes.filter((t) => t !== this.lastTake.get(line)) : takes;
    const take = fresh[Math.floor(Math.random() * fresh.length)];
    this.lastTake.set(line, take);
    try {
      this.voiceSrc?.stop();
    } catch {
      /* already ended */
    }
    const buf = this.buffers.get(`voice/${take}.mp3`)!;
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.value = 1.25;
    src.connect(g).connect(this.master);
    src.start();
    this.voiceSrc = src;
    this.voiceEnd = c.currentTime + buf.duration;
    this.voicePri = priority;
    return true;
  }

  /** True once a recording for this sound has loaded. */
  has(name: string): boolean {
    return !!SAMPLES[name]?.files.some((f) => this.buffers.has(f));
  }

  play(name: keyof typeof REGISTRY): void {
    const c = this.ctx;
    if (!c || !this.enabled) return;
    const sample = SAMPLES[name];
    if (sample) {
      const file = sample.files[Math.floor(Math.random() * sample.files.length)];
      const buf = this.buffers.get(file);
      if (buf) {
        const src = c.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = (sample.rate ?? 1) * (0.97 + Math.random() * 0.06);
        const g = c.createGain();
        g.gain.value = sample.vol ?? 1;
        src.connect(g).connect(this.master);
        src.start();
        return;
      }
    }
    REGISTRY[name](this, c.currentTime);
  }

  tone(type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol = 0.2): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  hiss(t: number, dur: number, freq: number, vol = 0.25): void {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(200, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}

const notes = (s: Sound, t: number, fs: number[], step: number, type: OscillatorType = 'square', vol = 0.14) =>
  fs.forEach((f, i) => s.tone(type, f, f * 1.01, t + i * step, step * 1.6, vol));

export const REGISTRY = {
  menu: ((s, t) => s.tone('square', 440, 880, t, 0.12, 0.12)) as Synth,
  coin: ((s, t) => notes(s, t, [988, 1318], 0.07, 'square', 0.12)) as Synth,
  roulette: ((s, t) => {
    for (let i = 0; i < 9; i++) s.tone('square', 1200, 1200, t + i * 0.11, 0.03, 0.05);
  }) as Synth,
  slip: ((s, t) => s.tone('sine', 900, 200, t, 0.6, 0.15)) as Synth,
  coconut: ((s, t) => s.tone('triangle', 300, 200, t, 0.2, 0.2)) as Synth,
  bamboo: ((s, t) => s.tone('triangle', 500, 380, t, 0.15, 0.2)) as Synth,
  blocked: ((s, t) => s.tone('sine', 1800, 2400, t, 0.15, 0.1)) as Synth,
  golden: ((s, t) => notes(s, t, [784, 988, 1318, 1568], 0.06, 'triangle', 0.12)) as Synth,
  squeak: ((s, t) => s.tone('sine', 1300, 1750, t, 0.1, 0.08)) as Synth,
  crowd: ((s, t) => s.hiss(t, 1.5, 3000, 0.12)) as Synth,
  back: ((s, t) => s.tone('square', 520, 260, t, 0.12, 0.12)) as Synth,
  beep: ((s, t) => s.tone('square', 523, 523, t, 0.22, 0.16)) as Synth,
  go: ((s, t) => s.tone('square', 1046, 1046, t, 0.6, 0.18)) as Synth,
  hop: ((s, t) => s.tone('sine', 320, 640, t, 0.1, 0.12)) as Synth,
  tier1: ((s, t) => s.tone('triangle', 900, 900, t, 0.12, 0.14)) as Synth,
  tier2: ((s, t) => s.tone('triangle', 1200, 1200, t, 0.12, 0.15)) as Synth,
  tier3: ((s, t) => s.tone('triangle', 1600, 1600, t, 0.16, 0.16)) as Synth,
  boost: ((s, t) => {
    s.hiss(t, 0.7, 6000, 0.3);
    s.tone('sawtooth', 120, 420, t, 0.45, 0.1);
  }) as Synth,
  trick: ((s, t) => s.tone('sine', 500, 1500, t, 0.25, 0.14)) as Synth,
  land: ((s, t) => {
    s.tone('sine', 140, 50, t, 0.18, 0.3);
    s.hiss(t, 0.2, 1200, 0.15);
  }) as Synth,
  wall: ((s, t) => {
    s.hiss(t, 0.18, 2200, 0.3);
    s.tone('square', 110, 60, t, 0.15, 0.15);
  }) as Synth,
  // The squeak a capybara makes when bumped (it is not upset, just commenting).
  bump: ((s, t) => {
    s.tone('sine', 120, 70, t, 0.12, 0.25);
    s.tone('sine', 1300, 1750, t + 0.02, 0.09, 0.08);
  }) as Synth,
  lap: ((s, t) => notes(s, t, [784, 1046], 0.1)) as Synth,
  final: ((s, t) => notes(s, t, [659, 784, 988, 1318], 0.09)) as Synth,
  finish: ((s, t) => notes(s, t, [523, 659, 784, 1046, 784, 1046], 0.13, 'square', 0.15)) as Synth,
  wrong: ((s, t) => notes(s, t, [330, 262], 0.15, 'square', 0.12)) as Synth,
  // Power-ups
  box: ((s, t) => {
    s.tone('triangle', 700, 1400, t, 0.12, 0.14);
    s.tone('sine', 1400, 2100, t + 0.05, 0.1, 0.08);
  }) as Synth,
  tick: ((s, t) => s.tone('square', 1200, 1200, t, 0.03, 0.05)) as Synth,
  item: ((s, t) => notes(s, t, [880, 1320], 0.07, 'triangle', 0.14)) as Synth,
  throw: ((s, t) => {
    s.hiss(t, 0.3, 3000, 0.2);
    s.tone('sine', 600, 300, t, 0.25, 0.1);
  }) as Synth,
  drop: ((s, t) => s.tone('sine', 300, 140, t, 0.2, 0.18)) as Synth,
  splat: ((s, t) => {
    s.hiss(t, 0.35, 1800, 0.3);
    s.tone('sine', 1500, 600, t + 0.05, 0.25, 0.08); // a startled squeak
  }) as Synth,
  burst: ((s, t) => {
    s.hiss(t, 0.5, 4000, 0.35);
    s.tone('sine', 180, 60, t, 0.35, 0.25);
  }) as Synth,
  quack: ((s, t) => {
    s.tone('sawtooth', 420, 300, t, 0.12, 0.12);
    s.tone('sawtooth', 380, 280, t + 0.14, 0.12, 0.1);
  }) as Synth,
  shield: ((s, t) => notes(s, t, [784, 988, 1175, 1568], 0.05, 'sine', 0.1)) as Synth,
  freeze: ((s, t) => notes(s, t, [2093, 1760, 2349, 1976], 0.05, 'triangle', 0.08)) as Synth,
  sleepy: ((s, t) => s.tone('sine', 520, 180, t, 0.9, 0.12)) as Synth,
  pelican: ((s, t) => notes(s, t, [660, 990, 660], 0.08, 'square', 0.08)) as Synth,
  stampede: ((s, t) => {
    for (let i = 0; i < 6; i++) s.tone('sine', 90, 50, t + i * 0.08, 0.08, 0.25);
  }) as Synth,
  chillReady: ((s, t) => notes(s, t, [1046, 1318, 1568, 2093], 0.06, 'triangle', 0.1)) as Synth,
  chill: ((s, t) => {
    // A warm major chord swelling in: everything gets very relaxed.
    for (const f of [262, 330, 392, 523]) s.tone('triangle', f, f, t, 1.2, 0.07);
  }) as Synth,
  // Horns (Kart garage)
  horn_beep: ((s, t) => {
    s.tone('square', 660, 660, t, 0.12, 0.14);
    s.tone('square', 660, 660, t + 0.16, 0.16, 0.14);
  }) as Synth,
  horn_toot: ((s, t) => s.tone('triangle', 330, 320, t, 0.45, 0.2)) as Synth,
  horn_quack: ((s, t) => {
    s.tone('sawtooth', 460, 320, t, 0.14, 0.13);
    s.tone('sawtooth', 420, 300, t + 0.17, 0.14, 0.11);
  }) as Synth,
  horn_squeak: ((s, t) => {
    s.tone('sine', 1300, 1900, t, 0.1, 0.12);
    s.tone('sine', 1500, 2100, t + 0.13, 0.1, 0.1);
  }) as Synth,
  horn_fanfare: ((s, t) => notes(s, t, [523, 659, 784, 1046], 0.09, 'square', 0.12)) as Synth,
  chillNote: ((s, t) => {
    const scale = [523, 587, 659, 784, 880, 1046];
    const f = scale[Math.floor(Math.random() * scale.length)];
    s.tone('sine', f, f, t, 0.3, 0.05);
  }) as Synth,
};

export type SoundName = keyof typeof REGISTRY;
