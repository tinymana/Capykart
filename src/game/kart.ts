import { COIN_SPEED } from './items';
import type { Track } from './track';

/**
 * Arcade kart model. Pure data in, pure data out: no rendering, no DOM, so it runs the same in
 * the browser, in tests and (later) on the multiplayer server.
 *
 * The kart is a point on the track surface with a heading, a forward speed and a lateral slip
 * speed. Drifting lowers grip, swings the heading further than the motion, and charges a
 * three-stage mini-turbo. Height follows the road; when the road falls away faster than gravity
 * the kart leaves the ground, and a drift press in the air is a trick that pays out on landing.
 */

export interface KartInput {
  /** -1 full left .. +1 full right. */
  steer: number;
  /** 0..1 */
  throttle: number;
  /** 0..1, also reverse when stopped. */
  brake: number;
  /** Hop / drift / trick button held. */
  drift: boolean;
  /** Use-item button held (the race acts on the press). */
  item?: boolean;
  /** Chill Mode button held. */
  chill?: boolean;
  /** Aiming back (brake, down or stick down): items are thrown behind. */
  back?: boolean;
}

export const NO_INPUT: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false };

export interface KartStats {
  name: string;
  /** m/s */
  maxSpeed: number;
  /** m/s² at standstill */
  accel: number;
  /** rad/s at full lock */
  turn: number;
  /** rad/s while drifting at full tightness */
  driftTurn: number;
  /** 0.5..1.5, how quickly lateral slip is killed */
  traction: number;
  /** 0.5..1.5, who wins a bump */
  weight: number;
  /** 0.8..1.2, multiplies boost duration */
  boostEfficiency: number;
}

/** The balanced starter kart. Every Phase 1 racer drives one. */
export const CHILLMOBILE: KartStats = {
  name: 'The Chillmobile',
  maxSpeed: 27,
  accel: 17,
  turn: 2.05,
  driftTurn: 2.25,
  traction: 1,
  weight: 1,
  boostEfficiency: 1,
};

export type KartEvent =
  | 'hop'
  | 'drift-start'
  | 'tier1'
  | 'tier2'
  | 'tier3'
  | 'boost1'
  | 'boost2'
  | 'boost3'
  | 'boost-pad'
  | 'boost-rocket'
  | 'stall'
  | 'airborne'
  | 'trick'
  | 'land'
  | 'trick-boost'
  | 'wall'
  | 'bump'
  | 'respawn'
  | 'rescued'
  | 'hazard';

export interface KartState {
  x: number;
  z: number;
  y: number;
  vy: number;
  /** Heading in radians; forward = (cos h, sin h) in xz. Increasing h turns right. */
  h: number;
  /** Forward speed, m/s (negative = reversing). */
  speed: number;
  /** Lateral slip speed along the kart's right vector, m/s. */
  lat: number;
  air: boolean;
  airTime: number;
  hopping: boolean;
  trick: boolean;
  trickSpin: number;
  drifting: boolean;
  driftDir: number;
  driftTime: number;
  tier: number;
  boost: number;
  boostTier: number;
  driftHeld: boolean;
  offroad: boolean;
  /** Seconds spent slipstreaming the kart ahead. */
  draft: number;
  /** Seconds below walking pace while trying to drive (for automatic recovery). */
  stuck: number;
  wallCooldown: number;
  /** Seconds before the same boost pad can fire again. */
  padCooldown: number;
  /** On a shortcut path (no fences there; progress may jump ahead). */
  inShortcut: boolean;
  /** Being carried back by the Rescue Pelican (seconds left); the kart waits meanwhile. */
  rescue: number;
  /** Track coins held (0–10): each adds a little top speed. */
  coins: number;
  /** Track projection cache. */
  s: number;
  d: number;
  si: number;
  trackTx: number;
  trackTz: number;
  /** Smoothed steering for animation. */
  steerVis: number;
  /** Seconds left spinning out after a hit (no control). */
  spin: number;
  /** Seconds left frozen (Chill Freeze) and drowsy (Sleepy Cloud). */
  slow: number;
  drowsy: number;
  /** Top-speed multiplier for the current boost (drift/trick boosts and the Golden Orange differ). */
  boostMul: number;
  /** Seconds left in Chill Mode. */
  chillTime: number;
  events: KartEvent[];
}

export interface StepOptions {
  /** Nudge the steering away from the barrier when drifting wide (younger players). */
  assist: boolean;
  /** Respawn automatically after being stuck. */
  autoRecover: boolean;
}

export const GRAVITY = 24;
export const HOP_SPEED = 4.2;
export const DRIFT_TIERS = [0.75, 1.6, 2.6];
export const BOOST_TIME = [0, 0.55, 0.95, 1.45];
export const BOOST_FACTOR = 1.32;
export const PAD_BOOST = 0.9;
/** Rocket start: press the gas in this window of the countdown (seconds before GO). */
export const ROCKET_WINDOW: [number, number] = [-1.45, -0.35];
export const MIN_DRIFT_SPEED = 9;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export function createKart(track: Track, s: number, d: number): KartState {
  const smp = track.at(s);
  const k: KartState = {
    x: smp.x + smp.rx * d,
    z: smp.z + smp.rz * d,
    y: smp.y,
    vy: 0,
    h: Math.atan2(smp.tz, smp.tx),
    speed: 0,
    lat: 0,
    air: false,
    airTime: 0,
    hopping: false,
    trick: false,
    trickSpin: 0,
    padCooldown: 0,
    inShortcut: false,
    rescue: 0,
    coins: 0,
    drifting: false,
    driftDir: 0,
    driftTime: 0,
    tier: 0,
    boost: 0,
    boostTier: 0,
    driftHeld: false,
    offroad: false,
    draft: 0,
    stuck: 0,
    wallCooldown: 0,
    s: smp.s,
    d,
    si: -1,
    trackTx: smp.tx,
    trackTz: smp.tz,
    steerVis: 0,
    spin: 0,
    slow: 0,
    drowsy: 0,
    boostMul: BOOST_FACTOR,
    chillTime: 0,
    events: [],
  };
  const p = track.project(k.x, k.z);
  k.si = p.i;
  return k;
}

export function respawn(k: KartState, track: Track, back = 12): void {
  const smp = track.at(k.s - back);
  k.x = smp.x;
  k.z = smp.z;
  k.y = smp.y + 0.5;
  k.vy = 0;
  k.h = Math.atan2(smp.tz, smp.tx);
  k.speed = 0;
  k.lat = 0;
  k.air = true;
  k.airTime = 0;
  k.hopping = false;
  k.trick = false;
  k.drifting = false;
  k.tier = 0;
  k.driftTime = 0;
  k.boost = 0;
  k.stuck = 0;
  k.spin = 0;
  k.si = track.project(k.x, k.z).i;
  k.inShortcut = false;
  // The Rescue Pelican carries the kart back; it waits in the beak for a moment.
  k.rescue = RESCUE_TIME;
  k.events.push('respawn');
}

export const RESCUE_TIME = 1.4;
export const SHORTCUT_SPEED = 0.82;

function endDrift(k: KartState, stats: KartStats): void {
  if (k.tier > 0) {
    k.boost = Math.max(k.boost, BOOST_TIME[k.tier] * stats.boostEfficiency);
    k.boostMul = Math.max(k.boost > BOOST_TIME[k.tier] ? k.boostMul : 0, BOOST_FACTOR);
    k.boostTier = k.tier;
    k.events.push(k.tier === 1 ? 'boost1' : k.tier === 2 ? 'boost2' : 'boost3');
  }
  k.drifting = false;
  k.driftDir = 0;
  k.driftTime = 0;
  k.tier = 0;
}

export function stepKart(k: KartState, input: KartInput, dt: number, track: Track, stats: KartStats, opts: StepOptions): void {
  k.events.length = 0;
  if (k.rescue > 0) {
    // Hanging from the Rescue Pelican: no driving until it lets go.
    k.rescue = Math.max(0, k.rescue - dt);
    k.speed = 0;
    k.lat = 0;
    k.vy = 0;
    k.driftHeld = input.drift;
    if (k.rescue === 0) k.events.push('rescued');
    return;
  }
  const pressed = input.drift && !k.driftHeld;
  k.driftHeld = input.drift;
  k.wallCooldown = Math.max(0, k.wallCooldown - dt);

  // --- Power-up effects on the kart ---
  k.slow = Math.max(0, k.slow - dt);
  k.drowsy = Math.max(0, k.drowsy - dt);
  k.chillTime = Math.max(0, k.chillTime - dt);
  if (k.spin > 0) {
    k.spin = Math.max(0, k.spin - dt);
    if (k.drifting) {
      k.drifting = false;
      k.tier = 0;
      k.driftTime = 0;
    }
    k.boost = 0;
    input = { steer: 0, throttle: 0, brake: 0, drift: false };
    if (!k.air) k.speed -= Math.sign(k.speed) * Math.min(Math.abs(k.speed), 20 * dt);
  }

  // --- Steering assist: never let a young player grind along the barrier. ---
  let steer = clamp(input.steer, -1, 1);
  if (opts.assist) {
    const edge = track.project(k.x, k.z, k.si);
    const half = edge.w / 2;
    const out = Math.sign(k.d);
    const fx = Math.cos(k.h);
    const fz = Math.sin(k.h);
    const heading = (fx * edge.rx + fz * edge.rz) * out; // >0 = pointing at the nearest edge
    if (Math.abs(k.d) > half - 1.5 && heading > 0.05) steer = clamp(steer - out * (0.35 + heading), -1, 1);
  }
  k.steerVis += (steer - k.steerVis) * Math.min(1, dt * 10);

  // --- Speed ---
  let top = stats.maxSpeed * (1 + COIN_SPEED * k.coins);
  // Shortcut paths are packed dirt: slower than the road, much faster than the grass.
  if (k.inShortcut) {
    if (!k.air && k.boost <= 0) top *= SHORTCUT_SPEED;
  } else if (k.offroad && !k.air && k.boost <= 0) top *= 0.55;
  if (k.draft > 1) top *= 1.07;
  if (k.chillTime > 0) top *= 1.12;
  if (k.drowsy > 0) top *= 0.85;
  if (k.slow > 0) top *= 0.55;
  const accel = stats.accel * (k.drowsy > 0 ? 0.45 : 1);
  if (k.boost > 0) {
    top = stats.maxSpeed * k.boostMul * (1 + COIN_SPEED * k.coins);
    k.boost -= dt;
    if (k.boost <= 0) {
      k.boost = 0;
      k.boostTier = 0;
      k.boostMul = BOOST_FACTOR;
    }
  }
  if (!k.air) {
    if (k.boost > 0) {
      k.speed = Math.min(top, k.speed + 34 * dt);
    } else if (input.throttle > 0 && k.speed < top) {
      k.speed += accel * input.throttle * (1 - k.speed / top) * dt + (k.speed < 0 ? 12 * dt : 0);
    }
    if (input.brake > 0) {
      if (k.speed > 0.5) k.speed -= 30 * input.brake * dt;
      else if (input.throttle <= 0) k.speed = Math.max(-8, k.speed - 10 * input.brake * dt);
    }
    if (input.throttle <= 0 && input.brake <= 0 && k.boost <= 0) {
      const drag = Math.min(Math.abs(k.speed), 5 * dt);
      k.speed -= Math.sign(k.speed) * drag;
    }
    if (k.speed > top) k.speed -= (k.speed - top) * (k.offroad ? 3 : 1.4) * dt;
  }

  // --- Hop, drift, trick ---
  if (pressed) {
    if (!k.air && k.speed > 4) {
      k.vy = HOP_SPEED;
      k.air = true;
      k.airTime = 0;
      k.hopping = true;
      k.events.push('hop');
    } else if (k.air && !k.hopping && !k.trick && k.airTime > 0.08) {
      k.trick = true;
      k.trickSpin = 0;
      k.events.push('trick');
    }
  }
  if (k.drifting) {
    const tight = steer * k.driftDir; // +1 into the corner, -1 countersteering
    if (!k.offroad) k.driftTime += dt * (0.8 + 0.5 * Math.max(0, tight));
    while (k.tier < 3 && k.driftTime >= DRIFT_TIERS[k.tier]) {
      k.tier++;
      k.events.push(k.tier === 1 ? 'tier1' : k.tier === 2 ? 'tier2' : 'tier3');
    }
    if (!input.drift || k.speed < MIN_DRIFT_SPEED * 0.7) endDrift(k, stats);
  }

  // --- Heading ---
  const speedFactor = clamp(Math.abs(k.speed) / 9, 0, 1) * (1 - 0.32 * clamp(k.speed / stats.maxSpeed, 0, 1));
  let rate: number;
  if (k.drifting) {
    const tight = steer * k.driftDir;
    rate = k.driftDir * stats.driftTurn * (0.42 + 0.58 * ((tight + 1) / 2));
  } else {
    rate = steer * stats.turn * speedFactor * Math.sign(k.speed || 1);
  }
  if (k.air && !k.hopping) rate *= 0.3;
  if (k.chillTime > 0) rate *= 1.15;
  k.h += rate * dt;
  if (k.trick) k.trickSpin = Math.min(Math.PI * 2, k.trickSpin + dt * 14);

  // --- Slip ---
  const targetLat = k.drifting ? -k.driftDir * Math.abs(k.speed) * 0.2 : 0;
  const grip = (k.drifting ? 3 : 9) * stats.traction;
  k.lat += (targetLat - k.lat) * Math.min(1, grip * dt);

  // --- Move ---
  const fx = Math.cos(k.h);
  const fz = Math.sin(k.h);
  k.x += (fx * k.speed - fz * k.lat) * dt;
  k.z += (fz * k.speed + fx * k.lat) * dt;

  // --- Track: shoulders and barriers ---
  // On a shortcut the nearest bit of road can be far along the lap, so search the whole track.
  const scY = track.shortcut ? track.shortcutAt(k.x, k.z) : null;
  k.inShortcut = scY !== null;
  const p = track.project(k.x, k.z, scY !== null ? -1 : k.si);
  k.si = p.i;
  k.s = p.s;
  k.d = p.d;
  // Boost pads: a short, strong kick whenever the wheels touch one.
  k.padCooldown = Math.max(0, k.padCooldown - dt);
  if (!k.air && k.spin <= 0 && k.padCooldown <= 0 && track.pads.length && track.padAt(k.s, k.d)) {
    k.boost = Math.max(k.boost, PAD_BOOST);
    k.boostMul = Math.max(k.boost > PAD_BOOST ? k.boostMul : 0, 1.4);
    k.boostTier = Math.max(k.boostTier, 2);
    k.speed = Math.max(k.speed, stats.maxSpeed * 1.05);
    k.padCooldown = 0.5;
    k.events.push('boost-pad');
  }
  k.trackTx = p.tx;
  k.trackTz = p.tz;
  const half = p.w / 2;
  const wall = p.bridge ? half + 0.6 : half + track.def.shoulder;
  k.offroad = Math.abs(p.d) > half + 0.4;
  if (scY === null && Math.abs(p.d) > wall - 0.7) {
    const side = Math.sign(p.d);
    const over = Math.abs(p.d) - (wall - 0.7);
    k.x -= p.rx * side * over;
    k.z -= p.rz * side * over;
    k.d = side * (wall - 0.7);
    const into = (fx * p.rx + fz * p.rz) * side; // how square-on we hit it
    if (into > 0) {
      const tangentH = Math.atan2(p.tz, p.tx) + (k.speed < 0 ? Math.PI : 0);
      let dh = tangentH - k.h;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      k.h += dh * Math.min(1, 0.6 + into * 0.4);
      k.speed *= 1 - 0.45 * into;
      if (into > 0.25 && k.wallCooldown <= 0) {
        k.events.push('wall');
        k.wallCooldown = 0.4;
        if (k.drifting && into > 0.5) endDrift(k, stats);
      }
    }
    k.lat = 0;
  }

  // --- Height: follow the road (or the shortcut path), leave it when it falls away ---
  const ground = scY ?? p.y;
  if (!k.air) {
    const cand = k.y + k.vy * dt - 0.5 * GRAVITY * dt * dt;
    if (cand > ground + 0.06 && k.vy > 1.2) {
      k.air = true;
      k.airTime = 0;
      k.y = cand;
      k.vy -= GRAVITY * dt;
      k.events.push('airborne');
    } else {
      k.vy = (ground - k.y) / dt;
      k.y = ground;
    }
  } else {
    k.airTime += dt;
    k.y += k.vy * dt;
    k.vy -= GRAVITY * dt;
    if (k.y <= ground) {
      const wasHop = k.hopping;
      if (k.airTime > 0.35) k.events.push('land');
      if (k.trick) {
        k.boost = Math.max(k.boost, 0.8 * stats.boostEfficiency);
        k.boostMul = Math.max(k.boostMul, BOOST_FACTOR);
        k.boostTier = 2;
        k.events.push('trick-boost');
      }
      k.y = ground;
      k.vy = 0;
      k.air = false;
      k.hopping = false;
      k.trick = false;
      k.trickSpin = 0;
      if (wasHop && input.drift && !k.drifting && Math.abs(steer) > 0.2 && k.speed > MIN_DRIFT_SPEED && !k.offroad) {
        k.drifting = true;
        k.driftDir = Math.sign(steer);
        k.driftTime = 0;
        k.tier = 0;
        k.events.push('drift-start');
      }
    }
  }

  // --- Automatic recovery ---
  const trying = input.throttle > 0 || input.brake > 0;
  if (trying && Math.abs(k.speed) < 1.5 && !k.air) k.stuck += dt;
  else k.stuck = Math.max(0, k.stuck - dt * 2);
  if (k.y < ground - 6 || (opts.autoRecover && k.stuck > 2.5)) respawn(k, track);
}
