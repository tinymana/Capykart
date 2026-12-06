import { describe, expect, it } from 'vitest';
import { CPU_ROSTER } from '../src/game/ai';
import { ITEM_IDS, rollItem } from '../src/game/items';
import type { KartInput } from '../src/game/kart';
import { Race, type Entrant, type RacerLook } from '../src/game/race';
import { Track } from '../src/game/track';
import { packObject, packRacer, unpackObject, unpackRacer } from '../src/net/protocol';
import { COCONUT_COAST } from '../src/game/tracks';

const track = new Track(COCONUT_COAST);
const look: RacerLook = { kart: '#f33', trim: '#fff', fur: '#a0673f', hat: 'none', hatColor: '#000', glasses: 'none', shirt: '#f33' };
const dt = 1 / 120;
const idle: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false };

/** Two humans, no CPUs, already racing. */
function duel() {
  const entrants: Entrant[] = [{ name: 'A', look, cpu: null }, { name: 'B', look, cpu: null }];
  const race = new Race(track, entrants, { laps: 3, difficulty: 'normal', attract: false, assist: false, autoRecover: true, seed: 1 });
  race.clock = 0;
  race.step(dt, idle);
  return race;
}

function place(race: Race, i: number, s: number, d = 0) {
  const k = race.racers[i].kart;
  const smp = track.at(s);
  Object.assign(k, { x: smp.x + smp.rx * d, z: smp.z + smp.rz * d, y: smp.y, h: Math.atan2(smp.tz, smp.tx), si: -1, s, d, speed: 0 });
}

describe('items', () => {
  it('weights items by position: no comeback items for the leader, no drops for last place', () => {
    let seed = 3;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const lead = new Set(Array.from({ length: 3000 }, () => rollItem(1, 8, rand)));
    const last = new Set(Array.from({ length: 3000 }, () => rollItem(8, 8, rand)));
    for (const id of ['golden', 'stampede', 'pelican', 'sleepy']) expect(lead.has(id as never)).toBe(false);
    for (const id of ['slick', 'bananas']) expect(last.has(id as never)).toBe(false);
    const all = new Set(Array.from({ length: 6000 }, (_, i) => rollItem((i % 8) + 1, 8, rand)));
    expect(all.size).toBe(ITEM_IDS.length);
  });

  it('a box gives an item after the roulette, then respawns', () => {
    const race = duel();
    const box = race.pu!.boxes[0];
    place(race, 0, box.s, box.d);
    race.step(dt, idle);
    const st = race.racers[0].items;
    expect(st.roulette).toBeGreaterThan(0);
    expect(box.respawn).toBeGreaterThan(0);
    place(race, 0, box.s + 60);
    for (let i = 0; i < 140; i++) race.step(dt, idle);
    expect(st.item).not.toBeNull();
    for (let i = 0; i < 400; i++) race.step(dt, idle);
    expect(box.respawn).toBe(0);
  });

  it('an Orange Bomb rolls ahead and spins out the kart in front', () => {
    const race = duel();
    place(race, 0, 100);
    place(race, 1, 125);
    race.racers[0].items.item = 'orange';
    race.racers[0].items.uses = 1;
    let spun = false;
    for (let i = 0; i < 240 && !spun; i++) {
      race.step(dt, (r) => (r.id === 0 && i < 3 ? { ...idle, item: true } : idle));
      spun = race.racers[1].kart.spin > 0;
    }
    expect(spun).toBe(true);
    expect(race.racers[0].items.item).toBeNull();
  });

  it('the Hot Spring Shield blocks hits; the duck takes exactly one', () => {
    const race = duel();
    const b = race.racers[1];
    b.items.bubble = 5;
    expect(race.pu!.hit(b, 0, 'test')).toBe(false);
    b.items.bubble = 0;
    b.items.duck = 10;
    expect(race.pu!.hit(b, 0, 'test')).toBe(false);
    expect(b.items.duck).toBe(0);
    expect(race.pu!.hit(b, 0, 'test')).toBe(true);
    expect(b.kart.spin).toBeGreaterThan(0);
  });

  it('a full Chill meter starts Chill Mode: faster and immune', () => {
    const race = duel();
    const a = race.racers[0];
    a.items.chill = 1;
    race.step(dt, (r) => (r.id === 0 ? { ...idle, chill: true } : idle));
    expect(a.kart.chillTime).toBeGreaterThan(4.9);
    expect(a.items.chill).toBe(0);
    expect(race.pu!.hit(a, 1, 'test')).toBe(false);
  });

  it('drifting and boosting fill the Chill meter; walls and hits drain it', () => {
    const race = duel();
    const a = race.racers[0];
    race.events.push({ racer: 0, type: 'boost3' }, { racer: 0, type: 'trick-boost' });
    race.pu!.step(dt, true);
    expect(a.items.chill).toBeGreaterThan(0.2);
    race.pu!.hit(a, 1, 'test');
    expect(a.items.chill).toBeLessThan(0.05);
  });

  it('CPUs pick up and use items through a whole race, and it still finishes cleanly', () => {
    const entrants: Entrant[] = CPU_ROSTER.slice(0, 7).map((cpu) => ({ name: cpu.name, look, cpu }));
    const race = new Race(track, entrants, { laps: 3, difficulty: 'hard', attract: false, assist: false, autoRecover: true, seed: 11 });
    const used = new Set<string>();
    let hits = 0;
    let chills = 0;
    for (let i = 0; i < 120 * 400 && race.phase !== 'done'; i++) {
      race.step(dt, idle);
      for (const e of race.events) {
        if (e.type.startsWith('use:')) used.add(e.type.slice(4));
        if (e.type === 'hit') hits++;
        if (e.type === 'chill') chills++;
      }
    }
    expect(race.phase).toBe('done');
    expect(used.size).toBeGreaterThanOrEqual(6);
    expect(hits).toBeGreaterThan(3);
    expect(chills).toBeGreaterThan(0);
    for (const r of race.racers) expect(r.lapTimes.length).toBe(3);
  });

  it('items, Chill and projectiles survive the trip over the network', () => {
    const race = duel();
    const a = race.racers[0];
    Object.assign(a.items, { item: 'bananas', uses: 2, roulette: 0, chill: 0.6, duck: 3, bubble: 0, stampede: 1.5 });
    a.kart.chillTime = 2.5;
    a.kart.spin = 0.4;
    a.lapTimes = [40.1];
    const b = race.racers[1];
    unpackRacer(packRacer(a), b);
    expect(b.items).toMatchObject({ item: 'bananas', uses: 2, chill: 0.6, duck: 3, stampede: 1.5 });
    expect(b.kart.chillTime).toBe(2.5);
    expect(b.kart.spin).toBe(0.4);
    expect(b.lapTimes).toEqual([40.1]);
    const o = { id: 7, type: 'coconut' as const, s: 120.5, d: -2, x: 0, y: 0, z: 0, vs: 32, vd: 9, life: 4, owner: 0, target: -1, arm: 0 };
    expect(unpackObject(packObject(o))).toMatchObject({ id: 7, type: 'coconut', s: 120.5, d: -2, vs: 32, vd: 9, owner: 0 });
  });
});
