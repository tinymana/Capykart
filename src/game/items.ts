import type { Track } from './track';

/**
 * Power-ups: the item catalogue, place-weighted odds, item boxes and world objects
 * (projectiles and hazards). Pure data and maths; Race applies them.
 * All effects are humorous and non-violent: karts spin out, get sleepy or slip, nobody is hurt.
 */

export type ItemId =
  | 'orange' | 'coconut' | 'slick' | 'duck' | 'bubble' | 'golden'
  | 'pelican' | 'stampede' | 'bananas' | 'sleepy' | 'bamboo' | 'freeze';

export interface ItemDef {
  id: ItemId;
  name: string;
  /** How many presses it lasts. */
  uses: number;
  kind: 'attack' | 'drop' | 'defend' | 'boost' | 'area';
  blurb: string;
}

export const ITEM_LIST: ItemDef[] = [
  { id: 'orange', name: 'Orange Bomb', uses: 1, kind: 'attack', blurb: 'Rolls ahead and bursts in a cloud of citrus' },
  { id: 'coconut', name: 'Coconut Cannon', uses: 1, kind: 'attack', blurb: 'Bounces down the track, fence to fence' },
  { id: 'slick', name: 'Watermelon Slick', uses: 1, kind: 'drop', blurb: 'A slippery puddle left behind you' },
  { id: 'duck', name: 'Emotional Support Duck', uses: 1, kind: 'defend', blurb: 'Takes one hit for you' },
  { id: 'bubble', name: 'Hot Spring Shield', uses: 1, kind: 'defend', blurb: 'A warm bubble: nothing gets through for a while' },
  { id: 'golden', name: 'Golden Orange', uses: 1, kind: 'boost', blurb: 'A huge burst of speed' },
  { id: 'pelican', name: 'Pelican Patrol', uses: 1, kind: 'attack', blurb: 'Swoops on the racer ahead of you' },
  { id: 'stampede', name: 'Capy Stampede', uses: 1, kind: 'boost', blurb: 'Charge with the herd, clearing everything in the way' },
  { id: 'bananas', name: 'Banana Bunch', uses: 3, kind: 'drop', blurb: 'Three slippery bananas' },
  { id: 'sleepy', name: 'Sleepy Cloud', uses: 1, kind: 'area', blurb: 'Everyone ahead gets drowsy' },
  { id: 'bamboo', name: 'Bamboo Barrage', uses: 3, kind: 'attack', blurb: 'Three bamboo shots, straight ahead' },
  { id: 'freeze', name: 'Chill Freeze', uses: 1, kind: 'area', blurb: 'Racers near you slow right down' },
];
export const ITEMS = Object.fromEntries(ITEM_LIST.map((d) => [d.id, d])) as Record<ItemId, ItemDef>;
export const ITEM_IDS = ITEM_LIST.map((d) => d.id);

/**
 * Odds by race position. The leader mostly gets defence and drops; the back of the pack gets
 * the comeback items. Columns: leader, front half, back half, last.
 */
const ODDS: Record<ItemId, [number, number, number, number]> = {
  orange: [6, 10, 8, 4],
  coconut: [10, 12, 8, 4],
  slick: [16, 8, 3, 0],
  duck: [16, 8, 4, 2],
  bubble: [6, 6, 6, 4],
  golden: [0, 4, 10, 14],
  pelican: [0, 6, 12, 12],
  stampede: [0, 0, 6, 14],
  bananas: [18, 10, 4, 0],
  sleepy: [0, 2, 8, 14],
  bamboo: [8, 12, 10, 6],
  freeze: [2, 6, 8, 6],
};

export function rollItem(place: number, field: number, rand: () => number): ItemId {
  const col = place <= 1 ? 0 : place === field ? 3 : place <= Math.ceil(field / 2) ? 1 : 2;
  const total = ITEM_IDS.reduce((t, id) => t + ODDS[id][col], 0);
  let r = rand() * total;
  for (const id of ITEM_IDS) {
    r -= ODDS[id][col];
    if (r < 0) return id;
  }
  return 'bananas';
}

export interface ItemBox {
  s: number;
  d: number;
  x: number;
  y: number;
  z: number;
  /** Seconds until it reappears (0 = available). */
  respawn: number;
}

export const BOX_RADIUS = 2.0;
export const BOX_RESPAWN = 3;
export const ROULETTE = 1.1;

/** Rows of five boxes across the road at a few points around the lap (not on the bridge or ramp). */
export function placeBoxes(track: Track): ItemBox[] {
  const boxes: ItemBox[] = [];
  const L = track.length;
  if (track.def.arena) {
    // Arenas: eight clusters of three, staggered across the width.
    for (let i = 0; i < 8; i++) {
      const smp = track.at((L * (i + 0.5)) / 8);
      for (let j = 0; j < 3; j++) {
        const d = ((j - 1) * 0.55 + (i % 2 ? 0.2 : -0.2)) * (smp.w / 2 - 2);
        boxes.push({ s: smp.s, d, x: smp.x + smp.rx * d, y: smp.y + 1.1, z: smp.z + smp.rz * d, respawn: 0 });
      }
    }
    return boxes;
  }
  for (const f of [0.14, 0.4, 0.62, 0.86]) {
    let s = L * f;
    // Slide forward off any bridge or ramp section.
    for (let k = 0; k < 200 && (track.at(s).bridge || track.samples[Math.floor(track.wrap(s))].ramp); k++) s += 2;
    const smp = track.at(s);
    for (let i = 0; i < 5; i++) {
      const d = ((i - 2) / 2) * (smp.w / 2 - 1.6);
      boxes.push({ s: smp.s, d, x: smp.x + smp.rx * d, y: smp.y + 1.1, z: smp.z + smp.rz * d, respawn: 0 });
    }
  }
  return boxes;
}

/** A coin on the track. Each one held adds a little top speed (max COIN_MAX). */
export interface Coin {
  x: number;
  y: number;
  z: number;
  respawn: number;
}
export const COIN_RADIUS = 1.7;
export const COIN_RESPAWN = 8;
export const COIN_MAX = 10;
/** Top speed bonus per coin held. */
export const COIN_SPEED = 0.008;
/** Coins dropped when you're hit or fall off. */
export const COIN_DROP = 2;

/** Six short lines of five coins, weaving across the road between the box rows. At most 30 (bit mask). */
export function placeCoins(track: Track): Coin[] {
  if (track.def.arena) return [];
  const coins: Coin[] = [];
  const L = track.length;
  [0.05, 0.27, 0.5, 0.73, 0.95, 0.35].forEach((f, line) => {
    const side = line % 2 ? 1 : -1;
    for (let i = 0; i < 5; i++) {
      const smp = track.at(L * f + i * 3.2);
      const d = side * (0.15 + Math.sin((i / 4) * Math.PI) * 0.35) * (smp.w / 2 - 1.5) * (line === 5 ? -1 : 1);
      coins.push({ x: smp.x + smp.rx * d, y: smp.y + 0.9, z: smp.z + smp.rz * d, respawn: 0 });
    }
  });
  return coins;
}

export type ObjType = 'orange' | 'coconut' | 'bamboo' | 'pelican' | 'slick' | 'banana';
export const OBJ_TYPES: ObjType[] = ['orange', 'coconut', 'bamboo', 'pelican', 'slick', 'banana'];

/** Something in the world that can hit a kart. Projectiles travel along the track. */
export interface WorldObject {
  id: number;
  type: ObjType;
  /** Track position and lateral offset; projectiles move in s. */
  s: number;
  d: number;
  /** World position (derived each step; pelicans fly higher). */
  x: number;
  y: number;
  z: number;
  /** Speed along the track (m/s) and sideways (coconut bounces). */
  vs: number;
  vd: number;
  life: number;
  owner: number;
  /** Pelican's target racer. */
  target: number;
  /** Grace time before it can hit its owner. */
  arm: number;
}

export const HIT_RADIUS: Record<ObjType, number> = { orange: 2.4, coconut: 1.9, bamboo: 1.6, pelican: 2.2, slick: 2.2, banana: 1.5 };
/** Orange Bombs burst: everyone this close gets caught. */
export const BURST_RADIUS = 4;
export const SPIN_TIME = 1.1;
export const CHILL_TIME = 5;
