import { findShortcut, inShortcut, placeHazards, type Hazard, type Shortcut } from './hazards';
import { CatmullRomCurve3, Vector3 } from 'three';
import type { TrackDef } from './tracks';

/** One evenly spaced point along the road centre line. */
export interface Sample {
  s: number;
  x: number;
  y: number;
  z: number;
  /** Unit tangent (direction of travel) in the xz plane. */
  tx: number;
  tz: number;
  /** Unit vector to the right of travel in the xz plane. */
  rx: number;
  rz: number;
  w: number;
  /** Fractional control-point index this sample sits at. */
  ci: number;
  bridge: boolean;
  /** Part of a jump-ramp wedge. */
  ramp?: boolean;
  /** Signed heading change per metre (+ = turning right). */
  curv: number;
}

export interface Projection {
  /** Distance along the lap, 0..length. */
  s: number;
  /** Signed lateral offset from the centre line (+ = right). */
  d: number;
  /** Road height at this point. */
  y: number;
  w: number;
  bridge: boolean;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  /** Nearest sample index, used as the search hint next frame. */
  i: number;
}

export const SAMPLE_STEP = 1;
export const RAMP_RUN = 16;
export const RAMP_RISE = 2.4;

/** A boost pad on the road: centre distance along the lap and lateral offset. */
export interface BoostPad {
  s: number;
  d: number;
}
export const PAD_LEN = 6;
export const PAD_W = 3.6;

export class Track {
  readonly def: TrackDef;
  readonly samples: Sample[];
  readonly length: number;

  constructor(def: TrackDef) {
    this.def = def;
    const pts = def.points;
    const n = pts.length;
    const curve = new CatmullRomCurve3(
      pts.map((p) => new Vector3(p.x, p.y, p.z)),
      true,
      'centripetal',
    );

    // Dense parametric pass to measure arc length.
    const dense = 12000;
    const ts: number[] = [0];
    const lens: number[] = [0];
    let prev = curve.getPoint(0);
    let total = 0;
    for (let k = 1; k <= dense; k++) {
      const t = k / dense;
      const p = curve.getPoint(t);
      total += Math.hypot(p.x - prev.x, p.z - prev.z);
      ts.push(t);
      lens.push(total);
      prev = p;
    }
    const count = Math.round(total / SAMPLE_STEP);
    this.length = count * SAMPLE_STEP;
    const scale = total / this.length;

    const samples: Sample[] = [];
    let j = 0;
    for (let k = 0; k < count; k++) {
      const target = k * SAMPLE_STEP * scale;
      while (j < dense - 1 && lens[j + 1] < target) j++;
      const f = (target - lens[j]) / Math.max(1e-9, lens[j + 1] - lens[j]);
      const t = ts[j] + (ts[j + 1] - ts[j]) * f;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const tl = Math.hypot(tan.x, tan.z) || 1;
      const tx = tan.x / tl;
      const tz = tan.z / tl;
      const ci = t * n;
      const i0 = Math.floor(ci) % n;
      const i1 = (i0 + 1) % n;
      const fw = ci - Math.floor(ci);
      const w = pts[i0].w + (pts[i1].w - pts[i0].w) * fw;
      const bridge = def.bridges.some(([a, b]) => ci >= a && ci <= b);
      // Splines overshoot between control points; never dip the road below sea-level sand.
      const y = Math.max(Math.min(...pts.map((q) => q.y)), p.y);
      samples.push({ s: k * SAMPLE_STEP, x: p.x, y, z: p.z, tx, tz, rx: -tz, rz: tx, w, ci, bridge, curv: 0 });
    }
    for (let k = 0; k < count; k++) {
      const a = samples[(k - 1 + count) % count];
      const b = samples[(k + 1) % count];
      let da = Math.atan2(b.tz, b.tx) - Math.atan2(a.tz, a.tx);
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      samples[k].curv = da / (2 * SAMPLE_STEP);
    }
    // Jump ramps: a wedge on top of the road that rises over RAMP_RUN metres and ends in a lip.
    for (const ci of def.ramps) {
      let s0 = 0;
      let bd = Infinity;
      for (const smp of samples) if (Math.abs(smp.ci - ci) < bd) [bd, s0] = [Math.abs(smp.ci - ci), smp.s];
      s0 += 4;
      for (const smp of samples) {
        const back = s0 - smp.s;
        if (back >= 0 && back <= RAMP_RUN) {
          smp.y += RAMP_RISE * (1 - back / RAMP_RUN);
          smp.ramp = true;
        }
      }
    }
    this.samples = samples;
    this.pads = this.placePads();
    this.shortcut = findShortcut(this);
    this.hazards = placeHazards(this, this.shortcut ? [this.shortcut.sa, this.shortcut.sb] : []);
  }

  /** The course's hidden shortcut (a dirt path across a big bend), if it has one. */
  readonly shortcut: Shortcut | null;
  /** Themed hazards (rolling snowballs, lava bursts, crossing herds…). */
  readonly hazards: Hazard[];

  /** Ground height if (x, z) is on the shortcut path, else null. */
  shortcutAt(x: number, z: number): number | null {
    return this.shortcut ? inShortcut(this.shortcut, x, z) : null;
  }

  /** Boost pads: placed on straights (never on a ramp, bridge or the start), alternating lanes,
   *  plus one in the run-up to each jump. Deterministic from the layout. */
  readonly pads: BoostPad[];
  private placePads(): BoostPad[] {
    const S = this.samples;
    const n = S.length;
    const L = this.length;
    const pads: BoostPad[] = [];
    const ok = (s: number) => {
      for (let o = -PAD_LEN; o <= PAD_LEN + 8; o += 2) {
        const p = this.at(s + o);
        if (p.ramp || p.bridge || Math.abs(p.curv) > 0.02) return false;
      }
      const ss = this.wrap(s);
      return ss > 60 && ss < L - 30 && pads.every((q) => Math.abs(this.wrap(q.s - s + L / 2) - L / 2) > 90);
    };
    // Before each jump.
    for (let k = 0; k < n; k++) {
      if (S[k].ramp && !S[(k - 1 + n) % n].ramp) {
        for (let back = 22; back <= 40; back += 3) {
          const s = S[k].s - back;
          let fine = true;
          for (let o = -PAD_LEN; o <= PAD_LEN; o += 2) if (this.at(s + o).bridge || Math.abs(this.at(s + o).curv) > 0.03) fine = false;
          if (fine) {
            pads.push({ s: this.wrap(s), d: 0 });
            break;
          }
        }
      }
    }
    // Long straights, rated by how straight the next 60 m are.
    const scored = [];
    for (let k = 0; k < n; k += 4) {
      let c = 0;
      for (let o = 0; o < 60; o += 4) c += Math.abs(this.at(S[k].s + o).curv);
      scored.push({ s: S[k].s, c });
    }
    scored.sort((a, b) => a.c - b.c);
    let lane = 1;
    for (const { s } of scored) {
      if (pads.length >= 4) break;
      if (!ok(s)) continue;
      const w = this.at(s).w;
      pads.push({ s, d: lane * w * 0.22 });
      lane = -lane;
    }
    return pads.sort((a, b) => a.s - b.s);
  }

  /** The pad under (s, d), if any. */
  padAt(s: number, d: number): BoostPad | null {
    for (const p of this.pads) {
      let ds = s - p.s;
      if (ds > this.length / 2) ds -= this.length;
      if (ds < -this.length / 2) ds += this.length;
      if (Math.abs(ds) <= PAD_LEN / 2 && Math.abs(d - p.d) <= PAD_W / 2) return p;
    }
    return null;
  }

  wrap(s: number): number {
    const L = this.length;
    return ((s % L) + L) % L;
  }

  /** Interpolated centre-line sample at distance s. */
  at(s: number): Sample {
    const ss = this.wrap(s);
    const i = Math.floor(ss / SAMPLE_STEP);
    const a = this.samples[i % this.samples.length];
    const b = this.samples[(i + 1) % this.samples.length];
    const f = (ss - i * SAMPLE_STEP) / SAMPLE_STEP;
    const tx = a.tx + (b.tx - a.tx) * f;
    const tz = a.tz + (b.tz - a.tz) * f;
    const tl = Math.hypot(tx, tz) || 1;
    return {
      s: ss,
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      z: a.z + (b.z - a.z) * f,
      tx: tx / tl,
      tz: tz / tl,
      rx: -tz / tl,
      rz: tx / tl,
      w: a.w + (b.w - a.w) * f,
      ci: a.ci,
      bridge: a.bridge,
      curv: a.curv + (b.curv - a.curv) * f,
    };
  }

  /** Distance along the lap where the road passes a control-point index. */
  sAtIndex(ci: number): number {
    let best = 0;
    let bestD = Infinity;
    for (const smp of this.samples) {
      const d = Math.abs(smp.ci - ci);
      if (d < bestD) {
        bestD = d;
        best = smp.s;
      }
    }
    return best;
  }

  /** Total signed heading change over the next `span` metres from s. */
  turnAhead(s: number, from: number, span: number): number {
    let sum = 0;
    for (let k = from; k < from + span; k += SAMPLE_STEP) sum += this.at(s + k).curv * SAMPLE_STEP;
    return sum;
  }

  /**
   * Nearest point on the centre line to (x, z). With a hint (last frame's sample index) only a
   * window around it is searched, which keeps queries cheap and stops the bridge level from
   * snapping to a different part of the lap.
   */
  project(x: number, z: number, hint = -1): Projection {
    const S = this.samples;
    const n = S.length;
    let bi = 0;
    let bd = Infinity;
    if (hint < 0) {
      for (let k = 0; k < n; k++) {
        const d = (S[k].x - x) ** 2 + (S[k].z - z) ** 2;
        if (d < bd) {
          bd = d;
          bi = k;
        }
      }
    } else {
      for (let o = -40; o <= 40; o++) {
        const k = (hint + o + n) % n;
        const d = (S[k].x - x) ** 2 + (S[k].z - z) ** 2;
        if (d < bd) {
          bd = d;
          bi = k;
        }
      }
    }
    // Refine on the segment towards whichever neighbour the point lies along.
    const a = S[bi];
    const ahead = (x - a.x) * a.tx + (z - a.z) * a.tz;
    const i0 = ahead >= 0 ? bi : (bi - 1 + n) % n;
    const p0 = S[i0];
    const p1 = S[(i0 + 1) % n];
    const sx = p1.x - p0.x;
    const sz = p1.z - p0.z;
    const sl2 = sx * sx + sz * sz || 1;
    const f = Math.min(1, Math.max(0, ((x - p0.x) * sx + (z - p0.z) * sz) / sl2));
    const cx = p0.x + sx * f;
    const cz = p0.z + sz * f;
    const tx = p0.tx + (p1.tx - p0.tx) * f;
    const tz = p0.tz + (p1.tz - p0.tz) * f;
    const tl = Math.hypot(tx, tz) || 1;
    const rx = -tz / tl;
    const rz = tx / tl;
    return {
      s: this.wrap(p0.s + f * SAMPLE_STEP),
      d: (x - cx) * rx + (z - cz) * rz,
      y: p0.y + (p1.y - p0.y) * f,
      w: p0.w + (p1.w - p0.w) * f,
      bridge: p0.bridge,
      tx: tx / tl,
      tz: tz / tl,
      rx,
      rz,
      i: bi,
    };
  }
}
