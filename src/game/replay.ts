import { FINISHED_BIT, FLAGS, packBoxes, packObject, packRacer, unpackObject, unpackRacer } from '../net/protocol';
import type { Race } from './race';

/**
 * Replays: every kart, projectile, item box and coin recorded 20 times a second, so the last
 * race can be watched again from TV cameras (works for solo and online races alike, since it
 * records what was on screen). About 5 MB for a long eight-kart race; only the last race is kept.
 */

export const REPLAY_HZ = 20;
/** Start just before GO so the replay shows the launch. */
export const REPLAY_FROM = -1.2;
const MAX_FRAMES = REPLAY_HZ * 60 * 8;

export interface ReplayFrame {
  clock: number;
  /** Per racer: packed kart state + flags, then balloons, out and finish time. */
  k: Float32Array[];
  /** World objects: packed, then x, y, z. */
  o: number[][];
  boxes: number;
  coins: number;
}

export class ReplayRecorder {
  readonly frames: ReplayFrame[] = [];
  private next = REPLAY_FROM;

  add(race: Race, clock = race.clock): void {
    if (clock < this.next || this.frames.length >= MAX_FRAMES) return;
    this.next = Math.max(this.next + 1 / REPLAY_HZ, clock);
    const n = FLAGS + 1;
    this.frames.push({
      clock,
      k: race.racers.map((r) => {
        const a = new Float32Array(n + 3);
        a.set(packRacer(r).slice(0, n));
        a[n] = r.balloons;
        a[n + 1] = r.out ? 1 : 0;
        a[n + 2] = r.finishTime;
        // The drawn position includes any online smoothing offset.
        a[0] += r.ox;
        a[1] += r.oz;
        a[2] += r.oy;
        return a;
      }),
      o: race.pu ? race.pu.objects.map((o) => [...packObject(o), o.x, o.y, o.z]) : [],
      boxes: race.pu ? packBoxes(race.pu.boxes) : 0,
      coins: packBoxes(race.coins),
    });
  }

  get length(): number {
    return this.frames.length ? this.frames[this.frames.length - 1].clock - this.frames[0].clock : 0;
  }
}

const lerpAngle = (a: number, b: number, f: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * f;
};

/** Plays recorded frames back into a race's racers (positions interpolated between frames). */
export class ReplayPlayer {
  clock: number;
  readonly start: number;
  readonly end: number;
  private i = 0;

  constructor(readonly frames: ReplayFrame[]) {
    this.start = frames[0]?.clock ?? 0;
    this.end = frames[frames.length - 1]?.clock ?? 0;
    this.clock = this.start;
  }

  get done(): boolean {
    return this.clock >= this.end;
  }

  seek(clock: number): void {
    this.clock = Math.max(this.start, Math.min(this.end, clock));
    this.i = 0;
  }

  /** Write the state at the current clock into the race (for drawing only). */
  apply(race: Race): void {
    const F = this.frames;
    if (!F.length) return;
    while (this.i < F.length - 2 && F[this.i + 1].clock <= this.clock) this.i++;
    while (this.i > 0 && F[this.i].clock > this.clock) this.i--;
    const a = F[this.i];
    const b = F[Math.min(F.length - 1, this.i + 1)];
    const f = b.clock > a.clock ? Math.max(0, Math.min(1, (this.clock - a.clock) / (b.clock - a.clock))) : 0;
    const n = FLAGS + 1;
    race.racers.forEach((r, j) => {
      const ka = a.k[j];
      const kb = b.k[j];
      if (!ka) return;
      unpackRacer(Array.from(ka), r, true);
      const k = r.kart;
      k.events = [];
      if (kb) {
        k.x = ka[0] + (kb[0] - ka[0]) * f;
        k.z = ka[1] + (kb[1] - ka[1]) * f;
        k.y = ka[2] + (kb[2] - ka[2]) * f;
        k.h = lerpAngle(ka[4], kb[4], f);
        k.speed = ka[5] + (kb[5] - ka[5]) * f;
      }
      r.ox = r.oy = r.oz = 0;
      r.finished = !!(ka[FLAGS] & FINISHED_BIT);
      r.balloons = ka[n];
      r.out = ka[n + 1] > 0;
      r.finishTime = ka[n + 2];
    });
    const pu = race.pu;
    if (pu) {
      pu.objects = a.o.map((p) => Object.assign(unpackObject(p), { x: p[9], y: p[10], z: p[11] }));
      pu.boxes.forEach((bx, i) => (bx.respawn = a.boxes & (1 << i) ? 0 : 1));
    }
    race.coins.forEach((c, i) => (c.respawn = a.coins & (1 << i) ? 0 : 1));
  }
}
