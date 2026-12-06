import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { COURSES } from '../src/game/courses';
import { hazardHits, hazardState } from '../src/game/hazards';
import { RESCUE_TIME, respawn } from '../src/game/kart';
import { Race } from '../src/game/race';
import { Track } from '../src/game/track';

describe('hazards', () => {
  it('every course has themed hazards that switch on and off on a beat', () => {
    for (const def of COURSES) {
      const t = new Track(def);
      expect(t.hazards.length, def.id).toBeGreaterThanOrEqual(2);
      for (const h of t.hazards) {
        let on = 0;
        for (let c = 0; c < 30; c += 0.05) if (hazardState(h, c).active) on++;
        expect(on).toBeGreaterThan(0);
        if (h.kind !== 'roller') expect(on).toBeLessThan(600 * 0.5);
      }
    }
  });

  it('a hazard spins out a kart that drives into it, and a kart in the air sails over a roller', () => {
    const t = new Track(COURSES.find((c) => c.theme === 'snow')!);
    const h = t.hazards.find((x) => x.kind === 'roller')!;
    let hitClock = -1;
    for (let c = 0; c < 20 && hitClock < 0; c += 0.01) if (hazardHits(h, c, h.s, 0, false, t.length)) hitClock = c;
    expect(hitClock).toBeGreaterThanOrEqual(0);
    expect(hazardHits(h, hitClock, h.s, 0, true, t.length)).toBe(false);
  });
});

describe('Rescue Pelican', () => {
  it('a respawned kart waits in the beak, then drives on', () => {
    const t = new Track(COURSES[0]);
    const race = new Race(t, [{ name: 'Me', look: DEFAULT_LOOK, cpu: null }], { laps: 3, difficulty: 'normal', attract: false, assist: false, autoRecover: true, seed: 1, items: false });
    for (let i = 0; i < 120 * 6; i++) race.step(1 / 120, { steer: 0, throttle: 1, brake: 0, drift: false });
    const k = race.racers[0].kart;
    respawn(k, t);
    expect(k.rescue).toBe(RESCUE_TIME);
    const x0 = k.x;
    for (let i = 0; i < 120; i++) race.step(1 / 120, { steer: 0, throttle: 1, brake: 0, drift: false });
    expect(k.x).toBe(x0);
    for (let i = 0; i < 120 * 2; i++) race.step(1 / 120, { steer: 0, throttle: 1, brake: 0, drift: false });
    expect(k.rescue).toBe(0);
    expect(Math.abs(k.speed)).toBeGreaterThan(3);
  });
});

describe('shortcuts', () => {
  const withShortcut = COURSES.filter((d) => new Track(d).shortcut);
  it('most courses have one', () => expect(withShortcut.length).toBeGreaterThanOrEqual(12));
  for (const def of withShortcut) {
    it(`${def.name}: driving the shortcut skips ahead, with no fence in the way`, () => {
      const t = new Track(def);
      const sc = t.shortcut!;
      const race = new Race(t, [{ name: 'Me', look: DEFAULT_LOOK, cpu: null }], { laps: 3, difficulty: 'normal', attract: false, assist: false, autoRecover: false, seed: 1, items: false });
      for (let i = 0; i < 120 * 4; i++) race.step(1 / 120, { steer: 0, throttle: 0, brake: 0, drift: false });
      const me = race.racers[0];
      const k = me.kart;
      // Put the kart on the road just before the shortcut's mouth, aimed down the path.
      const a = t.at(sc.sa - 6);
      const o = sc.side * (a.w / 2 - 1);
      k.x = a.x + a.rx * o;
      k.z = a.z + a.rz * o;
      k.y = a.y;
      k.si = t.project(k.x, k.z).i;
      k.s = a.s;
      me.dist = a.s;
      me.cp = Math.ceil(a.s / (t.length / 8));
      k.speed = 20;
      let walls = 0;
      const target = (x: number, z: number) => {
        let dh = Math.atan2(z - k.z, x - k.x) - k.h;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        return Math.max(-1, Math.min(1, dh * 2.4));
      };
      k.h = Math.atan2(sc.az - k.z, sc.ax - k.x);
      const dist0 = me.dist;
      let phase = 0;
      for (let i = 0; i < 120 * 20; i++) {
        const b = t.at(sc.sb + 15);
        const tx = phase === 0 ? sc.ax : phase === 1 ? sc.bx : b.x;
        const tz = phase === 0 ? sc.az : phase === 1 ? sc.bz : b.z;
        if (phase < 2 && Math.hypot(tx - k.x, tz - k.z) < 3) phase++;
        race.step(1 / 120, { steer: target(tx, tz), throttle: 1, brake: 0, drift: false });
        walls += race.events.filter((e) => e.type === 'wall').length;
        if (phase === 2 && Math.hypot(b.x - k.x, b.z - k.z) < 4) break;
      }
      expect(phase, 'reached the far end').toBe(2);
      expect(walls).toBe(0);
      // Progress counts the road it skipped.
      expect(me.dist - dist0).toBeGreaterThan(sc.roadLen);
    });
  }
});
