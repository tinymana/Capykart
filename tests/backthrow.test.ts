import { describe, expect, it } from 'vitest';
import { CPU_ROSTER } from '../src/game/ai';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { COURSES } from '../src/game/courses';
import { Race } from '../src/game/race';
import { Track } from '../src/game/track';

function setup() {
  const race = new Race(new Track(COURSES[0]), [{ name: 'Me', look: DEFAULT_LOOK, cpu: null }, ...CPU_ROSTER.slice(0, 2).map((cpu) => ({ name: cpu.name, look: DEFAULT_LOOK, cpu }))], {
    laps: 3, difficulty: 'normal', attract: false, assist: false, autoRecover: true, seed: 2, items: true,
  });
  const go = { steer: 0, throttle: 1, brake: 0, drift: false };
  for (let i = 0; i < 120 * 8; i++) race.step(1 / 120, go);
  const me = race.racers[0];
  me.items.item = 'orange';
  me.items.uses = 1;
  me.items.roulette = 0;
  me.items.itemHeld = false;
  race.pu!.objects.length = 0;
  return { race, me, go };
}

describe('throwing items backwards', () => {
  it('an orange goes forward normally', () => {
    const { race, me, go } = setup();
    race.step(1 / 120, { ...go, item: true });
    const o = race.pu!.objects.find((x) => x.owner === me.id)!;
    expect(o.vs).toBeGreaterThan(0);
  });

  it('holding back (or brake) throws it behind, flying backwards down the track', () => {
    for (const aim of [{ back: true }, { brake: 1 }]) {
      const { race, me, go } = setup();
      race.step(1 / 120, { ...go, ...aim, item: true });
      const o = race.pu!.objects.find((x) => x.owner === me.id)!;
      expect(o.vs).toBeLessThan(0);
      let gap = o.s - me.kart.s;
      if (gap > race.track.length / 2) gap -= race.track.length;
      expect(gap).toBeLessThan(0);
    }
  });

  it('bamboo and coconuts can go backwards too', () => {
    for (const item of ['bamboo', 'coconut'] as const) {
      const { race, me, go } = setup();
      me.items.item = item;
      race.step(1 / 120, { ...go, back: true, item: true });
      expect(race.pu!.objects.find((x) => x.owner === me.id)!.vs).toBeLessThan(0);
    }
  });
});
