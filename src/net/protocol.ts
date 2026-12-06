import type { Difficulty } from '../game/ai';
import type { KartState } from '../game/kart';
import type { Racer } from '../game/race';

/**
 * Wire protocol between the browser and the room server. JSON over one WebSocket.
 * The server is authoritative: clients send only their name, chosen preset, settings requests
 * and steering input. Everything about the race comes from the server.
 */

export const PROTOCOL = 1;
export const MAX_PLAYERS = 8;
export const SNAP_HZ = 20;
export const INPUT_HZ = 30;

export interface RoomSettings {
  laps: number;
  cpuFill: boolean;
  difficulty: Difficulty;
}

export interface LobbyPlayer {
  pid: string;
  name: string;
  look: number;
  ready: boolean;
  connected: boolean;
  host: boolean;
}

export type RoomState = 'lobby' | 'racing' | 'results';

export interface EntrantInfo {
  name: string;
  look: number;
  /** Player id for humans, null for CPUs. */
  pid: string | null;
  cpu: string | null;
}

export interface ResultRow {
  id: number;
  place: number;
  finishTime: number;
  lapTimes: number[];
}

export type C2S =
  | { t: 'create'; pid: string; name: string; look: number; assist: boolean; v: number }
  | { t: 'join'; code: string; pid: string; name: string; look: number; assist: boolean; v: number }
  | { t: 'ready'; ready: boolean }
  | { t: 'look'; look: number }
  | { t: 'settings'; settings: Partial<RoomSettings> }
  | { t: 'start' }
  | { t: 'lobby' }
  | { t: 'input'; seq: number; s: number; th: number; br: number; d: boolean }
  | { t: 'leave' }
  | { t: 'ping'; c: number };

export type S2C =
  | { t: 'room'; code: string; you: string; state: RoomState; players: LobbyPlayer[]; settings: RoomSettings }
  | { t: 'start'; seed: number; entrants: EntrantInfo[]; laps: number; difficulty: Difficulty; clock: number }
  | { t: 'snap'; clock: number; ack: number; r: number[][]; ev: [number, string][] }
  | { t: 'results'; rows: ResultRow[] }
  | { t: 'error'; code: 'no-room' | 'full' | 'started' | 'bad' | 'version' | 'busy'; msg: string }
  | { t: 'pong'; c: number; s: number };

// --- Snapshot packing: every field a kart needs to keep simulating, plus race progress. ---

const KART_KEYS = [
  'x', 'z', 'y', 'vy', 'h', 'speed', 'lat', 'airTime', 'trickSpin', 'driftDir', 'driftTime', 'tier', 'boost', 'boostTier',
  'draft', 'stuck', 'wallCooldown', 's', 'd', 'si', 'trackTx', 'trackTz', 'steerVis',
] as const satisfies readonly (keyof KartState)[];
const KART_FLAGS = ['air', 'hopping', 'trick', 'drifting', 'driftHeld', 'offroad'] as const satisfies readonly (keyof KartState)[];

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function packRacer(r: Racer): number[] {
  const k = r.kart;
  const out: number[] = KART_KEYS.map((key) => r3(k[key] as number));
  let flags = 0;
  KART_FLAGS.forEach((f, i) => k[f] && (flags |= 1 << i));
  if (r.finished) flags |= 1 << 10;
  if (r.ai && r.isPlayer && !r.finished) flags |= 1 << 11; // CPU stand-in for a disconnected human
  out.push(flags, r3(r.dist), r.cp, r.lap, r.place, r3(r.finishTime), r3(r.wrongWay), r.lapTimes.length, ...r.lapTimes.map(r3));
  return out;
}

/** Write a packed racer into a local racer (kart physics state and race progress). */
export function unpackRacer(a: number[], r: Racer, kartOnly = false): void {
  const k = r.kart as unknown as Record<string, number | boolean>;
  KART_KEYS.forEach((key, i) => (k[key] = a[i]));
  const n = KART_KEYS.length;
  const flags = a[n];
  KART_FLAGS.forEach((f, i) => (k[f] = !!(flags & (1 << i))));
  if (kartOnly) return;
  r.finished = !!(flags & (1 << 10));
  r.dist = a[n + 1];
  r.cp = a[n + 2];
  r.lap = a[n + 3];
  r.place = a[n + 4];
  r.finishTime = a[n + 5];
  r.wrongWay = a[n + 6];
  const laps = a[n + 7];
  r.lapTimes = a.slice(n + 8, n + 8 + laps);
}

export function standIn(a: number[]): boolean {
  return !!(a[KART_KEYS.length] & (1 << 11));
}

/** Index of the flags word in a packed racer. */
export const FLAGS = KART_KEYS.length;
export const FINISHED_BIT = 1 << 10;

export const FIELD = Object.fromEntries(KART_KEYS.map((k, i) => [k, i])) as Record<(typeof KART_KEYS)[number], number>;

/** Room codes avoid letters that are easy to confuse (I, L, O, 0, 1). */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;

export function cleanName(s: unknown): string {
  const t = String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
  return t || 'CapyRacer';
}
