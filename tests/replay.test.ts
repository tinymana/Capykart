import { describe, expect, it } from 'vitest';
import { CPU_ROSTER } from '../src/game/ai';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { COURSES } from '../src/game/courses';
import { Race } from '../src/game/race';
import { REPLAY_HZ, ReplayPlayer, ReplayRecorder } from '../src/game/replay';
import { Track } from '../src/game/track';

describe('replays', () => {
  it('records a race at 20 Hz and plays it back to the same places', () => {
    const track = new Track(COURSES[3]);
    const mk = () => new Race(track, CPU_ROSTER.slice(0, 5).map((cpu) => ({ name: cpu.name, look: DEFAULT_LOOK, cpu })), { laps: 1, difficulty: 'hard', attract: false, assist: false, autoRecover: true, seed: 4, items: true });
    const race = mk();
    const rec = new ReplayRecorder();
    const marks: { clock: number; xs: number[] }[] = [];
    for (let i = 0; i < 120 * 40; i++) {
      race.step(1 / 120, { steer: 0, throttle: 0, brake: 0, drift: false });
      rec.add(race);
      if (i % 600 === 0 && race.clock > 0) marks.push({ clock: race.clock, xs: race.racers.map((r) => r.kart.x) });
    }
    expect(rec.frames.length).toBeGreaterThan(REPLAY_HZ * 36);
    expect(rec.frames.length).toBeLessThan(REPLAY_HZ * 42 + 2);
    expect(rec.frames.some((f) => f.o.length > 0)).toBe(true);
    // Play into a fresh race and compare positions at the marks (within interpolation error).
    const view = mk();
    const play = new ReplayPlayer(rec.frames);
    for (const m of marks) {
      play.seek(m.clock);
      play.apply(view);
      view.racers.forEach((r, i) => expect(Math.abs(r.kart.x - m.xs[i])).toBeLessThan(1.5));
    }
    play.seek(1e9);
    expect(play.done).toBe(true);
  });
});
