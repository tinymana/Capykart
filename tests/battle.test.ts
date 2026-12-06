import { describe, expect, it } from 'vitest';
import { CPU_ROSTER } from '../src/game/ai';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { ARENAS, COURSE_BY_ID } from '../src/game/courses';
import { BATTLE_TIME, Race } from '../src/game/race';
import { Track } from '../src/game/track';

describe('Balloon Battle', () => {
  for (const def of ARENAS) {
    it(`${def.name}: CPUs battle until one capy is left (or time runs out)`, () => {
      expect(COURSE_BY_ID[def.id]).toBe(def);
      const track = new Track(def);
      expect(track.length).toBeGreaterThan(250);
      const race = new Race(track, CPU_ROSTER.slice(0, 5).map((cpu) => ({ name: cpu.name, look: DEFAULT_LOOK, cpu })), {
        laps: 1, difficulty: 'hard', attract: false, assist: false, autoRecover: true, seed: 9, battle: true,
      });
      expect(race.pu?.boxes.length).toBe(24);
      let pops = 0;
      let outs = 0;
      for (let i = 0; i < 120 * (BATTLE_TIME + 10) && race.phase !== 'done'; i++) {
        race.step(1 / 120, { steer: 0, throttle: 0, brake: 0, drift: false });
        pops += race.events.filter((e) => e.type === 'pop').length;
        outs += race.events.filter((e) => e.type === 'out').length;
      }
      expect(race.phase).toBe('done');
      expect(pops).toBeGreaterThan(3);
      const st = race.standings();
      // The winner is still in; everyone knocked out ranks below everyone still in.
      expect(st[0].out).toBe(false);
      const firstOut = st.findIndex((r) => r.out);
      if (firstOut >= 0) expect(st.slice(firstOut).every((r) => r.out)).toBe(true);
      expect(race.racers.reduce((t, r) => t + (3 - r.balloons), 0)).toBe(pops);
      expect(outs).toBe(race.racers.filter((r) => r.out).length);
      process.stderr.write(`${def.id}: ended at ${race.clock.toFixed(0)}s, pops ${pops}, out ${outs}\n`);
    });
  }
});
