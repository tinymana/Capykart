import { describe, expect, it } from 'vitest';
import { CPU_ROSTER, CpuDriver } from '../src/game/ai';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { COURSES } from '../src/game/courses';
import { GhostPlayer, GhostRecorder, type GhostData } from '../src/game/ghost';
import { Race } from '../src/game/race';
import { Track } from '../src/game/track';
import { MemoryTt, TimeTrials } from '../server/timetrials';

/** Drive a Time Trial with a CPU brain standing in for the player, and record the ghost. */
function runTrial(courseIdx = 2, boosts = true): { ghost: GhostData; race: Race } {
  const def = COURSES[courseIdx];
  const track = new Track(def);
  const race = new Race(track, [{ name: 'Tester', look: DEFAULT_LOOK, cpu: null }], { laps: 3, difficulty: 'normal', attract: false, assist: false, autoRecover: true, seed: 3, timeTrial: true });
  const brain = new CpuDriver(CPU_ROSTER[0], 'championship');
  const rec = new GhostRecorder();
  const rand = () => 0.5;
  let used = 0;
  for (let i = 0; i < 120 * 400 && race.phase !== 'done'; i++) {
    const me = race.racers[0];
    const inp = race.phase === 'countdown' ? { steer: 0, throttle: 0, brake: 0, drift: false } : brain.drive(me.kart, track, 1 / 120, rand);
    const item = boosts && race.clock > 5 + used * 20 && used < 3 && i % 2 === 0;
    if (item) used++;
    race.step(1 / 120, { ...inp, item });
    if (race.clock >= 0 && !me.finished) rec.add(race.clock, me.kart);
  }
  const me = race.racers[0];
  return { ghost: rec.finish({ course: def.id, name: 'Tester', time: me.finishTime, laps: me.lapTimes, look: DEFAULT_LOOK }), race };
}

describe('time trials', () => {
  it('a time trial has only you, three Golden Oranges and no item boxes', () => {
    const { race } = runTrial();
    expect(race.racers).toHaveLength(1);
    expect(race.pu).toBeNull();
    expect(race.racers[0].items.uses).toBe(0);
    expect(race.phase).toBe('done');
  });

  it('records a ghost that plays back along the run, and the server accepts it', async () => {
    const { ghost, race } = runTrial();
    const p = new GhostPlayer(ghost);
    expect(Math.abs(p.done - ghost.time)).toBeLessThan(0.2);
    const end = p.at(ghost.time, { x: 0, y: 0, z: 0, h: 0 });
    const me = race.racers[0].kart;
    expect(Math.hypot(end.x - me.x, end.z - me.z)).toBeLessThan(60);
    expect(ghost.frames.length).toBeLessThan(250_000);

    const tt = new TimeTrials(new MemoryTt(), () => 1);
    const r1 = await tt.submit({ ghost }, 'a');
    expect(r1).toMatchObject({ rank: 1, pb: true, wr: true });
    expect((await tt.ghost(ghost.course))?.name).toBe('Tester');
    // Slower second run by someone else: rank 2, not a record.
    const r2 = await tt.submit({ ghost: { ...ghost, name: 'Other', time: ghost.time + 0.5, laps: [ghost.laps[0] + 0.5, ghost.laps[1], ghost.laps[2]] } }, 'b');
    expect(r2).toMatchObject({ rank: 2, wr: false });
    expect((await tt.top(ghost.course)).map((e) => e.name)).toEqual(['Tester', 'Other']);
    expect((await tt.records())[ghost.course].name).toBe('Tester');
  });

  it('rejects doctored ghosts', async () => {
    const { ghost } = runTrial();
    const tt = new TimeTrials(new MemoryTt(), () => 1);
    // Claiming a faster time than the frames show.
    expect(await tt.submit({ ghost: { ...ghost, time: ghost.time - 10, laps: [ghost.laps[0] - 10, ghost.laps[1], ghost.laps[2]] } }, 'x')).toEqual({ error: 'bad' });
    // Half the run cut out (skipping a lap).
    const half = { ...ghost, frames: ghost.frames.slice(0, Math.floor(ghost.frames.length / 3 / 4) * 4) };
    expect(await tt.submit({ ghost: half }, 'x')).toEqual({ error: 'bad' });
    // Wrong course.
    expect(await tt.submit({ ghost: { ...ghost, course: 'capy-castle' } }, 'x')).toEqual({ error: 'bad' });
  });
});
