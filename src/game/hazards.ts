import type { Track } from './track';

/**
 * Course hazards and shortcuts. Hazards are pure functions of the race clock (no randomness),
 * so the server, every client's prediction and the renderer all agree on where they are.
 *
 *  roller:   something rolls across the road (snowballs, coconuts, barrels…); jump over it.
 *  burst:    a patch of road erupts on a beat (lava, steam, geysers…), with a warning first.
 *  crossing: a herd / tram / laser sweeps across the road every so often, with a warning.
 */

export type HazardKind = 'roller' | 'burst' | 'crossing';

export interface Hazard {
  kind: HazardKind;
  /** What it looks like (renderer picks the model). */
  look: string;
  s: number;
  /** burst: lateral centre. roller/crossing: travel direction (+1 / -1). */
  d: number;
  /** Road half-width at the site. */
  half: number;
  phase: number;
}

export const HAZARD_THEME: Record<string, { kind: HazardKind; look: string }> = {
  coconut: { kind: 'roller', look: 'coconut' },
  jungle: { kind: 'crossing', look: 'stampede' },
  harbor: { kind: 'roller', look: 'barrel' },
  watermelon: { kind: 'roller', look: 'melon' },
  onsen: { kind: 'burst', look: 'steam' },
  snow: { kind: 'roller', look: 'snowball' },
  bamboo: { kind: 'burst', look: 'bamboo' },
  river: { kind: 'burst', look: 'geyser' },
  tokyo: { kind: 'crossing', look: 'tram' },
  city: { kind: 'crossing', look: 'bus' },
  disco: { kind: 'crossing', look: 'laser' },
  market: { kind: 'roller', look: 'cabbage' },
  volcano: { kind: 'burst', look: 'lava' },
  carnival: { kind: 'roller', look: 'beachball' },
  kitchen: { kind: 'burst', look: 'pan' },
  rainbow: { kind: 'burst', look: 'geyser' },
  crystal: { kind: 'burst', look: 'spike' },
  desert: { kind: 'roller', look: 'tumbleweed' },
  clouds: { kind: 'burst', look: 'lightning' },
  castle: { kind: 'burst', look: 'boulder' },
};

const ROLL_SPEED = 5.5;
const ROLL_R = 1.3;
const BURST_R = 3.2;
const BURST_PERIOD = 4.5;
const BURST_WARN = 1.4;
const BURST_ON = 0.8;
const CROSS_PERIOD = 11;
const CROSS_WARN = 2.2;
const CROSS_ON = 2.6;
const CROSS_LEN = 7;

export interface HazardState {
  /** Showing a warning (burst / crossing). */
  warn: boolean;
  /** Can hit right now. */
  active: boolean;
  /** Lateral position of the moving thing (roller, crossing) or the burst centre. */
  d: number;
  /** 0..1 through the warning or the active phase (for animation). */
  t: number;
}

const mod = (a: number, b: number) => ((a % b) + b) % b;

export function hazardState(h: Hazard, clock: number): HazardState {
  switch (h.kind) {
    case 'roller': {
      const span = 2 * h.half + 10;
      const p = mod(clock * ROLL_SPEED + h.phase * span, span);
      return { warn: false, active: true, d: h.d * (p - span / 2), t: p / span };
    }
    case 'burst': {
      const c = mod(clock + h.phase * BURST_PERIOD, BURST_PERIOD);
      if (c < BURST_WARN) return { warn: true, active: false, d: h.d, t: c / BURST_WARN };
      if (c < BURST_WARN + BURST_ON) return { warn: false, active: true, d: h.d, t: (c - BURST_WARN) / BURST_ON };
      return { warn: false, active: false, d: h.d, t: 0 };
    }
    case 'crossing': {
      const c = mod(clock + h.phase * CROSS_PERIOD, CROSS_PERIOD);
      const span = 2 * h.half + 2 * CROSS_LEN;
      if (c < CROSS_WARN) return { warn: true, active: false, d: -h.d * (span / 2), t: c / CROSS_WARN };
      if (c < CROSS_WARN + CROSS_ON) {
        const t = (c - CROSS_WARN) / CROSS_ON;
        return { warn: false, active: true, d: h.d * (t * span - span / 2), t };
      }
      return { warn: false, active: false, d: h.d * (span / 2), t: 1 };
    }
  }
}

/** Does this hazard hit a kart at track position (s, d)? Airborne karts sail over. */
export function hazardHits(h: Hazard, clock: number, s: number, d: number, air: boolean, trackLength: number): boolean {
  let ds = s - h.s;
  if (ds > trackLength / 2) ds -= trackLength;
  if (ds < -trackLength / 2) ds += trackLength;
  const st = hazardState(h, clock);
  if (!st.active) return false;
  switch (h.kind) {
    case 'roller':
      return !air && Math.abs(ds) < ROLL_R + 0.6 && Math.abs(d - st.d) < ROLL_R + 0.5;
    case 'burst':
      return Math.hypot(ds, d - st.d) < BURST_R && (!air || st.t < 0.5);
    case 'crossing':
      return !air && Math.abs(ds) < 3.2 && Math.abs(d - st.d) < CROSS_LEN / 2;
  }
}

export const HAZARD_SIZES = { ROLL_R, BURST_R, CROSS_LEN };

/**
 * Two hazard sites per course, on clear stretches away from the start, jumps, bridges, boost
 * pads and shortcut mouths. Deterministic from the layout.
 */
export function placeHazards(track: Track, avoid: number[]): Hazard[] {
  const theme = HAZARD_THEME[track.def.theme];
  if (!theme || track.def.arena) return [];
  const L = track.length;
  const out: Hazard[] = [];
  const clear = (s: number) => {
    for (let o = -14; o <= 14; o += 2) {
      const p = track.at(s + o);
      if (p.bridge || p.ramp) return false;
    }
    const ss = track.wrap(s);
    if (ss < 80 || ss > L - 40) return false;
    return [...track.pads.map((p) => p.s), ...avoid].every((a) => Math.abs(track.wrap(a - s + L / 2) - L / 2) > 30);
  };
  for (const f of [0.34, 0.7]) {
    let s = L * f;
    for (let k = 0; k < 80 && !clear(s); k++) s += 5;
    if (!clear(s)) continue;
    const half = track.at(s).w / 2;
    if (theme.kind === 'roller') {
      out.push({ kind: 'roller', look: theme.look, s, d: 1, half, phase: 0 });
      out.push({ kind: 'roller', look: theme.look, s: s + 9, d: -1, half, phase: 0.5 });
    } else if (theme.kind === 'burst') {
      // Two patches, one each side, on alternating beats, so there's always a way through.
      out.push({ kind: 'burst', look: theme.look, s, d: -half * 0.45, half, phase: 0 });
      out.push({ kind: 'burst', look: theme.look, s: s + 12, d: half * 0.45, half, phase: 0.5 });
    } else {
      out.push({ kind: 'crossing', look: theme.look, s, d: f < 0.5 ? 1 : -1, half, phase: f });
    }
  }
  return out;
}

// --- Shortcuts --------------------------------------------------------------------------

export interface Shortcut {
  /** Road distance of the mouth and the exit, and which side of the road they open on. */
  sa: number;
  sb: number;
  side: number;
  ax: number;
  az: number;
  ay: number;
  bx: number;
  bz: number;
  by: number;
  half: number;
  /** Road distance it skips, and its own length. */
  roadLen: number;
  len: number;
}

export const SHORTCUT_HALF = 3.6;

/**
 * Find the best hidden shortcut: a straight dirt path across the inside of a big bend, between
 * two gaps in the fence. It must stay well clear of every other part of the road, skip at least
 * twice its own length, keep the start line out of it, and join roads of similar height.
 */
export function findShortcut(track: Track): Shortcut | null {
  if (track.def.arena) return null;
  const S = track.samples;
  const n = S.length;
  const L = track.length;
  const sh = track.def.shoulder;
  let best: (Shortcut & { score: number }) | null = null;
  const edge = (i: number, side: number) => {
    const p = S[i];
    const o = side * (p.w / 2 + sh + 0.2);
    return { x: p.x + p.rx * o, z: p.z + p.rz * o, y: p.y };
  };
  for (let i = 60; i < n - 100; i += 3) {
    if (S[i].bridge || S[i].ramp) continue;
    for (const side of [-1, 1]) {
      const A = edge(i, side);
      for (let j = i + 50; j < Math.min(n - 40, i + 320); j += 3) {
        if (S[j].bridge || S[j].ramp) continue;
        const roadLen = S[j].s - S[i].s;
        const B = edge(j, side);
        const len = Math.hypot(B.x - A.x, B.z - A.z);
        if (len < 18 || len > 130 || len > roadLen * 0.72 || Math.abs(A.y - B.y) > 2) continue;
        const score = roadLen - len / 0.82;
        if (score < 15 || (best && score <= best.score)) continue;
        // Clearance: the path's middle must be well away from every bit of road (and kerb).
        let ok = true;
        for (let t = 0.12; t <= 0.88 && ok; t += 0.08) {
          const x = A.x + (B.x - A.x) * t;
          const z = A.z + (B.z - A.z) * t;
          for (let k = 0; k < n; k += 2) {
            const q = S[k];
            if (Math.hypot(q.x - x, q.z - z) < q.w / 2 + sh + SHORTCUT_HALF + 2) {
              ok = false;
              break;
            }
          }
          // Coconut Coast's hand-placed set pieces: keep out of the lagoon and the cliffs.
          const sc = track.def.scenery;
          if (ok && sc) {
            if (Math.hypot(x - sc.lagoon.x, z - sc.lagoon.z) < sc.lagoon.r + 8) ok = false;
            if (z > sc.waterfall.z - 12 && Math.abs(x - sc.waterfall.x) < 75) ok = false;
            if (z < sc.oceanZ + 4) ok = false;
          }
        }
        if (!ok) continue;
        best = { sa: S[i].s, sb: S[j].s, side, ax: A.x, az: A.z, ay: A.y, bx: B.x, bz: B.z, by: B.y, half: SHORTCUT_HALF, roadLen, len, score };
      }
    }
  }
  if (!best || best.sa < 50 || best.sb > L - 30) return null;
  const { score: _score, ...sc } = best;
  return sc;
}

/** Inside a shortcut's path? Returns the ground height there, or null. */
export function inShortcut(sc: Shortcut, x: number, z: number): number | null {
  const vx = sc.bx - sc.ax;
  const vz = sc.bz - sc.az;
  const l2 = vx * vx + vz * vz;
  const t = ((x - sc.ax) * vx + (z - sc.az) * vz) / l2;
  if (t < -0.06 || t > 1.06) return null;
  const tc = Math.max(0, Math.min(1, t));
  const dist = Math.hypot(x - (sc.ax + vx * tc), z - (sc.az + vz * tc));
  if (dist > sc.half) return null;
  return sc.ay + (sc.by - sc.ay) * tc;
}
