import type { KartInput, KartState } from './kart';
import type { Track } from './track';

export type Difficulty = 'family' | 'easy' | 'normal' | 'hard' | 'championship';

export const DIFFICULTIES: { id: Difficulty; label: string; pace: number; drift: number }[] = [
  { id: 'family', label: 'Family', pace: 0.74, drift: 0.2 },
  { id: 'easy', label: 'Easy', pace: 0.84, drift: 0.45 },
  { id: 'normal', label: 'Normal', pace: 0.92, drift: 0.75 },
  { id: 'hard', label: 'Hard', pace: 0.97, drift: 0.92 },
  { id: 'championship', label: 'Championship', pace: 1, drift: 1 },
];

export interface CpuProfile {
  name: string;
  /** Preferred lane, -1 (left) .. +1 (right). */
  lane: number;
  /** Pace relative to the difficulty, around 1. */
  pace: number;
  /** How keenly they take the inside line. */
  apex: number;
  /** Chance per corner they commit to a drift. */
  drifter: number;
  /** Steering wobble. */
  sloppy: number;
  /** Heavier karts shove lighter ones out of the way (and pick up speed a little slower). */
  weight?: number;
}

/**
 * Follows a lookahead point on a lane of the racing line, cuts to the inside of corners,
 * drifts long corners for mini-turbos, and steers back from the barrier. No rubber-banding:
 * a CPU's pace only depends on its profile and the difficulty.
 */
export class CpuDriver {
  readonly profile: CpuProfile;
  paceScale: number;
  driftChance: number;
  private wantDrift = false;
  private decided = -1;
  private wobble = 0;
  private wobbleT = 0;

  /** Chance of a rocket start, higher on harder settings. */
  rocketChance = 0.3;
  constructor(profile: CpuProfile, difficulty: Difficulty) {
    this.profile = profile;
    const d = DIFFICULTIES.find((x) => x.id === difficulty) ?? DIFFICULTIES[2];
    this.rocketChance = 0.1 + d.drift * 0.45;
    this.paceScale = d.pace * profile.pace;
    this.driftChance = d.drift * profile.drifter;
  }

  drive(k: KartState, track: Track, dt: number, rand: () => number): KartInput {
    const look = Math.min(24, Math.max(7, k.speed * 0.6));
    const ahead = track.at(k.s + look);
    const turnSoon = track.turnAhead(k.s, 4, 40);
    const half = ahead.w / 2;
    const bias = Math.max(-1, Math.min(1, turnSoon * 1.6)) * this.profile.apex;
    const lane = Math.max(-0.8, Math.min(0.8, this.profile.lane * 0.45 + bias * 0.55)) * (half - 1.2);
    const tx = ahead.x + ahead.rx * lane;
    const tz = ahead.z + ahead.rz * lane;
    let dh = Math.atan2(tz - k.z, tx - k.x) - k.h;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;

    this.wobbleT -= dt;
    if (this.wobbleT <= 0) {
      this.wobbleT = 0.6 + rand() * 1.2;
      this.wobble = (rand() * 2 - 1) * this.profile.sloppy;
    }
    let steer = Math.max(-1, Math.min(1, dh * 2.4 + this.wobble));

    // Pull back from the shoulder.
    const edge = track.at(k.s).w / 2;
    if (Math.abs(k.d) > edge + 1) steer = Math.max(-1, Math.min(1, steer - Math.sign(k.d) * 0.6));

    // Drift long corners: decide once per corner, hold while it keeps turning.
    const corner = Math.abs(turnSoon) > 0.6 && k.speed > 15 && !k.offroad;
    if (!this.wantDrift && corner && this.decided !== Math.floor(k.s / 30)) {
      this.decided = Math.floor(k.s / 30);
      this.wantDrift = rand() < this.driftChance;
    }
    if (this.wantDrift) {
      const still = Math.abs(track.turnAhead(k.s, 0, 22)) > 0.22;
      if (k.drifting && (!still || k.tier >= 3 || Math.abs(dh) > 1.1)) this.wantDrift = false;
      if (!k.drifting && !k.hopping && !k.air && !corner) this.wantDrift = false;
      if (!k.drifting && !k.hopping) steer = Math.sign(turnSoon) * Math.max(0.6, Math.abs(steer));
    }

    const throttle = Math.abs(dh) > 1 && k.speed > 12 ? 0.25 : 1;
    return { steer, throttle, brake: 0, drift: this.wantDrift };
  }
}

/** CPU rivals. Quick Race uses the first four; online rooms fill empty seats in this order. */
export const CPU_ROSTER: CpuProfile[] = [
  { name: 'Captain Capy', lane: -0.2, pace: 1.0, apex: 0.9, drifter: 1.0, sloppy: 0.04 },
  { name: 'Sir Chillsworth', lane: 0.4, pace: 0.995, apex: 1.0, drifter: 0.95, sloppy: 0.02 },
  { name: 'Coconut Carl', lane: -0.6, pace: 1.01, apex: 0.6, drifter: 0.7, sloppy: 0.12 },
  { name: 'Princess Pebbles', lane: 0.7, pace: 0.985, apex: 1.0, drifter: 1.0, sloppy: 0.03 },
  { name: 'Turbo Tina', lane: 0.1, pace: 1.02, apex: 0.5, drifter: 0.6, sloppy: 0.14 },
  { name: 'Sleepy Steve', lane: -0.4, pace: 0.99, apex: 0.7, drifter: 0.5, sloppy: 0.18 },
  { name: 'Big Boy', lane: 0.5, pace: 0.975, apex: 0.8, drifter: 0.8, sloppy: 0.06, weight: 1.45 },
];
