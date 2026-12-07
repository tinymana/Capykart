import { CPU_ROSTER } from '../game/ai';
import { stepKart, type KartEvent, type KartInput } from '../game/kart';
import { sanitizeLook } from '../game/cosmetics';
import { Race, type Entrant, type RaceEvent } from '../game/race';
import type { Track } from '../game/track';
import { FIELD, FINISHED_BIT, FLAGS, INPUT_HZ, unpackObject, unpackRacer, type C2S, type ResultRow, type S2C } from './protocol';

const STEP = 1 / 120;
/** Remote karts are drawn this far in the past so there are always two snapshots to blend. */
export const INTERP_DELAY = 0.12;
/** Corrections larger than this snap instead of blending. */
const SNAP_DIST = 4;

interface Snap {
  clock: number;
  recv: number;
  r: number[][];
}

/** Events the client predicts for its own kart (instant feedback). */
const LOCAL: Set<KartEvent> = new Set(['hop', 'drift-start', 'tier1', 'tier2', 'tier3', 'boost1', 'boost2', 'boost3', 'trick', 'trick-boost', 'land', 'wall']);
/** Events the server is the authority on for the local player. */
const FROM_SERVER_MINE = new Set(['lap', 'final-lap', 'finish', 'bump', 'respawn', 'box', 'roulette', 'item-get', 'hit', 'blocked', 'duck-saved', 'chill', 'chill-ready', 'hazard', 'coin', 'pop', 'popped-one', 'out']);
const FROM_SERVER_OTHERS = new Set(['boost1', 'boost2', 'boost3', 'trick-boost', 'land', 'hit', 'chill', 'pop', 'out']);
const mineToo = (t: string) => t.startsWith('use:') || t.startsWith('hit-by-me:') || t.startsWith('hitby:');

const lerpAngle = (a: number, b: number, t: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

/**
 * The client's view of a server-run race. The local kart is predicted every frame from local
 * input and reconciled against each snapshot (rewind to the server state, replay unacknowledged
 * input, blend away the visual difference). Every other kart is interpolated between snapshots.
 * The `race` object is a mirror the renderer and HUD read; it is never stepped here.
 */
export class OnlineRace {
  readonly race: Race;
  readonly me: number;
  private readonly track: Track;
  private readonly send: (m: C2S) => void;
  private snaps: Snap[] = [];
  private history: { seq: number; input: KartInput }[] = [];
  private seq = 0;
  private sendAcc = 0;
  private acc = 0;
  private pending: RaceEvent[] = [];
  private startClock: number;
  private assist: boolean;
  private autoRecover: boolean;
  done = false;
  /** Largest correction seen, for diagnostics and tests. */
  maxCorrection = 0;
  corrections = 0;

  constructor(track: Track, start: Extract<S2C, { t: 'start' }>, myPid: string, opts: { assist: boolean; autoRecover: boolean }, send: (m: C2S) => void, _now: number) {
    this.track = track;
    this.send = send;
    this.assist = opts.assist;
    this.autoRecover = opts.autoRecover;
    const entrants: Entrant[] = start.entrants.map((e) => ({
      name: e.name,
      look: sanitizeLook(e.look),
      // Everyone except the local player is "driven" by the server; give them a CPU tag locally.
      cpu: e.pid === myPid ? null : (CPU_ROSTER.find((c) => c.name === e.cpu) ?? CPU_ROSTER[0]),
    }));
    this.race = new Race(track, entrants, { laps: start.laps, difficulty: start.difficulty, attract: false, assist: opts.assist, autoRecover: opts.autoRecover, seed: start.seed, items: start.items, cc: start.cc, battle: !!start.battle });
    this.me = start.entrants.findIndex((e) => e.pid === myPid);
    this.race.racers[this.me].assist = opts.assist;
    this.race.clock = start.clock;
    this.startClock = start.clock;
  }

  get mine() {
    return this.race.racers[this.me];
  }

  /** Best estimate of the server's race clock right now. */
  clock(now: number): number {
    const last = this.snaps[this.snaps.length - 1];
    // Before the first snapshot the server may still be waiting for everyone to load.
    if (!last) return this.startClock;
    return last.clock + (now - last.recv) / 1000;
  }

  receive(m: S2C, now: number): void {
    if (m.t === 'snap') this.snapshot(m, now);
    else if (m.t === 'results') this.results(m.rows);
  }

  private snapshot(m: Extract<S2C, { t: 'snap' }>, now: number): void {
    const prev = this.snaps[this.snaps.length - 1];
    if (prev && m.clock <= prev.clock) return;
    this.snaps.push({ clock: m.clock, recv: now, r: m.r });
    if (this.snaps.length > 40) this.snaps.shift();
    for (const [racer, type] of m.ev) {
      if (racer === -1 || (racer === this.me ? FROM_SERVER_MINE.has(type) || mineToo(type) : FROM_SERVER_OTHERS.has(type) || type.startsWith('emote:'))) this.pending.push({ racer, type });
    }
    // Track coins.
    const c = m.c ?? 0;
    this.race.coins.forEach((co, i) => (co.respawn = c & (1 << i) ? 0 : Math.max(co.respawn, 0.31)));
    // Power-up world state: boxes and every projectile and hazard.
    const pu = this.race.pu;
    if (pu) {
      pu.boxes.forEach((b, i) => (b.respawn = m.b & (1 << i) ? 0 : Math.max(b.respawn, 0.31)));
      this.objAge = 0;
      pu.objects = m.o.map(unpackObject);
      this.placeObjects(0);
    }

    // Reconcile the local kart.
    const me = this.mine;
    const k = me.kart;
    const live = m.clock >= 0 && !(m.r[this.me][FLAGS] & FINISHED_BIT) && !this.done;
    const bx = k.x, by = k.y, bz = k.z;
    unpackRacer(m.r[this.me], me);
    if (!live) {
      this.history.length = 0;
      return;
    }
    this.history = this.history.filter((h) => h.seq > m.ack);
    const events = k.events;
    k.events = [];
    for (const h of this.history) stepKart(k, h.input, STEP, this.track, me.stats, { assist: this.assist, autoRecover: this.autoRecover });
    k.events = events;
    const ex = bx - k.x, ey = by - k.y, ez = bz - k.z;
    const err = Math.hypot(ex, ez);
    this.maxCorrection = Math.max(this.maxCorrection, err);
    this.corrections++;
    if (err < SNAP_DIST) {
      me.ox += ex;
      me.oy += ey;
      me.oz += ez;
    } else {
      me.ox = me.oy = me.oz = 0;
    }
  }

  private results(rows: ResultRow[]): void {
    for (const row of rows) {
      const r = this.race.racers[row.id];
      if (!r) continue;
      r.place = row.place;
      r.finishTime = row.finishTime;
      r.lapTimes = row.lapTimes;
      r.finished = true;
    }
    this.done = true;
    this.race.phase = 'done';
    this.pending.push({ racer: -1, type: 'results' });
  }

  /** Per frame: predict the local kart, send input, interpolate everyone else. */
  step(dt: number, input: KartInput, now: number): void {
    const race = this.race;
    race.events = this.pending;
    this.pending = [];
    const clock = this.clock(now);
    race.clock = clock;
    if (!this.done) race.phase = clock < 0 ? 'countdown' : 'racing';
    const me = this.mine;
    const live = clock >= 0 && !me.finished && !this.done;

    // Send input at a steady rate; each local step remembers which input it used.
    this.sendAcc += dt;
    if (this.sendAcc >= 1 / INPUT_HZ) {
      this.sendAcc %= 1 / INPUT_HZ;
      this.seq++;
      this.send({ t: 'input', seq: this.seq, s: round(input.steer), th: round(input.throttle), br: round(input.brake), d: input.drift, it: !!input.item, ch: !!input.chill, bk: !!input.back });
    }
    if (live) {
      this.acc = Math.min(this.acc + dt, 0.25);
      while (this.acc >= STEP) {
        this.acc -= STEP;
        // Knocked out of a battle: the kart just sits there.
        stepKart(me.kart, me.out ? { steer: 0, throttle: 0, brake: 0, drift: false } : input, STEP, this.track, me.stats, { assist: this.assist, autoRecover: this.autoRecover });
        this.history.push({ seq: this.seq, input: { ...input } });
        for (const e of me.kart.events) if (LOCAL.has(e)) race.events.push({ racer: this.me, type: e });
      }
      if (this.history.length > 600) this.history.splice(0, this.history.length - 600);
    }
    const fade = Math.exp(-dt * 8);
    me.ox *= fade;
    me.oy *= fade;
    me.oz *= fade;

    this.interpolate(clock - INTERP_DELAY, live);
    this.objAge += dt;
    this.placeObjects(this.objAge);
  }

  private objAge = 0;
  private objBase = new Map<number, { s: number; d: number }>();

  /** Projectiles move between snapshots by their own speed (pelicans home on their target). */
  private placeObjects(age: number): void {
    const pu = this.race.pu;
    if (!pu) return;
    const tr = this.track;
    if (age === 0) this.objBase = new Map(pu.objects.map((o) => [o.id, { s: o.s, d: o.d }]));
    for (const o of pu.objects) {
      const base = this.objBase.get(o.id);
      if (!base) continue;
      if (o.type === 'pelican') {
        const t = this.race.racers[o.target];
        if (t) {
          o.s = t.kart.s - Math.max(0, 6 - age * 40);
          o.d = t.kart.d;
        }
      } else {
        o.s = tr.wrap(base.s + o.vs * age);
        o.d = base.d + o.vd * age;
      }
      const smp = tr.at(o.s);
      const lim = smp.w / 2 + (smp.bridge ? 0.3 : 2);
      const d = Math.max(-lim, Math.min(lim, o.d));
      o.x = smp.x + smp.rx * d;
      o.z = smp.z + smp.rz * d;
      o.y = smp.y + (o.type === 'pelican' ? 2.5 : 0);
    }
  }

  private interpolate(at: number, live: boolean): void {
    const S = this.snaps;
    if (!S.length) return;
    let a = S[0];
    let b = S[S.length - 1];
    for (let i = S.length - 1; i > 0; i--) {
      if (S[i - 1].clock <= at) {
        a = S[i - 1];
        b = S[i];
        break;
      }
    }
    const span = b.clock - a.clock;
    const t = span > 0 ? Math.min(1.5, Math.max(0, (at - a.clock) / span)) : 1;
    this.race.racers.forEach((r, i) => {
      if (i === this.me && live) return;
      const pa = a.r[i];
      const pb = b.r[i];
      if (!pa || !pb) return;
      unpackRacer(pb, r);
      const k = r.kart;
      const L = (f: number) => pa[f] + (pb[f] - pa[f]) * t;
      k.x = L(FIELD.x);
      k.z = L(FIELD.z);
      k.y = L(FIELD.y);
      k.speed = L(FIELD.speed);
      k.steerVis = L(FIELD.steerVis);
      k.h = lerpAngle(pa[FIELD.h], pb[FIELD.h], t);
    });
  }
}

const round = (v: number) => Math.round(v * 100) / 100;
