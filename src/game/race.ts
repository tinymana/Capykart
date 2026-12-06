import { CpuDriver, type CpuProfile, type Difficulty } from './ai';
import type { RacerLook } from './cosmetics';
import { kartStats } from './karts';
import { createKart, NO_INPUT, respawn, stepKart, type KartInput, type KartState, type KartStats, ROCKET_WINDOW } from './kart';
import { freshItemState, PowerUps, type ItemState } from './powerups';
import type { Track } from './track';
import { hazardHits } from './hazards';
import { COIN_DROP, COIN_MAX, COIN_RADIUS, COIN_RESPAWN, placeCoins, SPIN_TIME, type Coin } from './items';

export type { RacerLook };

export interface Racer {
  id: number;
  name: string;
  isPlayer: boolean;
  look: RacerLook;
  stats: KartStats;
  kart: KartState;
  ai: CpuDriver | null;
  /** Distance driven since the start line, continuous across laps. */
  dist: number;
  /** Checkpoints passed in order since the start. */
  cp: number;
  lap: number;
  lapStart: number;
  lapTimes: number[];
  finished: boolean;
  finishTime: number;
  place: number;
  wrongWay: number;
  input: KartInput;
  /** Steering assist for this racer (each human picks their own). */
  assist: boolean;
  /** Power-ups and Chill meter. */
  items: ItemState;
  /** Visual-only offset used to smooth network corrections. */
  ox: number;
  oy: number;
  oz: number;
  /** Rocket start: clock time the gas went down during the countdown (NaN = not held). */
  gasAt: number;
  /** Time Trial: item button held last step. */
  ttHeld: boolean;
  wasShortcut: boolean;
  /** Balloon Battle: balloons left, knocked out (and when), balloons popped. */
  balloons: number;
  out: boolean;
  outAt: number;
  pops: number;
}

export interface RaceOptions {
  laps: number;
  difficulty: Difficulty;
  /** Attract mode: no player, nobody ever finishes. */
  attract: boolean;
  assist: boolean;
  autoRecover: boolean;
  seed: number;
  /** Item boxes and power-ups (default on). */
  items?: boolean;
  /** Speed class (default 100cc): everyone's top speed and acceleration. */
  cc?: SpeedClass;
  /** Time Trial: no power-ups except three Golden Oranges for the player. */
  timeTrial?: boolean;
  /** Balloon Battle: no laps; items pop balloons; last capy with a balloon wins. */
  battle?: boolean;
}

export const BALLOONS = 3;
/** Battle time limit (seconds); then most balloons wins. */
export const BATTLE_TIME = 150;

/** Golden Oranges you start a Time Trial with. */
export const TT_BOOSTS = 3;

/** 200 is Mirror mode: 150cc speed on a left-right flipped course. */
export type SpeedClass = 50 | 100 | 150 | 200;
export const MIRROR = 200;
export const SPEED_CLASSES: { cc: SpeedClass; label: string; speed: number; accel: number }[] = [
  { cc: 50, label: '50cc', speed: 0.84, accel: 0.88 },
  { cc: 100, label: '100cc', speed: 1, accel: 1 },
  { cc: 150, label: '150cc', speed: 1.14, accel: 1.12 },
  { cc: 200, label: 'Mirror', speed: 1.14, accel: 1.12 },
];
export const speedClass = (cc: number | undefined) => SPEED_CLASSES.find((c) => c.cc === cc) ?? SPEED_CLASSES[1];
/** Per-class key for records and best times (100cc keeps the plain course id). */
export const courseKey = (id: string, cc: number | undefined) => (!cc || cc === 100 ? id : cc === MIRROR ? `${id}@mirror` : `${id}@${cc}`);

export type RacePhase = 'countdown' | 'racing' | 'done';

export const CHECKPOINTS = 8;
export const COUNTDOWN = 3.6;
/** After the player finishes, how long the others get before the results are final. */
export const FINISH_GRACE = 10;

export interface RaceEvent {
  racer: number;
  type: string;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Entrant {
  name: string;
  look: RacerLook;
  cpu: CpuProfile | null;
}

export class Race {
  readonly track: Track;
  readonly opts: RaceOptions;
  readonly racers: Racer[];
  readonly rand: () => number;
  phase: RacePhase = 'countdown';
  /** Seconds since the start signal (negative during the countdown). */
  clock = -COUNTDOWN;
  playerFinishedAt = -1;
  events: RaceEvent[] = [];
  readonly pu: PowerUps | null;
  /** Track coins (none in Time Trials or Balloon Battle). */
  readonly coins: Coin[];

  constructor(track: Track, entrants: Entrant[], opts: RaceOptions) {
    this.track = track;
    this.opts = opts;
    this.rand = mulberry(opts.seed);
    const L = track.length;
    // Grid: two staggered columns behind the line, in entrant order (the player goes last, so
    // there is a field to race through).
    this.racers = entrants.map((e, i) => {
      const row = Math.floor(i / 2);
      const col = i % 2 === 0 ? -1 : 1;
      const back = opts.battle ? 0 : 8 + row * 8 + (i % 2) * 3;
      // Battle: everyone starts spread around the arena instead of on a grid.
      const s = opts.battle ? (L * i) / entrants.length : L - back;
      const half = track.at(s).w / 2;
      const kart = createKart(track, s, opts.battle ? col * half * 0.3 : col * half * 0.45);
      const stats: KartStats = kartStats(e.look.kart.kart);
      const cls = speedClass(opts.cc);
      stats.maxSpeed *= cls.speed;
      stats.accel *= cls.accel;
      const ai = e.cpu ? new CpuDriver(e.cpu, opts.difficulty) : null;
      if (ai) {
        stats.maxSpeed *= ai.paceScale;
        if (e.cpu?.weight) {
          stats.weight = Math.max(stats.weight, e.cpu.weight);
          stats.accel *= 1 / Math.sqrt(e.cpu.weight);
        }
      }
      return {
        id: i,
        name: e.name,
        isPlayer: !e.cpu,
        look: e.look,
        stats,
        kart,
        ai,
        dist: -back,
        gasAt: NaN,
        balloons: opts.battle ? BALLOONS : 0,
        out: false,
        outAt: -1,
        pops: 0,
        ttHeld: false,
        wasShortcut: false,
        cp: 0,
        lap: 0,
        lapStart: 0,
        lapTimes: [],
        finished: false,
        finishTime: 0,
        place: i + 1,
        wrongWay: 0,
        input: { ...NO_INPUT },
        assist: opts.assist,
        items: freshItemState(),
        ox: 0,
        oy: 0,
        oz: 0,
      };
    });
    this.updatePlaces();
    this.pu = opts.items === false || opts.timeTrial ? null : new PowerUps(this);
    this.coins = opts.timeTrial || opts.battle ? [] : placeCoins(track);
    if (opts.timeTrial) for (const r of this.racers) if (r.isPlayer) r.items = { ...freshItemState(), item: 'golden', uses: TT_BOOSTS };
  }

  get player(): Racer | undefined {
    return this.racers.find((r) => r.isPlayer);
  }

  /**
   * Advance the race. `inputs` is the local player's input, or a function giving each human
   * racer's input (the multiplayer server). CPUs, and humans with a CPU stand-in, drive themselves.
   */
  step(dt: number, inputs: KartInput | ((r: Racer) => KartInput)): void {
    const inputOf = typeof inputs === 'function' ? inputs : () => inputs;
    this.events.length = 0;
    this.clock += dt;
    if (this.phase === 'countdown') {
      // Rocket start: the moment the gas goes down is remembered; letting go forgets it.
      for (const r of this.racers) {
        if (r.ai) continue;
        const gas = inputOf(r).throttle > 0.5;
        if (!gas) r.gasAt = NaN;
        else if (Number.isNaN(r.gasAt)) r.gasAt = this.clock;
      }
    }
    if (this.phase === 'countdown' && this.clock >= 0) {
      this.phase = 'racing';
      this.events.push({ racer: -1, type: 'go' });
      for (const r of this.racers) {
        const k = r.kart;
        let rocket = false;
        if (r.ai) rocket = this.rand() < r.ai.rocketChance;
        else if (!Number.isNaN(r.gasAt)) {
          if (r.gasAt >= ROCKET_WINDOW[0] && r.gasAt <= ROCKET_WINDOW[1]) rocket = true;
          else if (r.gasAt < ROCKET_WINDOW[0] - 0.5) {
            // Floored it far too early: the engine bogs down for a moment.
            k.slow = 0.9;
            this.events.push({ racer: r.id, type: 'stall' });
          }
        }
        if (rocket) {
          k.boost = 1.1;
          k.boostMul = 1.38;
          k.boostTier = 2;
          k.speed = r.stats.maxSpeed * 0.6;
          this.events.push({ racer: r.id, type: 'boost-rocket' });
        }
      }
    }
    const racing = this.phase !== 'countdown';
    const L = this.track.length;
    const cpLen = L / CHECKPOINTS;

    for (const r of this.racers) {
      if (r.out) continue;
      let input: KartInput;
      if (!racing) input = NO_INPUT;
      else if (r.ai) input = r.ai.drive(r.kart, this.track, dt, this.rand);
      else if (r.finished) input = { steer: 0, throttle: 0.4, brake: 0, drift: false };
      else input = inputOf(r);
      // A finished human coasts along the racing line under CPU-style control.
      if (r.isPlayer && r.finished && racing) input = this.autopilot(r, dt);
      r.input = input;
      // Time Trial: the item button spends one of the Golden Oranges.
      if (this.opts.timeTrial && r.isPlayer && racing) {
        const press = !!input.item && !r.ttHeld;
        r.ttHeld = !!input.item;
        if (press && r.items.item === 'golden' && r.items.uses > 0 && !r.finished) {
          r.kart.boost = Math.max(r.kart.boost, 1.6);
          r.kart.boostMul = 1.42;
          r.kart.boostTier = 3;
          if (--r.items.uses <= 0) r.items.item = null;
          this.events.push({ racer: r.id, type: 'tt-boost' });
        }
      }

      const prevS = r.kart.s;
      stepKart(r.kart, input, dt, this.track, r.stats, {
        assist: r.isPlayer ? r.assist : false,
        autoRecover: r.isPlayer ? this.opts.autoRecover : true,
      });
      for (const ev of r.kart.events) this.events.push({ racer: r.id, type: ev });

      let ds = r.kart.s - prevS;
      if (ds < -L / 2) ds += L;
      if (ds > L / 2) ds -= L;
      // A jump of more than a few metres in one step is a teleport, never driving: it earns nothing.
      // The exception is a shortcut path, where the nearest bit of road leaps ahead.
      const onShortcut = r.kart.inShortcut || r.wasShortcut;
      r.wasShortcut = r.kart.inShortcut;
      const maxJump = onShortcut && this.track.shortcut ? this.track.shortcut.roadLen + 20 : 30;
      if (Math.abs(ds) > maxJump) ds = r.kart.events.includes('respawn') ? Math.max(ds, -40) : 0;
      r.dist += ds;

      // Checkpoints must be passed in order; distance is continuous so they cannot be skipped.
      while (!this.opts.battle && !r.finished && r.dist >= r.cp * cpLen) {
        r.cp++;
        if ((r.cp - 1) % CHECKPOINTS === 0) {
          // Crossed the line.
          if (r.lap > 0) {
            r.lapTimes.push(this.clock - r.lapStart);
            this.events.push({ racer: r.id, type: 'lap' });
          }
          r.lap++;
          r.lapStart = this.clock;
          if (r.lap > this.opts.laps && !this.opts.attract) {
            r.lap = this.opts.laps;
            r.finished = true;
            r.finishTime = this.clock;
            this.events.push({ racer: r.id, type: 'finish' });
            // The grace period starts once every human is home.
            if (r.isPlayer && this.racers.every((o) => !o.isPlayer || o.finished)) this.playerFinishedAt = this.clock;
          } else if (r.lap === this.opts.laps && !this.opts.attract) {
            this.events.push({ racer: r.id, type: 'final-lap' });
          }
        }
      }

      // Wrong way: facing against the road while moving.
      const along = Math.cos(r.kart.h) * r.kart.trackTx + Math.sin(r.kart.h) * r.kart.trackTz;
      if (along < -0.35 && Math.abs(r.kart.speed) > 3 && !this.opts.battle && !r.kart.inShortcut) r.wrongWay += dt;
      else r.wrongWay = 0;
      if (r.ai && r.wrongWay > 2) respawn(r.kart, this.track, 0);
    }

    if (racing) this.hazards();
    this.pu?.step(dt, racing);
    if (this.coins.length) this.stepCoins(dt, racing);
    this.collide();
    this.slipstream(dt);
    this.updatePlaces();

    if (this.opts.battle && !this.opts.attract && this.phase === 'racing') {
      const alive = this.racers.filter((r) => !r.out).length;
      const humansIn = this.racers.some((r) => r.isPlayer && !r.out);
      if (alive <= 1 || this.clock >= BATTLE_TIME || (this.racers.some((r) => r.isPlayer) && !humansIn && this.clock - this.lastOut > 4)) this.finishBattle();
    } else if (!this.opts.attract && this.phase === 'racing') {
      const allDone = this.racers.every((r) => r.finished);
      const graceOver = this.playerFinishedAt >= 0 && this.clock - this.playerFinishedAt > FINISH_GRACE;
      if (allDone || graceOver) this.finishRace();
    }
  }

  private lastOut = 0;

  /** Course hazards: anyone they catch spins out (shields, Chill Mode and the duck still help). */
  /** Pick up coins; drop a couple when hit or rescued. */
  private stepCoins(dt: number, racing: boolean): void {
    for (const c of this.coins) c.respawn = Math.max(0, c.respawn - dt);
    for (const e of this.events) {
      if (e.racer < 0 || (e.type !== 'hit' && e.type !== 'respawn')) continue;
      const k = this.racers[e.racer].kart;
      k.coins = Math.max(0, k.coins - COIN_DROP);
    }
    if (!racing) return;
    for (const r of this.racers) {
      if (r.out || r.finished) continue;
      const k = r.kart;
      for (const c of this.coins) {
        if (c.respawn > 0 || Math.abs(k.x - c.x) > COIN_RADIUS || Math.abs(k.z - c.z) > COIN_RADIUS) continue;
        if (Math.hypot(k.x - c.x, k.z - c.z) > COIN_RADIUS || Math.abs(k.y + 0.6 - c.y) > 2.2) continue;
        c.respawn = COIN_RESPAWN;
        k.coins = Math.min(COIN_MAX, k.coins + 1);
        this.events.push({ racer: r.id, type: 'coin' });
      }
    }
  }

  private hazards(): void {
    const hz = this.track.hazards;
    if (!hz.length) return;
    for (const r of this.racers) {
      if (r.out || r.finished || r.kart.spin > 0 || r.kart.rescue > 0) continue;
      const k = r.kart;
      for (const h of hz) {
        if (!hazardHits(h, this.clock, k.s, k.d, k.air, this.track.length)) continue;
        this.events.push({ racer: r.id, type: 'hazard' });
        if (this.pu) this.pu.hit(r, -1, 'hazard');
        else {
          k.spin = SPIN_TIME;
          this.events.push({ racer: r.id, type: 'hit' });
        }
        break;
      }
    }
  }

  /** A power-up hit landed in Balloon Battle: pop a balloon; the last one knocks you out. */
  battleHit(target: Racer, by: number): void {
    if (!this.opts.battle || target.out || this.phase !== 'racing') return;
    target.balloons = Math.max(0, target.balloons - 1);
    this.events.push({ racer: target.id, type: 'pop' });
    const attacker = this.racers[by];
    if (attacker && attacker !== target) {
      attacker.pops++;
      this.events.push({ racer: attacker.id, type: 'popped-one' });
    }
    if (target.balloons <= 0) {
      target.out = true;
      target.outAt = this.clock;
      this.lastOut = this.clock;
      target.kart.speed = 0;
      this.events.push({ racer: target.id, type: 'out' });
    }
  }

  /** Battle over: still in, by balloons (then pops); then the knocked-out, last out first. */
  private finishBattle(): void {
    for (const r of this.racers) {
      r.finished = true;
      r.finishTime = r.out ? r.outAt : this.clock;
    }
    this.phase = 'done';
    this.updatePlaces();
    this.events.push({ racer: -1, type: 'results' });
  }

  private autopilot(r: Racer, dt: number): KartInput {
    if (!r.ai) {
      r.ai = new CpuDriver({ name: r.name, lane: 0, pace: 0.8, apex: 0.5, drifter: 0, sloppy: 0 }, 'family');
    }
    const inp = r.ai.drive(r.kart, this.track, dt, this.rand);
    return { ...inp, throttle: 0.55 };
  }

  /** Place everyone still racing by projected finishing time from their current pace. */
  private finishRace(): void {
    const L = this.track.length;
    const total = L * this.opts.laps;
    for (const r of this.racers) {
      if (r.finished) continue;
      const left = Math.max(0, total - r.dist);
      const pace = Math.max(12, r.dist / Math.max(1, this.clock));
      r.finishTime = this.clock + left / pace;
      r.finished = true;
    }
    this.phase = 'done';
    this.updatePlaces();
    this.events.push({ racer: -1, type: 'results' });
  }

  private collide(): void {
    const rs = this.racers;
    const R = 1.55;
    for (let i = 0; i < rs.length; i++) {
      if (rs[i].out) continue;
      for (let j = i + 1; j < rs.length; j++) {
        if (rs[j].out) continue;
        const a = rs[i].kart;
        const b = rs[j].kart;
        if (Math.abs(a.y - b.y) > 1.6) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= R * R || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const nz = dz / d;
        const over = R - d;
        const wa = rs[i].stats.weight;
        const wb = rs[j].stats.weight;
        const fa = wb / (wa + wb);
        const fb = wa / (wa + wb);
        a.x -= nx * over * fa;
        a.z -= nz * over * fa;
        b.x += nx * over * fb;
        b.z += nz * over * fb;
        // Trade a little sideways shove and speed; rear kart loses a bit.
        const ra = -Math.sin(a.h) * nx + Math.cos(a.h) * nz;
        const rb = -Math.sin(b.h) * nx + Math.cos(b.h) * nz;
        a.lat -= ra * 3.5 * fa;
        b.lat += rb * 3.5 * fb;
        const aheadIsB = Math.cos(a.h) * nx + Math.sin(a.h) * nz > 0.5;
        if (aheadIsB) a.speed *= 0.97;
        else if (Math.cos(b.h) * -nx + Math.sin(b.h) * -nz > 0.5) b.speed *= 0.97;
        if (over > 0.25) {
          a.events.push('bump');
          this.events.push({ racer: rs[i].id, type: 'bump' });
        }
      }
    }
  }

  private slipstream(dt: number): void {
    for (const r of this.racers) {
      const k = r.kart;
      let behind = false;
      if (k.speed > 15) {
        const fx = Math.cos(k.h);
        const fz = Math.sin(k.h);
        for (const o of this.racers) {
          if (o === r) continue;
          const dx = o.kart.x - k.x;
          const dz = o.kart.z - k.z;
          const along = dx * fx + dz * fz;
          const side = Math.abs(-dx * fz + dz * fx);
          if (along > 3 && along < 14 && side < 2.2) {
            behind = true;
            break;
          }
        }
      }
      k.draft = behind ? k.draft + dt : Math.max(0, k.draft - dt * 2);
    }
  }

  private updatePlaces(): void {
    if (this.opts.battle) {
      const order = [...this.racers].sort((a, b) => {
        if (a.out !== b.out) return a.out ? 1 : -1;
        if (a.out) return b.outAt - a.outAt;
        return b.balloons - a.balloons || b.pops - a.pops || a.id - b.id;
      });
      order.forEach((r, i) => (r.place = i + 1));
      return;
    }
    const order = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.dist - a.dist;
    });
    order.forEach((r, i) => (r.place = i + 1));
  }

  standings(): Racer[] {
    return [...this.racers].sort((a, b) => a.place - b.place);
  }
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
