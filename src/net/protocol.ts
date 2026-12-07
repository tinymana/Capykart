import type { Weather, WeatherPick } from '../game/weather';
import { isRude } from '../game/clean';
import type { Difficulty } from '../game/ai';
import type { KartState } from '../game/kart';
import { ITEM_IDS, OBJ_TYPES, type WorldObject } from '../game/items';
import type { RacerLook } from '../game/cosmetics';
import type { Racer } from '../game/race';

/**
 * Wire protocol between the browser and the room server. JSON over one WebSocket.
 * The server is authoritative: clients send only their name, chosen preset, settings requests
 * and steering input. Everything about the race comes from the server.
 */

export const PROTOCOL = 9;
export const MAX_PLAYERS = 8;
export const SNAP_HZ = 20;
export const INPUT_HZ = 30;

export interface RoomSettings {
  /** Course id (see src/game/courses.ts). */
  course: string;
  /** Speed class: 50, 100 or 150. */
  cc: 50 | 100 | 150 | 200;
  laps: number;
  cpuFill: boolean;
  difficulty: Difficulty;
  items: boolean;
  /** The host's weather choice ('auto' = a surprise each race; cosmetic only). */
  weather?: WeatherPick;
  /** Race or Balloon Battle (in an arena). */
  mode?: 'race' | 'battle';
  /** The weather the next race will have (the server rolls 'auto' in the lobby so everyone can preload it). */
  wx?: Weather;
}

export interface LobbyPlayer {
  pid: string;
  name: string;
  look: RacerLook;
  ready: boolean;
  connected: boolean;
  host: boolean;
}

export type RoomState = 'lobby' | 'racing' | 'results';

export interface EntrantInfo {
  name: string;
  look: RacerLook;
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
  | { t: 'create'; pid: string; name: string; look: RacerLook; assist: boolean; v: number }
  | { t: 'join'; code: string; pid: string; name: string; look: RacerLook; assist: boolean; v: number }
  | { t: 'ready'; ready: boolean }
  | { t: 'look'; look: RacerLook }
  | { t: 'settings'; settings: Partial<RoomSettings> }
  | { t: 'start' }
  | { t: 'lobby' }
  | { t: 'input'; seq: number; s: number; th: number; br: number; d: boolean; it?: boolean; ch?: boolean; bk?: boolean }
  | { t: 'leave' }
  /** The client has built the course and is ready for the countdown. */
  | { t: 'loaded' }
  /** A quick emote (0 squeak, 1 thumbs up, 2 sleepy, 3 party horn). */
  | { t: 'emote'; e: number }
  | { t: 'ping'; c: number };

export type S2C =
  | { t: 'room'; code: string; you: string; state: RoomState; players: LobbyPlayer[]; settings: RoomSettings }
  | { t: 'start'; seed: number; course: string; cc: 50 | 100 | 150 | 200; weather?: Weather; battle?: boolean; entrants: EntrantInfo[]; laps: number; difficulty: Difficulty; clock: number; items: boolean }
  | { t: 'snap'; clock: number; ack: number; r: number[][]; ev: [number, string][]; o: number[][]; b: number; c?: number }
  | { t: 'results'; rows: ResultRow[] }
  | { t: 'error'; code: 'no-room' | 'full' | 'started' | 'bad' | 'version' | 'busy'; msg: string }
  | { t: 'pong'; c: number; s: number };

// --- Snapshot packing: every field a kart needs to keep simulating, plus race progress. ---

const KART_KEYS = [
  'x', 'z', 'y', 'vy', 'h', 'speed', 'lat', 'airTime', 'trickSpin', 'driftDir', 'driftTime', 'tier', 'boost', 'boostTier',
  'draft', 'stuck', 'wallCooldown', 's', 'd', 'si', 'trackTx', 'trackTz', 'steerVis',
  'spin', 'slow', 'drowsy', 'boostMul', 'chillTime', 'rescue', 'coins',
] as const satisfies readonly (keyof KartState)[];
const KART_FLAGS = ['air', 'hopping', 'trick', 'drifting', 'driftHeld', 'offroad', 'inShortcut'] as const satisfies readonly (keyof KartState)[];

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function packRacer(r: Racer): number[] {
  const k = r.kart;
  const out: number[] = KART_KEYS.map((key) => r3(k[key] as number));
  let flags = 0;
  KART_FLAGS.forEach((f, i) => k[f] && (flags |= 1 << i));
  if (r.finished) flags |= 1 << 10;
  if (r.ai && r.isPlayer && !r.finished) flags |= 1 << 11; // CPU stand-in for a disconnected human
  const it = r.items;
  out.push(flags, r3(r.dist), r.cp, r.lap, r.place, r3(r.finishTime), r3(r.wrongWay));
  out.push(it.item ? ITEM_IDS.indexOf(it.item) : -1, it.uses, r3(it.roulette), r3(it.chill), r3(it.duck), r3(it.bubble), r3(it.stampede));
  out.push(r.balloons, r.out ? 1 : 0, r3(r.outAt), r.pops);
  out.push(r.lapTimes.length, ...r.lapTimes.map(r3));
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
  const it = r.items;
  it.item = a[n + 7] >= 0 ? ITEM_IDS[a[n + 7]] : null;
  it.uses = a[n + 8];
  it.roulette = a[n + 9];
  it.chill = a[n + 10];
  it.duck = a[n + 11];
  it.bubble = a[n + 12];
  it.stampede = a[n + 13];
  r.balloons = a[n + 14];
  r.out = a[n + 15] > 0;
  r.outAt = a[n + 16];
  r.pops = a[n + 17];
  const laps = a[n + 18];
  r.lapTimes = a.slice(n + 19, n + 19 + laps);
}

/** World objects: [type, s, d, y-offset flag, vs, vd, life, id, owner, target]. */
export function packObject(o: WorldObject): number[] {
  return [OBJ_TYPES.indexOf(o.type), r3(o.s), r3(o.d), r3(o.vs), r3(o.vd), r3(o.life), o.id, o.owner, o.target];
}

export function unpackObject(a: number[]): WorldObject {
  return { type: OBJ_TYPES[a[0]], s: a[1], d: a[2], vs: a[3], vd: a[4], life: a[5], id: a[6], owner: a[7], target: a[8], x: 0, y: 0, z: 0, arm: 0 };
}

export function packBoxes(boxes: { respawn: number }[]): number {
  let m = 0;
  boxes.forEach((b, i) => b.respawn <= 0 && (m |= 1 << i));
  return m;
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
  return t && !isRude(t) ? t : 'CapyRacer';
}
