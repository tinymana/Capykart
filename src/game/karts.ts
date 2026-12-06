import { PRICE_SCALE } from './cosmetics';
import type { KartId } from './cosmetics';
import type { KartStats } from './kart';

/**
 * The kart collection. Every kart spends the same 21-point budget across seven ratings (1–5),
 * so rare karts are different, not better (master prompt §7).
 */

export interface KartRatings {
  speed: number;
  accel: number;
  handling: number;
  drift: number;
  traction: number;
  weight: number;
  boost: number;
}

export interface KartDef {
  id: KartId;
  name: string;
  blurb: string;
  ratings: KartRatings;
  price: number;
  /** Extra condition beyond coins (shown in the garage). */
  requires?: { license: number; text: string };
}

export const RATING_BUDGET = 21;

export const KARTS: KartDef[] = ([
  { id: 'chillmobile', name: 'The Chillmobile', blurb: 'Balanced starter kart', price: 0, ratings: { speed: 3, accel: 3, handling: 3, drift: 3, traction: 3, weight: 3, boost: 3 } },
  { id: 'coconut', name: 'Coconut Cruiser', blurb: 'Tropical beach buggy', price: 0, ratings: { speed: 3, accel: 4, handling: 3, drift: 2, traction: 4, weight: 2, boost: 3 } },
  { id: 'hottub', name: 'Hot Tub Express', blurb: 'A motorized wooden hot tub', price: 300, ratings: { speed: 2, accel: 3, handling: 3, drift: 4, traction: 3, weight: 4, boost: 2 } },
  { id: 'banana', name: 'Banana Rocket', blurb: 'Light, quick and a little slippery', price: 500, ratings: { speed: 4, accel: 4, handling: 3, drift: 3, traction: 2, weight: 1, boost: 4 } },
  { id: 'duck', name: 'Duckmobile', blurb: 'An oversized rubber duck', price: 400, ratings: { speed: 3, accel: 3, handling: 4, drift: 3, traction: 3, weight: 3, boost: 2 } },
  { id: 'camper', name: 'Capy Camper', blurb: 'A tiny retro camper van', price: 450, ratings: { speed: 2, accel: 2, handling: 3, drift: 3, traction: 4, weight: 5, boost: 2 } },
  { id: 'bigchill', name: 'The Big Chill', blurb: 'Oversized luxury cruiser', price: 700, ratings: { speed: 4, accel: 2, handling: 2, drift: 3, traction: 3, weight: 5, boost: 2 } },
  { id: 'tater', name: 'Turbo Tater', blurb: 'Compact, potato-shaped, pure acceleration', price: 600, ratings: { speed: 3, accel: 5, handling: 4, drift: 2, traction: 3, weight: 1, boost: 3 } },
  { id: 'bamboo', name: 'Bamboo Bandit', blurb: 'Lashed-together off-road buggy', price: 550, ratings: { speed: 3, accel: 3, handling: 3, drift: 4, traction: 4, weight: 2, boost: 2 } },
  {
    id: 'golden', name: 'The Golden Capy', blurb: 'The prestige kart. Shiny, not unfair', price: 2000,
    ratings: { speed: 4, accel: 3, handling: 3, drift: 3, traction: 3, weight: 2, boost: 3 },
    requires: { license: 3, text: 'Gold license' },
  },
] as KartDef[]).map((k): KartDef => ({ ...k, price: k.price * PRICE_SCALE }) as KartDef);

export const KART_BY_ID = Object.fromEntries(KARTS.map((k) => [k.id, k])) as Record<KartId, KartDef>;

/** Ratings to physics. A 3 everywhere reproduces the Phase 1 Chillmobile. */
export function kartStats(id: KartId): KartStats {
  const k = KART_BY_ID[id] ?? KART_BY_ID.chillmobile;
  const r = k.ratings;
  return {
    name: k.name,
    maxSpeed: 25 + r.speed * 0.7,
    accel: 12.5 + r.accel * 1.5,
    turn: 1.75 + r.handling * 0.1,
    driftTurn: 1.95 + r.drift * 0.1,
    traction: 0.82 + r.traction * 0.06,
    weight: 0.7 + r.weight * 0.1,
    boostEfficiency: 0.88 + r.boost * 0.04,
  };
}

export const kartPrice = (id: KartId) => KART_BY_ID[id]?.price ?? 0;
