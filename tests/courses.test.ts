import { describe, expect, it } from 'vitest';
import { CPU_ROSTER } from '../src/game/ai';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { COURSES, CUPS } from '../src/game/courses';
import { Race } from '../src/game/race';
import { Track } from '../src/game/track';

describe('courses', () => {
  it('20 courses, 4 per cup, unique ids', () => {
    expect(COURSES).toHaveLength(20);
    expect(new Set(COURSES.map((c) => c.id)).size).toBe(20);
    for (const cup of CUPS) expect(COURSES.filter((c) => c.cup === cup)).toHaveLength(4);
  });

  for (const def of COURSES) {
    it(`${def.name}: a smooth loop that CPUs finish cleanly`, () => {
      const track = new Track(def);
      expect(track.length).toBeGreaterThan(700);
      expect(track.length).toBeLessThan(1600);
      // No corner tighter than about a 10 m radius at the centre line.
      const tightest = Math.max(...track.samples.map((s) => Math.abs(s.curv)));
      expect(1 / tightest).toBeGreaterThan(10);
      // The loop never comes back near itself (no accidental crossings).
      const S = track.samples;
      for (let i = 0; i < S.length; i += 4) {
        for (let j = i + 60; j < S.length - (i < 60 ? 60 - i : 0); j += 4) {
          const d = Math.hypot(S[i].x - S[j].x, S[i].z - S[j].z);
          expect(d, `${def.id} samples ${i}/${j}`).toBeGreaterThan(S[i].w / 2 + S[j].w / 2 + 2 * def.shoulder + 4);
        }
      }
      expect(track.pads.length).toBeGreaterThanOrEqual(2);
      const race = new Race(track, CPU_ROSTER.slice(0, 5).map((cpu) => ({ name: cpu.name, look: DEFAULT_LOOK, cpu })), {
        laps: 2, difficulty: 'hard', attract: false, assist: false, autoRecover: true, seed: 5, items: true, cc: 150,
      });
      let respawns = 0;
      let pads = 0;
      for (let i = 0; i < 120 * 300 && race.phase !== 'done'; i++) {
        race.step(1 / 120, { steer: 0, throttle: 0, brake: 0, drift: false });
        respawns += race.events.filter((e) => e.type === 'respawn').length;
        pads += race.events.filter((e) => e.type === 'boost-pad').length;
      }
      expect(race.phase).toBe('done');
      for (const r of race.racers) {
        expect(r.lapTimes.length).toBe(2);
        for (const t of r.lapTimes) expect(t).toBeLessThan(80);
      }
      expect(respawns).toBeLessThan(8);
      expect(pads).toBeGreaterThan(0);
    });
  }
});

describe('rocket start and speed classes', () => {
  const run = (gasAt: number | null, cc: 50 | 100 | 150 = 100) => {
    const track = new Track(COURSES[0]);
    const race = new Race(track, [{ name: 'Me', look: DEFAULT_LOOK, cpu: null }], { laps: 1, difficulty: 'normal', attract: false, assist: false, autoRecover: true, seed: 1, cc });
    const evs: string[] = [];
    for (let i = 0; i < 120 * 6; i++) {
      const tNow = race.clock + 1 / 120;
      const gas = gasAt !== null && tNow >= gasAt;
      race.step(1 / 120, { steer: 0, throttle: gas ? 1 : 0, brake: 0, drift: false });
      evs.push(...race.events.filter((e) => e.racer === 0).map((e) => e.type));
    }
    return { evs, dist: race.racers[0].dist, top: race.racers[0].stats.maxSpeed };
  };
  it('gas at the right moment gives a rocket start; far too early stalls', () => {
    expect(run(-0.9).evs).toContain('boost-rocket');
    expect(run(-3.4).evs).toContain('stall');
    expect(run(0.1).evs).not.toContain('boost-rocket');
    expect(run(-0.9).dist).toBeGreaterThan(run(0.1).dist);
  });
  it('150cc is faster than 100cc, which is faster than 50cc', () => {
    expect(run(-0.9, 150).top).toBeGreaterThan(run(-0.9, 100).top);
    expect(run(-0.9, 100).top).toBeGreaterThan(run(-0.9, 50).top);
  });
});
