import { describe, expect, it } from 'vitest';
import { CPU_ROSTER } from '../src/game/ai';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { ARENAS, COURSES, courseFor, mirrorOf } from '../src/game/courses';
import { COIN_MAX, placeCoins } from '../src/game/items';
import { courseKey, MIRROR, Race } from '../src/game/race';
import { Track } from '../src/game/track';
import { DEFAULT_LOOK as LOOK } from '../src/game/cosmetics';
import { packRacer, unpackRacer, PROTOCOL, type S2C } from '../src/net/protocol';
import { parseKey } from '../server/records';
import { RoomManager, trackFor, type Conn } from '../server/rooms';
import { applyRace, newProfile } from '../src/game/profile';

const NONE = { steer: 0, throttle: 0, brake: 0, drift: false };

describe('mirror mode', () => {
  it('flips every course left-to-right and keys its records separately', () => {
    for (const def of COURSES) {
      const m = mirrorOf(def);
      expect(m.mirror).toBe(true);
      expect(m.id).toBe(def.id);
      m.points.forEach((p, i) => expect(p.x).toBe(-def.points[i].x));
      const a = new Track(def);
      const b = new Track(m);
      expect(b.length).toBeCloseTo(a.length, 3);
    }
    expect(courseFor('banana-bay', MIRROR).mirror).toBe(true);
    expect(courseFor('banana-bay', 150).mirror).toBeUndefined();
    expect(courseFor(ARENAS[0].id, MIRROR).mirror).toBeUndefined();
    expect(courseKey('banana-bay', MIRROR)).toBe('banana-bay@mirror');
    expect(parseKey('banana-bay@mirror')).toEqual({ course: 'banana-bay', cc: 200 });
    expect(parseKey('banana-bay@200')).toBeNull();
    expect(parseKey(`${ARENAS[0].id}@mirror`)).toBeNull();
    expect(trackFor('banana-bay', MIRROR)).not.toBe(trackFor('banana-bay', 150));
    expect(trackFor('banana-bay', MIRROR).def.mirror).toBe(true);
  });

  for (const def of COURSES.filter((_, i) => i % 4 === 1)) {
    it(`${def.name} (mirror): CPUs finish cleanly`, () => {
      const race = new Race(new Track(mirrorOf(def)), CPU_ROSTER.slice(0, 4).map((cpu) => ({ name: cpu.name, look: DEFAULT_LOOK, cpu })), {
        laps: 1, difficulty: 'hard', attract: false, assist: false, autoRecover: true, seed: 3, items: true, cc: MIRROR,
      });
      let respawns = 0;
      for (let i = 0; i < 120 * 200 && race.phase !== 'done'; i++) {
        race.step(1 / 120, NONE);
        respawns += race.events.filter((e) => e.type === 'respawn').length;
      }
      expect(race.phase).toBe('done');
      expect(respawns).toBeLessThan(5);
    });
  }
});

describe('track coins', () => {
  it('places up to 30 coins on courses, none in arenas, Time Trials or battles', () => {
    for (const def of COURSES) {
      const c = placeCoins(new Track(def));
      expect(c.length).toBeGreaterThan(0);
      expect(c.length).toBeLessThanOrEqual(30);
    }
    expect(placeCoins(new Track(ARENAS[0]))).toHaveLength(0);
    const opts = { laps: 1, difficulty: 'normal' as const, attract: false, assist: false, autoRecover: true, seed: 1 };
    const me = [{ name: 'Me', look: DEFAULT_LOOK, cpu: null }];
    expect(new Race(new Track(COURSES[0]), me, { ...opts, timeTrial: true }).coins).toHaveLength(0);
    expect(new Race(new Track(COURSES[0]), me, opts).coins.length).toBeGreaterThan(0);
  });

  it('CPUs collect coins (capped at 10), go faster with them, and drop two when hit', () => {
    const race = new Race(new Track(COURSES[2]), CPU_ROSTER.slice(0, 6).map((cpu) => ({ name: cpu.name, look: DEFAULT_LOOK, cpu })), {
      laps: 2, difficulty: 'hard', attract: false, assist: false, autoRecover: true, seed: 9, items: false,
    });
    let got = 0;
    for (let i = 0; i < 120 * 120 && race.phase !== 'done'; i++) {
      race.step(1 / 120, NONE);
      got += race.events.filter((e) => e.type === 'coin').length;
      for (const r of race.racers) expect(r.kart.coins).toBeLessThanOrEqual(COIN_MAX);
    }
    expect(got).toBeGreaterThan(5);
    const r = race.racers.find((x) => x.kart.coins >= 2) ?? race.racers[0];
    r.kart.coins = 5;
    race.events.length = 0;
    race.events.push({ racer: r.id, type: 'hit' });
    (race as unknown as { stepCoins(dt: number, racing: boolean): void }).stepCoins(0, false);
    expect(r.kart.coins).toBe(3);
  });

  it('coins ride in the packed racer and pay Capy Coins', () => {
    const race = new Race(new Track(COURSES[0]), [{ name: 'Me', look: LOOK, cpu: null }], { laps: 1, difficulty: 'normal', attract: false, assist: false, autoRecover: true, seed: 1 });
    const r = race.racers[0];
    r.kart.coins = 7;
    const copy = new Race(new Track(COURSES[0]), [{ name: 'Me', look: LOOK, cpu: null }], { laps: 1, difficulty: 'normal', attract: false, assist: false, autoRecover: true, seed: 1 }).racers[0];
    unpackRacer(packRacer(r), copy);
    expect(copy.kart.coins).toBe(7);
    const p = newProfile();
    const rw = applyRace(p, { track: 'x', place: 3, field: 8, online: false, clean: false, bestLap: 0, tier3: 0, tricks: 0, chills: 0, items: 0, hitsLanded: 0, coins: 12 });
    expect(rw.lines.find((l) => l.label.startsWith('Track coins'))?.coins).toBe(24);
  });
});

class Fake implements Conn {
  inbox: S2C[] = [];
  send(m: S2C) {
    this.inbox.push(m);
  }
  close() {}
}

describe('online emotes, mirror and coins', () => {
  it('relays emotes to everyone (rate-limited) and syncs coins; Mirror rooms race the flipped course', () => {
    const m = new RoomManager();
    const a = new Fake();
    const hello = (pid: string, name: string) => ({ pid, name, look: DEFAULT_LOOK, assist: true, v: PROTOCOL });
    m.message(a, { t: 'create', ...hello('player-aaaa', 'Ana') });
    const code = (a.inbox.find((x) => x.t === 'room') as Extract<S2C, { t: 'room' }>).code;
    const b = new Fake();
    m.message(b, { t: 'join', code, ...hello('player-bbbb', 'Ben') });
    m.message(a, { t: 'settings', settings: { cc: 200, laps: 1 } });
    m.message(a, { t: 'start' });
    for (const c of [a, b]) m.message(c, { t: 'loaded' });
    const start = b.inbox.find((x) => x.t === 'start') as Extract<S2C, { t: 'start' }>;
    expect(start.cc).toBe(200);
    for (let t = 0; t < 6; t += 1 / 60) m.advance(1 / 60);
    m.message(a, { t: 'emote', e: 1 });
    m.message(a, { t: 'emote', e: 2 }); // too soon: dropped
    m.message(a, { t: 'emote', e: 9 }); // not an emote
    for (let t = 0; t < 0.5; t += 1 / 60) m.advance(1 / 60);
    const emotes = b.inbox.flatMap((x) => (x.t === 'snap' ? x.ev.filter(([, ty]) => ty.startsWith('emote:')) : []));
    const ia = start.entrants.findIndex((e) => e.pid === 'player-aaaa');
    expect(emotes).toEqual([[ia, 'emote:1']]);
    const snap = [...b.inbox].reverse().find((x) => x.t === 'snap') as Extract<S2C, { t: 'snap' }>;
    expect(typeof snap.c).toBe('number');
  });
});

describe('music', () => {
  it('every cup, Battle and Time Trials has its own theme, and every file ships', async () => {
    const { existsSync } = await import('node:fs');
    const { MUSIC_FILES, musicPool } = await import('../src/audio/music');
    const { CUPS } = await import('../src/game/courses');
    for (const f of MUSIC_FILES) expect(existsSync(`public/${f}`), f).toBe(true);
    for (const cup of CUPS) expect(musicPool('race', cup)[0]).not.toMatch(/race-\d/);
    expect(musicPool('race', 'battle')).toHaveLength(2);
    expect(musicPool('race', 'timetrial')).toEqual(['music/timetrial.mp3']);
    expect(musicPool('race')).toHaveLength(3);
  });
});

describe('announcer', () => {
  it('every scripted line has its clip, and takes group by line', async () => {
    const { existsSync } = await import('node:fs');
    const { VOICE_CLIPS, voiceTakes } = await import('../src/audio/sound');
    expect(VOICE_CLIPS).toHaveLength(78);
    for (const c of VOICE_CLIPS) expect(existsSync(`public/voice/${c}.mp3`), c).toBe(true);
    expect(voiceTakes('go')).toEqual(['go_1', 'go_2']);
    expect(voiceTakes('gotcha')).toHaveLength(3);
    expect(voiceTakes('finish_2nd')).toEqual(['finish_2nd']);
    const { COURSES, ARENAS } = await import('../src/game/courses');
    for (const c of [...COURSES, ...ARENAS]) expect(voiceTakes(`course_${c.id.replace(/-/g, '_')}`), c.id).toHaveLength(1);
  });
});
