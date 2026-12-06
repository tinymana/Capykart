import { describe, expect, it } from 'vitest';
import { ARENAS, COURSES } from '../src/game/courses';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { CPU_ROSTER } from '../src/game/ai';
import { Race } from '../src/game/race';
import { Track } from '../src/game/track';
import { packRacer, PROTOCOL, unpackRacer, type S2C } from '../src/net/protocol';
import { RoomManager, type Conn } from '../server/rooms';

class Fake implements Conn {
  inbox: S2C[] = [];
  send(m: S2C) {
    this.inbox.push(m);
  }
  close() {}
  last<T extends S2C['t']>(t: T) {
    return [...this.inbox].reverse().find((x) => x.t === t) as Extract<S2C, { t: T }> | undefined;
  }
}

describe('online Balloon Battle', () => {
  it('balloons ride in the packed racer', () => {
    const mk = () => new Race(new Track(ARENAS[0]), CPU_ROSTER.slice(0, 2).map((cpu) => ({ name: cpu.name, look: DEFAULT_LOOK, cpu })), { laps: 1, difficulty: 'normal', attract: false, assist: false, autoRecover: true, seed: 1, battle: true });
    const a = mk().racers[0];
    a.balloons = 1;
    a.pops = 4;
    a.out = true;
    a.outAt = 33.5;
    a.lapTimes = [12.3];
    const b = mk().racers[0];
    unpackRacer(packRacer(a), b);
    expect([b.balloons, b.pops, b.out, b.outAt, b.lapTimes]).toEqual([1, 4, true, 33.5, [12.3]]);
  });

  it('the host switches the room to battle, an arena is chosen, and the battle runs to results', () => {
    const m = new RoomManager();
    const a = new Fake();
    const b = new Fake();
    const hello = (pid: string, name: string) => ({ pid, name, look: DEFAULT_LOOK, assist: true, v: PROTOCOL });
    m.message(a, { t: 'create', ...hello('player-aaaa', 'Ana') });
    const code = a.last('room')!.code;
    m.message(b, { t: 'join', code, ...hello('player-bbbb', 'Ben') });
    m.message(a, { t: 'settings', settings: { mode: 'battle' } });
    expect(a.last('room')!.settings.mode).toBe('battle');
    expect(ARENAS.some((x) => x.id === a.last('room')!.settings.course)).toBe(true);
    // A race course can't be picked for a battle, and an arena can.
    m.message(a, { t: 'settings', settings: { course: COURSES[2].id } });
    expect(ARENAS.some((x) => x.id === a.last('room')!.settings.course)).toBe(true);
    m.message(a, { t: 'settings', settings: { course: ARENAS[2].id } });
    expect(a.last('room')!.settings.course).toBe(ARENAS[2].id);
    m.message(a, { t: 'start' });
    for (const c of [a, b]) m.message(c, { t: 'loaded' });
    const start = b.last('start')!;
    expect(start.battle).toBe(true);
    expect(start.course).toBe(ARENAS[2].id);
    for (let t = 0; t < 170 && !b.last('results'); t += 1 / 30) m.advance(1 / 30);
    expect(b.last('results')).toBeTruthy();
    const evs = b.inbox.flatMap((x) => (x.t === 'snap' ? x.ev.map(([, ty]) => ty) : []));
    expect(evs).toContain('pop');
    // Switching back to racing puts a real course back.
    m.message(a, { t: 'lobby' });
    m.message(a, { t: 'settings', settings: { mode: 'race' } });
    expect(COURSES.some((x) => x.id === a.last('room')!.settings.course)).toBe(true);
  });
});
