/**
 * Web Audio sound: a synthesized engine, drift squeal and arcade sound effects. Everything is
 * generated, so there are no audio files to license. Names map to sounds through REGISTRY so a
 * recorded sound pack or announcer lines can replace any entry later.
 */

type Synth = (s: Sound, t: number) => void;

export class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private engineOsc: OscillatorNode[] = [];
  private engineGain!: GainNode;
  private engineFilter!: BiquadFilterNode;
  private squeal!: GainNode;
  private noise!: AudioBuffer;
  enabled = true;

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
      }
      if (this.ctx.state !== 'running') void this.ctx.resume();
    } catch {
      this.ctx = null;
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
    const f = 55 + Math.abs(speed) * 5.2 + (boosting ? 40 : 0);
    this.engineOsc[0].frequency.setTargetAtTime(f, t, 0.05);
    this.engineOsc[1].frequency.setTargetAtTime(f * 1.5, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + Math.abs(speed) * 50, t, 0.08);
    this.engineGain.gain.setTargetAtTime(on ? 0.07 + Math.min(1, Math.abs(speed) / 27) * 0.06 : 0, t, 0.1);
    this.squeal.gain.setTargetAtTime(on && drifting ? 0.05 : 0, t, 0.05);
  }

  play(name: keyof typeof REGISTRY): void {
    const c = this.ctx;
    if (!c || !this.enabled) return;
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
