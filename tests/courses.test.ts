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
      const race = new Race(track, CPU_ROSTER.slice(0, 5).map((cpu) => ({ name: cpu.name, look: DEFAULT_LOOK, cpu })), {
        laps: 2, difficulty: 'normal', attract: false, assist: false, autoRecover: true, seed: 5, items: true,
      });
      let respawns = 0;
      for (let i = 0; i < 120 * 300 && race.phase !== 'done'; i++) {
        race.step(1 / 120, { steer: 0, throttle: 0, brake: 0, drift: false });
        respawns += race.events.filter((e) => e.type === 'respawn').length;
      }
      expect(race.phase).toBe('done');
      for (const r of race.racers) {
        expect(r.lapTimes.length).toBe(2);
        for (const t of r.lapTimes) expect(t).toBeLessThan(80);
      }
      expect(respawns).toBeLessThan(8);
    });
  }
});
