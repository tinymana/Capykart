import { CPU_ROSTER, CpuDriver, DIFFICULTIES } from '../src/game/ai';
import type { KartInput } from '../src/game/kart';
import { sanitizeLook, type RacerLook } from '../src/game/cosmetics';
import { cpuLook } from '../src/game/looks';
import { Race, type Entrant, type Racer } from '../src/game/race';
import { Track } from '../src/game/track';
import { ARENAS, COURSE_BY_ID, COURSES, courseFor } from '../src/game/courses';
import { isWeatherPick, rollWeather } from '../src/game/weather';
import {
  cleanName, CODE_ALPHABET, CODE_LENGTH, MAX_PLAYERS, packBoxes, packObject, packRacer, PROTOCOL, SNAP_HZ,
  type C2S, type EntrantInfo, type LobbyPlayer, type RoomSettings, type RoomState, type S2C,
} from '../src/net/protocol';

/**
 * Rooms and the authoritative race. Transport-agnostic: index.ts plugs in WebSockets, the tests
 * plug in fake connections and drive time by hand.
 */

export interface Conn {
  send(m: S2C): void;
  close(): void;
}

interface Player {
  pid: string;
  name: string;
  look: RacerLook;
  assist: boolean;
  ready: boolean;
  conn: Conn | null;
  joinedAt: number;
  input: KartInput;
  lastSeq: number;
  inputsThisSecond: number;
  /** Seconds since disconnect (for host hand-over and room cleanup). */
  goneFor: number;
  /** Has built the course for this race (the countdown waits for everyone). */
  loaded?: boolean;
  lastEmote?: number;
}

/** Longest the countdown waits for a slow device to finish loading the course. */
const LOAD_WAIT = 10;

const STEP = 1 / 120;
const SNAP_EVERY = 1 / SNAP_HZ;
const ROOM_IDLE_LIMIT = 120;
const RESULTS_BACK_TO_LOBBY = 30;
const HOST_HANDOVER = 8;
const MAX_ROOMS = 300;

const TRACKS = new Map<string, Track>();
/** Tracks are built once per course and shared by every room racing it. */
export function trackFor(id: string, cc?: number): Track {
  const def = courseFor(COURSE_BY_ID[id] ? id : COURSES[0].id, cc);
  const key = `${def.id}${def.mirror ? '@mirror' : ''}`;
  let t = TRACKS.get(key);
  if (!t) TRACKS.set(key, (t = new Track(def)));
  return t;
}
const NONE: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false };
const num = (v: unknown, lo: number, hi: number, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

export class Room {
  readonly code: string;
  readonly players: Player[] = [];
  state: RoomState = 'lobby';
  settings: RoomSettings = { mode: 'race', course: COURSES[0].id, cc: 100, laps: 3, cpuFill: true, difficulty: 'normal', items: true, weather: 'auto', wx: rollWeather('auto', Math.random()) };
  race: Race | null = null;
  entrants: EntrantInfo[] = [];
  private seed = 0;
  private acc = 0;
  private snapAcc = 0;
  private events: [number, string][] = [];
  private resultsFor = 0;
  idleFor = 0;
  private joinSeq = 0;

  constructor(code: string) {
    this.code = code;
  }

  private hostPid = '';

  lobbyPlayers(): LobbyPlayer[] {
    return this.players.map((p) => ({ pid: p.pid, name: p.name, look: p.look, ready: p.ready, connected: !!p.conn, host: p.pid === this.hostPid }));
  }

  broadcastRoom(): void {
    for (const p of this.players) p.conn?.send({ t: 'room', code: this.code, you: p.pid, state: this.state, players: this.lobbyPlayers(), settings: this.settings });
  }

  private sendStart(p: Player): void {
    if (!this.race) return;
    p.conn?.send({ t: 'start', seed: this.seed, course: this.settings.course, cc: this.settings.cc, weather: this.settings.wx, battle: this.settings.mode === 'battle', entrants: this.entrants, laps: this.settings.laps, difficulty: this.settings.difficulty, clock: this.race.clock, items: this.settings.items });
  }

  /** Add or re-attach a player. Returns an error code or null. */
  attach(conn: Conn, pid: string, name: string, look: RacerLook, assist: boolean): 'full' | 'started' | null {
    const existing = this.players.find((p) => p.pid === pid);
    if (existing) {
      existing.conn?.close();
      existing.conn = conn;
      existing.goneFor = 0;
      existing.lastSeq = 0; // a reconnected client starts counting its inputs again
      existing.name = name;
      if (this.state === 'lobby') existing.look = look;
      existing.assist = assist;
      this.reclaim(existing);
    } else {
      if (this.players.length >= MAX_PLAYERS) return 'full';
      if (this.state !== 'lobby') return 'started';
      this.players.push({ pid, name, look, assist, ready: false, conn, joinedAt: this.joinSeq++, input: { ...NONE }, lastSeq: 0, inputsThisSecond: 0, goneFor: 0 });
    }
    if (!this.hostPid || !this.players.some((p) => p.pid === this.hostPid)) this.hostPid = pid;
    this.idleFor = 0;
    this.broadcastRoom();
    if (this.state !== 'lobby') {
      const p = this.players.find((q) => q.pid === pid)!;
      this.sendStart(p);
      if (this.state === 'results') this.sendResults(p);
    }
    return null;
  }

  /** Connection dropped (not an explicit leave): keep the seat for reconnection. */
  detach(conn: Conn): void {
    const p = this.players.find((q) => q.conn === conn);
    if (!p) return;
    p.conn = null;
    p.input = { ...NONE };
    this.standIn(p);
    this.broadcastRoom();
  }

  leave(pid: string): void {
    const i = this.players.findIndex((p) => p.pid === pid);
    if (i < 0) return;
    const p = this.players[i];
    p.conn = null;
    if (this.state === 'lobby') this.players.splice(i, 1);
    else this.standIn(p);
    if (this.hostPid === pid) this.handOverHost();
    this.broadcastRoom();
  }

  private handOverHost(): void {
    const next = [...this.players].filter((p) => p.conn).sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (next) this.hostPid = next.pid;
  }

  private racerOf(p: Player): Racer | undefined {
    const i = this.entrants.findIndex((e) => e.pid === p.pid);
    return i >= 0 ? this.race?.racers[i] : undefined;
  }

  /** A CPU drives a disconnected human's kart until they come back. */
  private standIn(p: Player): void {
    const r = this.racerOf(p);
    if (r && !r.finished) r.ai = new CpuDriver({ name: p.name, lane: 0, pace: 0.97, apex: 0.8, drifter: 0.6, sloppy: 0.03 }, 'normal');
  }

  private reclaim(p: Player): void {
    const r = this.racerOf(p);
    if (r && !r.finished) r.ai = null;
  }

  handle(conn: Conn, m: C2S): void {
    const p = this.players.find((q) => q.conn === conn);
    if (!p) return;
    const isHost = p.pid === this.hostPid;
    switch (m.t) {
      case 'ready':
        if (this.state === 'lobby') {
          p.ready = !!m.ready;
          this.broadcastRoom();
        }
        break;
      case 'look':
        if (this.state === 'lobby') {
          p.look = sanitizeLook(m.look);
          this.broadcastRoom();
        }
        break;
      case 'settings':
        if (isHost && this.state === 'lobby' && m.settings) {
          const s = m.settings;
          if (s.laps !== undefined) this.settings.laps = [1, 3, 5].includes(Number(s.laps)) ? Number(s.laps) : this.settings.laps;
          if (s.cpuFill !== undefined) this.settings.cpuFill = !!s.cpuFill;
          if (s.difficulty !== undefined && DIFFICULTIES.some((d) => d.id === s.difficulty)) this.settings.difficulty = s.difficulty;
          if (s.items !== undefined) this.settings.items = !!s.items;
          if (s.mode === 'race' || s.mode === 'battle') this.settings.mode = s.mode;
          // Races are on courses and battles in arenas: switching mode picks a fitting one.
          if (s.course !== undefined && COURSE_BY_ID[String(s.course)] && !!COURSE_BY_ID[String(s.course)].arena === (this.settings.mode === 'battle')) this.settings.course = String(s.course);
          if (!!COURSE_BY_ID[this.settings.course]?.arena !== (this.settings.mode === 'battle')) this.settings.course = this.settings.mode === 'battle' ? ARENAS[0].id : COURSES[0].id;
          if (s.cc !== undefined && [50, 100, 150, 200].includes(Number(s.cc))) this.settings.cc = Number(s.cc) as 50 | 100 | 150 | 200;
          if (s.weather !== undefined && isWeatherPick(s.weather)) {
            this.settings.weather = s.weather;
            this.settings.wx = rollWeather(s.weather, Math.random());
          }
          this.broadcastRoom();
        }
        break;
      case 'start':
        if (isHost && this.state === 'lobby') this.startRace();
        break;
      case 'loaded':
        p.loaded = true;
        break;
      case 'emote': {
        // Relayed to everyone in the next snapshot; at most one every 1.2 s per player.
        const e = Number(m.e) | 0;
        const r = this.racerOf(p);
        if (this.state !== 'racing' || !this.race || !r || e < 0 || e > 3) break;
        if (this.race.clock - (p.lastEmote ?? -99) < 1.2) break;
        p.lastEmote = this.race.clock;
        this.events.push([r.id, `emote:${e}`]);
        break;
      }
      case 'lobby':
        if (isHost && this.state === 'results') this.backToLobby();
        break;
      case 'input': {
        if (this.state !== 'racing') break;
        if (++p.inputsThisSecond > 90) break; // flood guard (clients send 30/s)
        const seq = num(m.seq, 0, 2 ** 31) | 0;
        if (seq <= p.lastSeq) break; // stale or replayed
        p.lastSeq = seq;
        p.input = { steer: num(m.s, -1, 1), throttle: num(m.th, 0, 1), brake: num(m.br, 0, 1), drift: !!m.d, item: !!m.it, chill: !!m.ch, back: !!m.bk };
        break;
      }
      case 'leave':
        this.leave(p.pid);
        break;
      case 'ping':
        conn.send({ t: 'pong', c: num(m.c, 0, Number.MAX_SAFE_INTEGER), s: this.race?.clock ?? 0 });
        break;
    }
  }

  startRace(): void {
    const humans = this.players.filter((p) => p.conn);
    if (!humans.length) return;
    // CPUs line up in front so the humans have a field to race through.
    const cpuCount = this.settings.cpuFill ? Math.min(CPU_ROSTER.length, MAX_PLAYERS - this.players.length) : 0;
    const cpus = CPU_ROSTER.slice(0, cpuCount);
    this.entrants = [
      ...cpus.map((c) => ({ name: c.name, look: cpuLook(c.name), pid: null, cpu: c.name })),
      ...this.players.map((p) => ({ name: p.name, look: p.look, pid: p.pid, cpu: null })),
    ];
    const entrants: Entrant[] = this.entrants.map((e) => ({
      name: e.name,
      look: e.look,
      cpu: e.cpu ? CPU_ROSTER.find((c) => c.name === e.cpu)! : null,
    }));
    this.seed = (Math.random() * 2 ** 31) | 0;
    this.race = new Race(trackFor(this.settings.course, this.settings.cc), entrants, {
      laps: this.settings.laps,
      difficulty: this.settings.difficulty,
      attract: false,
      assist: true,
      autoRecover: true,
      seed: this.seed,
      items: this.settings.mode === 'battle' ? true : this.settings.items,
      cc: this.settings.cc,
      battle: this.settings.mode === 'battle',
    });
    this.race.racers.forEach((r, i) => {
      const pid = this.entrants[i].pid;
      const p = pid ? this.players.find((q) => q.pid === pid) : undefined;
      if (p) {
        r.assist = p.assist;
        if (!p.conn) this.standIn(p);
      }
    });
    for (const p of this.players) {
      p.ready = false;
      p.lastSeq = 0;
      p.input = { ...NONE };
    }
    this.state = 'racing';
    this.loadWait = 0;
    for (const p of this.players) p.loaded = false;
    this.acc = 0;
    this.snapAcc = 0;
    this.broadcastRoom();
    for (const p of this.players) this.sendStart(p);
  }

  private backToLobby(): void {
    this.state = 'lobby';
    // A new surprise for the next race.
    this.settings.wx = rollWeather(this.settings.weather, Math.random());
    this.race = null;
    this.entrants = [];
    // Seats of people who never came back are released.
    for (let i = this.players.length - 1; i >= 0; i--) if (!this.players[i].conn) this.players.splice(i, 1);
    this.broadcastRoom();
  }

  private results(): S2C {
    return {
      t: 'results',
      rows: this.race!.racers.map((r) => ({ id: r.id, place: r.place, finishTime: Math.round(r.finishTime * 1000) / 1000, lapTimes: r.lapTimes.map((t) => Math.round(t * 1000) / 1000) })),
    };
  }

  private sendResults(p: Player): void {
    if (this.race) p.conn?.send(this.results());
  }

  /** Advance real time by `dt` seconds. */
  private loadWait = 0;

  advance(dt: number): void {
    const connected = this.players.some((p) => p.conn);
    this.idleFor = connected ? 0 : this.idleFor + dt;
    for (const p of this.players) {
      if (!p.conn) p.goneFor += dt;
      p.inputsThisSecond = Math.max(0, p.inputsThisSecond - dt * 30);
    }
    const host = this.players.find((p) => p.pid === this.hostPid);
    if (host && !host.conn && host.goneFor > HOST_HANDOVER) {
      const before = this.hostPid;
      this.handOverHost();
      if (this.hostPid !== before) this.broadcastRoom();
    }
    if (this.state === 'results') {
      this.resultsFor += dt;
      if (this.resultsFor > RESULTS_BACK_TO_LOBBY) this.backToLobby();
      return;
    }
    if (this.state !== 'racing' || !this.race) return;
    const race = this.race;
    // Hold the countdown until every connected player has built the course (slow phones and
    // tablets), so nobody joins a race that's already running.
    if (race.phase === 'countdown' && this.loadWait < LOAD_WAIT && this.players.some((p) => p.conn && !p.loaded && this.racerOf(p))) {
      this.loadWait += dt;
      return;
    }
    const byRacer = new Map<number, Player>();
    this.entrants.forEach((e, i) => {
      const p = e.pid ? this.players.find((q) => q.pid === e.pid) : undefined;
      if (p) byRacer.set(i, p);
    });
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      race.step(STEP, (r) => byRacer.get(r.id)?.input ?? NONE);
      for (const e of race.events) if (KEEP.has(e.type) || e.type.startsWith('use:') || e.type.startsWith('hit-by-me:') || e.type.startsWith('hitby:')) this.events.push([e.racer, e.type]);
      if (race.phase === 'done') break;
    }
    this.snapAcc += dt;
    if (this.snapAcc >= SNAP_EVERY || race.phase === 'done') {
      this.snapAcc = 0;
      const r = race.racers.map(packRacer);
      const o = race.pu ? race.pu.objects.map(packObject) : [];
      const b = race.pu ? packBoxes(race.pu.boxes) : 0;
      const c = packBoxes(race.coins);
      const ev = this.events;
      this.events = [];
      for (const p of byRacer.values()) p.conn?.send({ t: 'snap', clock: Math.round(race.clock * 1000) / 1000, ack: p.lastSeq, r, ev, o, b, c });
    }
    if (race.phase === 'done') {
      if (!race.opts.battle) for (const f of finishHooks) f(this.settings.course, this.settings.laps, race, this.settings.cc);
      this.state = 'results';
      this.resultsFor = 0;
      const msg = this.results();
      for (const p of this.players) p.conn?.send(msg);
      this.broadcastRoom();
    }
  }
}

/** Server-side events worth telling clients about (the rest they predict themselves). */
const KEEP = new Set([
  'go', 'lap', 'final-lap', 'finish', 'bump', 'wall', 'respawn', 'boost1', 'boost2', 'boost3', 'trick-boost', 'land',
  'box', 'roulette', 'item-get', 'hit', 'blocked', 'duck-saved', 'chill', 'chill-ready', 'burst', 'cleared', 'hazard', 'rescued',
  'pop', 'popped-one', 'out',
]);

/** Called once when an online race ends (world records listen here). */
export const finishHooks: ((course: string, laps: number, race: Race, cc: number) => void)[] = [];

export class RoomManager {
  readonly rooms = new Map<string, Room>();
  private where = new Map<Conn, Room>();
  private rand: () => number;

  constructor(rand: () => number = Math.random) {
    this.rand = rand;
  }

  private newCode(): string {
    for (let tries = 0; tries < 1000; tries++) {
      let c = '';
      for (let i = 0; i < CODE_LENGTH; i++) c += CODE_ALPHABET[Math.floor(this.rand() * CODE_ALPHABET.length)];
      if (!this.rooms.has(c)) return c;
    }
    throw new Error('no free room codes');
  }

  message(conn: Conn, raw: unknown): void {
    let m: C2S;
    try {
      m = (typeof raw === 'string' ? JSON.parse(raw) : raw) as C2S;
    } catch {
      return;
    }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (m.t === 'create' || m.t === 'join') {
      if (m.v !== PROTOCOL) {
        conn.send({ t: 'error', code: 'version', msg: 'Please reload the page to get the latest version.' });
        return;
      }
      const pid = String(m.pid ?? '').slice(0, 40);
      if (!/^[a-z0-9-]{8,40}$/i.test(pid)) {
        conn.send({ t: 'error', code: 'bad', msg: 'Bad player id.' });
        return;
      }
      const name = cleanName(m.name);
      const look = sanitizeLook(m.look);
      let room: Room | undefined;
      if (m.t === 'create') {
        if (this.rooms.size >= MAX_ROOMS) {
          conn.send({ t: 'error', code: 'busy', msg: 'The server is full right now. Try again in a minute.' });
          return;
        }
        room = new Room(this.newCode());
        this.rooms.set(room.code, room);
      } else {
        room = this.rooms.get(String(m.code ?? '').toUpperCase().trim());
        if (!room) {
          conn.send({ t: 'error', code: 'no-room', msg: "No room with that code. Check it and try again." });
          return;
        }
      }
      const old = this.where.get(conn);
      if (old && old !== room) old.leave(pid);
      const err = room.attach(conn, pid, name, look, !!m.assist);
      if (err) {
        conn.send({ t: 'error', code: err, msg: err === 'full' ? 'That room is full (8 racers).' : 'That race has already started.' });
        if (!room.players.length) this.rooms.delete(room.code);
        return;
      }
      this.where.set(conn, room);
      return;
    }
    const room = this.where.get(conn);
    if (!room) return;
    room.handle(conn, m);
    if (m.t === 'leave') this.where.delete(conn);
  }

  disconnect(conn: Conn): void {
    const room = this.where.get(conn);
    if (room) room.detach(conn);
    this.where.delete(conn);
  }

  advance(dt: number): void {
    for (const [code, room] of this.rooms) {
      room.advance(dt);
      if ((room.idleFor > ROOM_IDLE_LIMIT) || room.players.length === 0) this.rooms.delete(code);
    }
  }
}
