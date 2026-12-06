import type { RacerLook } from './cosmetics';
import type { Track } from './track';

/**
 * Time Trial ghosts: a run recorded at 20 frames a second as position + heading, packed into
 * 16-bit integers and base64 (about 30 KB for a 3-lap run). The same code reads ghosts on the
 * client and checks uploaded ones on the server.
 */

export const GHOST_HZ = 20;
const XZ = 50; // 2 cm steps, ±655 m
const YQ = 100; // 1 cm steps
const HQ = 10000; // heading in 1/10000 rad

export interface GhostData {
  v: 1;
  /** Course key (course id, plus @50 / @150 for other speed classes). */
  course: string;
  name: string;
  /** Race time from GO to the finish, seconds. */
  time: number;
  laps: number[];
  look: RacerLook;
  /** base64 of Int16 [x, y, z, h] per frame, starting at GO. */
  frames: string;
}

export interface GhostPose {
  x: number;
  y: number;
  z: number;
  h: number;
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export class GhostRecorder {
  private data: number[] = [];
  private next = 0;

  /** Call after every simulation step with the race clock (from GO) and the kart. */
  add(clock: number, k: GhostPose): void {
    while (clock >= this.next) {
      this.data.push(Math.round(k.x * XZ), Math.round(k.y * YQ), Math.round(k.z * XZ), Math.round(wrapAngle(k.h) * HQ));
      this.next += 1 / GHOST_HZ;
    }
  }

  finish(meta: Omit<GhostData, 'v' | 'frames'>): GhostData {
    const arr = new Int16Array(this.data.map((v) => Math.max(-32768, Math.min(32767, v))));
    return { v: 1, ...meta, frames: toB64(new Uint8Array(arr.buffer)) };
  }
}

export function decodeFrames(b64: string): Int16Array | null {
  try {
    const bytes = fromB64(b64);
    if (bytes.length % 8) return null;
    return new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
  } catch {
    return null;
  }
}

export class GhostPlayer {
  readonly frames: Int16Array;
  readonly count: number;
  constructor(readonly data: GhostData) {
    this.frames = decodeFrames(data.frames) ?? new Int16Array(4);
    this.count = this.frames.length / 4;
  }

  /** Pose at race time t (seconds from GO); holds the first/last frame outside the run. */
  at(t: number, out: GhostPose): GhostPose {
    const f = Math.max(0, Math.min(this.count - 1, t * GHOST_HZ));
    const i = Math.min(this.count - 1, Math.floor(f));
    const j = Math.min(this.count - 1, i + 1);
    const a = f - i;
    const F = this.frames;
    out.x = (F[i * 4] + (F[j * 4] - F[i * 4]) * a) / XZ;
    out.y = (F[i * 4 + 1] + (F[j * 4 + 1] - F[i * 4 + 1]) * a) / YQ;
    out.z = (F[i * 4 + 2] + (F[j * 4 + 2] - F[i * 4 + 2]) * a) / XZ;
    const h0 = F[i * 4 + 3] / HQ;
    out.h = h0 + wrapAngle(F[j * 4 + 3] / HQ - h0) * a;
    return out;
  }

  get done(): number {
    return this.count / GHOST_HZ;
  }
}

/**
 * Server-side sanity check of an uploaded run: the frame count matches the time, no frame jumps
 * further than a boosted kart can go (a few respawns allowed), and the path actually covers the
 * laps around this course from the start line.
 */
export function checkGhost(g: GhostData, track: Track, maxSpeed: number, laps = 3): string | null {
  const F = decodeFrames(g.frames);
  if (!F) return 'frames';
  const n = F.length / 4;
  if (Math.abs(n / GHOST_HZ - g.time) > 1.2) return 'length';
  // Laps are timed line to line; the race time also includes the roll up to the line from the grid.
  const sum = Array.isArray(g.laps) ? g.laps.reduce((a, b) => a + Number(b), 0) : 0;
  if (!Array.isArray(g.laps) || g.laps.length !== laps || sum > g.time + 0.05 || sum < g.time - 4) return 'laps';
  const step = (maxSpeed * 1.25) / GHOST_HZ + 0.3;
  let jumps = 0;
  let progress = 0;
  let si = -1;
  let prevS = 0;
  for (let i = 0; i < n; i++) {
    const x = F[i * 4] / XZ;
    const z = F[i * 4 + 2] / XZ;
    if (i > 0) {
      const d = Math.hypot(x - F[(i - 1) * 4] / XZ, z - F[(i - 1) * 4 + 2] / XZ);
      if (d > step && ++jumps > 6) return 'speed';
    }
    const p = track.project(x, z, si < 0 ? undefined : si);
    if (si >= 0) {
      let ds = p.s - prevS;
      if (ds < -track.length / 2) ds += track.length;
      if (ds > track.length / 2) ds -= track.length;
      if (Math.abs(ds) < 40) progress += ds;
    }
    si = p.i;
    prevS = p.s;
  }
  if (progress < laps * track.length - 60) return 'distance';
  return null;
}
