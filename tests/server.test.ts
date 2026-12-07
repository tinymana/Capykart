import { describe, expect, it } from 'vitest';
import type { S2C } from '../src/net/protocol';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { FIELD, PROTOCOL } from '../src/net/protocol';
import { Track } from '../src/game/track';
import { COCONUT_COAST } from '../src/game/tracks';
import { RoomManager, type Conn } from '../server/rooms';

class Fake implements Conn {
  inbox: S2C[] = [];
  closed = false;
  send(m: S2C) {
    this.inbox.push(m);
  }
  close() {
    this.closed = true;
  }
  last<T extends S2C['t']>(t: T): Extract<S2C, { t: T }> | undefined {
    for (let i = this.inbox.length - 1; i >= 0; i--) if (this.inbox[i].t === t) return this.inbox[i] as Extract<S2C, { t: T }>;
    return undefined;
  }
}

const hello = (pid: string, name: string) => ({ pid, name, look: DEFAULT_LOOK, assist: true, v: PROTOCOL });

function setup() {
  const m = new RoomManager();
  const a = new Fake();
  m.message(a, { t: 'create', ...hello('player-aaaa', 'Ana') });
  const code = a.last('room')!.code;
  const b = new Fake();
  m.message(b, { t: 'join', code, ...hello('player-bbbb', 'Ben') });
  return { m, a, b, code };
}

/** Drive a human along the centre line from their own snapshot (a stand-in for a real client). */
const track = new Track(COCONUT_COAST);
function steerFrom(conn: Fake, me: number) {
  const snap = conn.last('snap');
  if (!snap) return { s: 0, th: 1, br: 0, d: false };
  const k = snap.r[me];
  const [x, z, h, s, speed] = [k[FIELD.x], k[FIELD.z], k[FIELD.h], k[FIELD.s], k[FIELD.speed]];
  const a = track.at(s + Math.max(8, speed * 0.6));
  let dh = Math.atan2(a.z - z, a.x - x) - h;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  return { s: Math.max(-1, Math.min(1, dh * 2.5)), th: 1, br: 0, d: false };
}

describe('rooms', () => {
  it('creates a room with a 4-letter code and lets a friend join it', () => {
    const { a, b, code } = setup();
    expect(code).toMatch(/^[A-HJKMNP-Z]{4}$/);
    const room = a.last('room')!;
    expect(room.players.map((p) => p.name)).toEqual(['Ana', 'Ben']);
    expect(room.players[0].host).toBe(true);
    expect(b.last('room')!.you).toBe('player-bbbb');
  });

  it('rejects unknown codes, old clients and a ninth racer', () => {
    const { m, code } = setup();
    const x = new Fake();
    m.message(x, { t: 'join', code: 'ZZZZ', ...hello('player-xxxx', 'X') });
    expect(x.last('error')!.code).toBe('no-room');
    m.message(x, { t: 'join', code, pid: 'player-xxxx', name: 'X', look: DEFAULT_LOOK, assist: true, v: 0 });
    expect(x.last('error')!.code).toBe('version');
    for (let i = 0; i < 6; i++) m.message(new Fake(), { t: 'join', code, ...hello(`player-${i}${i}${i}${i}`, `P${i}`) });
    const late = new Fake();
    m.message(late, { t: 'join', code, ...hello('player-late', 'Late') });
    expect(late.last('error')!.code).toBe('full');
  });

  it('only the host can change settings and start; names are cleaned', () => {
    const { m, a, b } = setup();
    m.message(b, { t: 'settings', settings: { laps: 1 } });
    expect(a.last('room')!.settings.laps).toBe(3);
    m.message(a, { t: 'settings', settings: { laps: 1, cpuFill: false, difficulty: 'easy' } });
    expect(a.last('room')!.settings).toMatchObject({ course: 'coconut-coast', cc: 100, laps: 1, cpuFill: false, difficulty: 'easy', items: true });
    m.message(b, { t: 'start' });
    expect(a.last('start')).toBeUndefined();
    const c = new Fake();
    m.message(c, { t: 'join', code: a.last('room')!.code, ...hello('player-cccc', '<b>Bad\u0007Name</b> that is far too long') });
    expect(c.last('room')!.players[2].name).toBe('bBadName/b that ');
  });

  it('runs a full server-authoritative race with CPU fill and sends validated results', () => {
    const { m, a, b } = setup();
    m.message(a, { t: 'settings', settings: { laps: 1 } });
    m.message(a, { t: 'start' });
    for (const c of [a, b]) m.message(c, { t: 'loaded' });
    const start = b.last('start')!;
    expect(start.entrants).toHaveLength(8);
    expect(start.entrants.filter((e) => e.pid).map((e) => e.name)).toEqual(['Ana', 'Ben']);
    const ia = start.entrants.findIndex((e) => e.pid === 'player-aaaa');
    const ib = start.entrants.findIndex((e) => e.pid === 'player-bbbb');
    let seq = 0;
    for (let t = 0; t < 200 && !a.last('results'); t += 1 / 60) {
      if (Math.round(t * 60) % 2 === 0) {
        seq++;
        m.message(a, { t: 'input', seq, ...steerFrom(a, ia) });
        m.message(b, { t: 'input', seq, ...steerFrom(b, ib) });
      }
      m.advance(1 / 60);
    }
    const res = a.last('results');
    expect(res).toBeDefined();
    expect(res!.rows.map((r) => r.place).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(a.last('room')!.state).toBe('results');
    const snap = a.last('snap')!;
    expect(snap.r).toHaveLength(8);
    expect(snap.ack).toBeGreaterThan(0);
    expect(typeof snap.b).toBe('number');
    expect(Array.isArray(snap.o)).toBe(true);
    // CPUs used items during the race, and clients were told.
    expect(a.inbox.some((m) => m.t === 'snap' && m.ev.some(([, t]) => t.startsWith('use:')))).toBe(true);
  });

  it('keeps a dropped player\'s seat, drives their kart with a CPU, and hands it back on reconnect', () => {
    const { m, a, b, code } = setup();
    m.message(a, { t: 'start' });
    for (const c of [a, b]) m.message(c, { t: 'loaded' });
    for (let i = 0; i < 60 * 6; i++) m.advance(1 / 60);
    m.disconnect(b);
    expect(a.last('room')!.players[1].connected).toBe(false);
    const room = m.rooms.get(code)!;
    const ib = room.entrants.findIndex((e) => e.pid === 'player-bbbb');
    expect(room.race!.racers[ib].ai).not.toBeNull();
    for (let i = 0; i < 60 * 3; i++) m.advance(1 / 60);
    const b2 = new Fake();
    m.message(b2, { t: 'join', code, ...hello('player-bbbb', 'Ben') });
    expect(b2.last('start')).toBeDefined();
    m.message(b2, { t: 'loaded' });
    expect(room.race!.racers[ib].ai).toBeNull();
    // Its input counter starts again from 1 and must not be mistaken for stale input.
    m.message(b2, { t: 'input', seq: 1, s: 0.5, th: 1, br: 0, d: false });
    expect(room.players.find((p) => p.pid === 'player-bbbb')!.input.throttle).toBe(1);
    m.advance(0.1);
    expect(b2.last('snap')).toBeDefined();
  });

  it('hands the host role over when the host leaves the lobby', () => {
    const { m, a, b } = setup();
    m.message(a, { t: 'leave' });
    const room = b.last('room')!;
    expect(room.players.map((p) => p.name)).toEqual(['Ben']);
    expect(room.players[0].host).toBe(true);
  });

  it('ignores stale, replayed and malformed input', () => {
    const { m, a, b, code } = setup();
    m.message(a, { t: 'start' });
    for (const c of [a, b]) m.message(c, { t: 'loaded' });
    const room = m.rooms.get(code)!;
    m.message(a, { t: 'input', seq: 5, s: 9, th: 'x' as unknown as number, br: -3, d: true });
    const p = room.players[0];
    expect(p.input).toEqual({ steer: 1, throttle: 0, brake: 0, drift: true, item: false, chill: false, back: false });
    m.message(a, { t: 'input', seq: 4, s: -1, th: 1, br: 0, d: false });
    expect(p.input.steer).toBe(1);
    m.message(a, 'not json at all');
    m.message(a, { nope: true });
  });

  it('closes empty rooms', () => {
    const { m, a, b, code } = setup();
    m.disconnect(a);
    m.disconnect(b);
    for (let i = 0; i < 125; i++) m.advance(1);
    expect(m.rooms.has(code)).toBe(false);
  });
});

describe('course choice and world records', () => {
  it('the host picks the course; the start message names it', async () => {
    const { m, a, b } = setup();
    m.message(a, { t: 'settings', settings: { course: 'capy-castle' } });
    expect(a.last('room')!.settings.course).toBe('capy-castle');
    m.message(a, { t: 'settings', settings: { course: 'not-a-course' } });
    expect(a.last('room')!.settings.course).toBe('capy-castle');
    m.message(b, { t: 'settings', settings: { course: 'cloud-nine' } });
    expect(a.last('room')!.settings.course).toBe('capy-castle');
    m.message(a, { t: 'start' });
    for (const c of [a, b]) m.message(c, { t: 'loaded' });
    expect(b.last('start')!.course).toBe('capy-castle');
  });

  it('keeps the fastest lap and race per course and rejects impossible times', async () => {
    const { RecordService, MemoryRecords, minLap } = await import('../server/records');
    const store = new MemoryRecords();
    const rs = new RecordService(store, () => 1000);
    const floor = minLap('banana-bay');
    expect(floor).toBeGreaterThan(20);
    expect(await rs.submit({ course: 'banana-bay', name: 'Ana', lap: floor - 1, race: 0, laps: 3 }, false, 'x')).toEqual({ error: 'bad' });
    expect(await rs.submit({ course: 'nope', name: 'Ana', lap: 50, laps: 3 }, false, 'x')).toEqual({ error: 'bad' });
    const first = await rs.submit({ course: 'banana-bay', name: 'Ana', lap: 50, race: 160, laps: 3 }, false, 'x');
    expect(first).toMatchObject({ lap: true, race: true });
    const slower = await rs.submit({ course: 'banana-bay', name: 'Ben', lap: 51, race: 155, laps: 3 }, false, 'x');
    expect(slower).toMatchObject({ lap: false, race: true });
    // A 5-lap race never counts as a 3-lap record.
    expect(await rs.submit({ course: 'banana-bay', name: 'Cy', lap: 49, race: 100, laps: 5 }, true)).toMatchObject({ lap: true, race: false });
    const book = await rs.all();
    expect(book['banana-bay'].lap).toMatchObject({ name: 'Cy', time: 49 });
    expect(book['banana-bay'].race).toMatchObject({ name: 'Ben', time: 155 });
    expect((await store.all()).length).toBe(2);
    // Rate limit per address for solo submissions.
    for (let i = 0; i < 20; i++) await rs.submit({ course: 'banana-bay', name: 'Spam', lap: 60, laps: 3 }, false, 'spam');
    expect(await rs.submit({ course: 'banana-bay', name: 'Spam', lap: 60, laps: 3 }, false, 'spam')).toEqual({ error: 'busy' });
  });
});

describe('countdown waits for slow devices', () => {
  it('holds the countdown until everyone has loaded the course (or 10 seconds pass)', () => {
    const { m, a, b, code } = setup();
    m.message(a, { t: 'start' });
    const room = m.rooms.get(code)!;
    for (let i = 0; i < 60 * 3; i++) m.advance(1 / 60);
    expect(room.race!.clock).toBeLessThan(-3);
    m.message(a, { t: 'loaded' });
    for (let i = 0; i < 60; i++) m.advance(1 / 60);
    expect(room.race!.clock).toBeLessThan(-3);
    m.message(b, { t: 'loaded' });
    for (let i = 0; i < 60; i++) m.advance(1 / 60);
    expect(room.race!.clock).toBeGreaterThan(-3);
    // A device that never reports in only holds things up for 10 seconds.
    const s2 = setup();
    s2.m.message(s2.a, { t: 'start' });
    for (let i = 0; i < 60 * 12; i++) s2.m.advance(1 / 60);
    expect(s2.m.rooms.get(s2.code)!.race!.clock).toBeGreaterThan(-3);
  });
});
