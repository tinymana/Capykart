import { describe, expect, it } from 'vitest';
import { CPU_ROSTER } from '../src/game/ai';
import { BOOST_FACTOR, CHILLMOBILE, createKart, stepKart, type KartInput, type KartState } from '../src/game/kart';
import { Race, type Entrant, type RacerLook } from '../src/game/race';
import { Track } from '../src/game/track';
import { COCONUT_COAST } from '../src/game/tracks';

const track = new Track(COCONUT_COAST);
const dt = 1 / 60;
const opts = { assist: false, autoRecover: true };
const look: RacerLook = { kart: '#f33', trim: '#fff', fur: '#a0673f', hat: 'none', hatColor: '#000', glasses: 'none', shirt: '#f33' };

/** Steer a kart along the centre line (a simple test driver). */
function follow(k: KartState, extra: Partial<KartInput> = {}): KartInput {
  const a = track.at(k.s + Math.max(8, k.speed * 0.6));
  let dh = Math.atan2(a.z - k.z, a.x - k.x) - k.h;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  return { steer: Math.max(-1, Math.min(1, dh * 2.5)), throttle: 1, brake: 0, drift: false, ...extra };
}

describe('track', () => {
  it('is a closed loop of sensible length with continuous samples', () => {
    expect(track.length).toBeGreaterThan(950);
    expect(track.length).toBeLessThan(1500);
    const S = track.samples;
    for (let i = 0; i < S.length; i++) {
      const a = S[i];
      const b = S[(i + 1) % S.length];
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(1.6);
    }
  });

  it('projects points back onto the centre line', () => {
    for (const s of [0, 123.4, 500, track.length - 3]) {
      const smp = track.at(s);
      const p = track.project(smp.x + smp.rx * 3, smp.z + smp.rz * 3);
      expect(Math.abs(track.wrap(p.s - s + 2) - 2)).toBeLessThan(0.6);
      expect(p.d).toBeCloseTo(3, 0);
    }
  });

  it('has a bridge span and a ramp', () => {
    expect(track.samples.some((s) => s.bridge)).toBe(true);
    expect(track.sAtIndex(COCONUT_COAST.ramps[0])).toBeGreaterThan(0);
  });
});

describe('kart', () => {
  it('accelerates smoothly and respects top speed', () => {
    const k = createKart(track, 2, 0);
    for (let i = 0; i < 60 * 2.5; i++) stepKart(k, follow(k), dt, track, CHILLMOBILE, opts);
    expect(k.speed).toBeGreaterThan(18);
    let max = 0;
    for (let i = 0; i < 60 * 6; i++) {
      stepKart(k, follow(k), dt, track, CHILLMOBILE, opts);
      if (!k.offroad) max = Math.max(max, k.speed);
    }
    expect(max).toBeLessThanOrEqual(CHILLMOBILE.maxSpeed * 1.08);
  });

  it('hops into a drift, charges all three tiers and fires a boost', () => {
    // A wide open ring, so a long drift has room.
    const ring = new Track({
      ...COCONUT_COAST,
      bridges: [],
      ramps: [],
      points: Array.from({ length: 12 }, (_, i) => ({ x: Math.cos((i / 12) * Math.PI * 2) * 90, z: Math.sin((i / 12) * Math.PI * 2) * 90, y: 0, w: 120 })),
    });
    const k = createKart(ring, 2, 0);
    k.speed = 23;
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 3.4; i++) {
      stepKart(k, { steer: i < 30 ? 1 : 0.6, throttle: 1, brake: 0, drift: true }, dt, ring, CHILLMOBILE, opts);
      k.events.forEach((e) => seen.add(e));
    }
    expect(seen.has('hop')).toBe(true);
    expect(seen.has('drift-start')).toBe(true);
    expect(seen.has('tier3')).toBe(true);
    stepKart(k, { steer: 0, throttle: 1, brake: 0, drift: false }, dt, ring, CHILLMOBILE, opts);
    expect(k.events).toContain('boost3');
    expect(k.boost).toBeGreaterThan(1);
    let peak = 0;
    for (let i = 0; i < 50; i++) {
      stepKart(k, { steer: 0, throttle: 1, brake: 0, drift: false }, dt, ring, CHILLMOBILE, opts);
      peak = Math.max(peak, k.speed);
    }
    expect(peak).toBeGreaterThan(CHILLMOBILE.maxSpeed * 0.95);
    expect(peak).toBeLessThanOrEqual(CHILLMOBILE.maxSpeed * BOOST_FACTOR + 0.01);
  });

  it('launches off the ramp at speed, and a trick pays a landing boost', () => {
    const ramp = track.sAtIndex(COCONUT_COAST.ramps[0]);
    const k = createKart(track, ramp - 90, 0);
    k.speed = CHILLMOBILE.maxSpeed;
    let air = 0;
    let longest = 0;
    let trickBoost = false;
    for (let i = 0; i < 60 * 6; i++) {
      const tricking = k.air && k.airTime > 0.12 && k.airTime < 0.2;
      stepKart(k, follow(k, { drift: tricking }), dt, track, CHILLMOBILE, opts);
      if (k.air) air += dt;
      else {
        longest = Math.max(longest, air);
        air = 0;
      }
      if (k.events.includes('trick-boost')) trickBoost = true;
    }
    expect(longest).toBeGreaterThan(0.4);
    expect(trickBoost).toBe(true);
  });

  it('slows on the sand shoulder and is held in by the barrier', () => {
    const k = createKart(track, 30, 0);
    k.speed = 25;
    k.h += 0.6; // aim at the right-hand barrier
    let off = false;
    for (let i = 0; i < 60 * 2; i++) {
      stepKart(k, { steer: 0, throttle: 1, brake: 0, drift: false }, dt, track, CHILLMOBILE, opts);
      if (k.offroad) off = true;
      const p = track.project(k.x, k.z, k.si);
      expect(Math.abs(p.d)).toBeLessThanOrEqual(p.w / 2 + COCONUT_COAST.shoulder + 0.05);
    }
    expect(off).toBe(true);
  });
});

describe('race', () => {
  const field = (difficulty: 'normal' | 'family') => {
    const entrants: Entrant[] = CPU_ROSTER.slice(0, 5).map((cpu) => ({ name: cpu.name, look, cpu }));
    return new Race(track, entrants, { laps: 3, difficulty, attract: false, assist: false, autoRecover: true, seed: 7 });
  };

  it('a full CPU race finishes cleanly with sensible lap times', () => {
    const race = field('normal');
    let respawns = 0;
    for (let i = 0; i < 60 * 400 && race.phase !== 'done'; i++) {
      race.step(dt, { steer: 0, throttle: 0, brake: 0, drift: false });
      respawns += race.events.filter((e) => e.type === 'respawn').length;
      for (const r of race.racers) expect(Number.isFinite(r.kart.x + r.kart.z + r.kart.y)).toBe(true);
    }
    expect(race.phase).toBe('done');
    for (const r of race.racers) {
      expect(r.lapTimes.length).toBe(3);
      for (const t of r.lapTimes) {
        expect(t).toBeGreaterThan(30);
        expect(t).toBeLessThan(90);
      }
    }
    expect(respawns).toBeLessThan(6);
    const places = race.standings().map((r) => r.place);
    expect(places).toEqual([1, 2, 3, 4, 5]);
  });

  it('a human-like centre-line driver beats Family CPUs and loses nothing to the checkpoints', () => {
    const entrants: Entrant[] = [
      ...CPU_ROSTER.slice(0, 4).map((cpu) => ({ name: cpu.name, look, cpu })),
      { name: 'You', look, cpu: null },
    ];
    const race = new Race(track, entrants, { laps: 3, difficulty: 'family', attract: false, assist: true, autoRecover: true, seed: 3 });
    for (let i = 0; i < 60 * 400 && race.phase !== 'done'; i++) race.step(dt, follow(race.player!.kart));
    expect(race.player!.finished).toBe(true);
    expect(race.player!.place).toBe(1);
  });

  it('counts laps only through every checkpoint in order', () => {
    const race = field('normal');
    const r = race.racers[0];
    race.step(dt, { steer: 0, throttle: 0, brake: 0, drift: false });
    // Teleporting across the lap does not award checkpoints.
    r.kart.x = track.at(track.length / 2).x;
    r.kart.z = track.at(track.length / 2).z;
    r.kart.si = -1;
    const before = r.cp;
    for (let i = 0; i < 5; i++) race.step(dt, { steer: 0, throttle: 0, brake: 0, drift: false });
    expect(r.cp).toBeLessThanOrEqual(before + 1);
  });
});
