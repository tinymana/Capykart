import type { DailyState } from './daily';
import { DEFAULT_LOOK, ownKey, sanitizeLook, unownedParts, type RacerLook } from './cosmetics';
import { KART_BY_ID, kartPrice } from './karts';

/**
 * The player's persistent profile: name, look, what they own, Capy Coins, career stats,
 * racing license and achievements. Plain JSON so it can live in localStorage and on the server.
 */

export interface CareerStats {
  races: number;
  wins: number;
  podiums: number;
  clean: number;
  tier3: number;
  tricks: number;
  chills: number;
  items: number;
  hitsLanded: number;
  online: number;
  /** Daily challenges completed (all time). */
  dailies: number;
  winStreak: number;
  bestStreak: number;
  /** License points: earned by finishing positions. */
  points: number;
  bestLaps: Record<string, number>;
  /** Best 3-lap race time per course. */
  bestRaces: Record<string, number>;
  /** Grand Prix trophies: cup name → best finish (1 gold, 2 silver, 3 bronze). */
  cups: Record<string, number>;
}

export interface Profile {
  v: 1;
  name: string;
  look: RacerLook;
  owned: string[];
  coins: number;
  stats: CareerStats;
  achievements: string[];
  /** Today's daily challenges done (resets each day). */
  daily?: DailyState;
  /** Finished the practice lap (tutorial). */
  tutorial?: boolean;
}

export const LICENSES = [
  { name: 'Rookie', points: 0 },
  { name: 'Bronze', points: 30 },
  { name: 'Silver', points: 100 },
  { name: 'Gold', points: 250 },
  { name: 'Platinum', points: 500 },
  { name: 'Diamond', points: 900 },
  { name: 'Grand Capy', points: 1500 },
];

export function licenseOf(points: number): { index: number; name: string; next: number | null; progress: number } {
  let i = 0;
  while (i < LICENSES.length - 1 && points >= LICENSES[i + 1].points) i++;
  const cur = LICENSES[i].points;
  const next = i < LICENSES.length - 1 ? LICENSES[i + 1].points : null;
  return { index: i, name: LICENSES[i].name, next, progress: next ? (points - cur) / (next - cur) : 1 };
}

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  coins: number;
  test: (s: CareerStats, last: RaceSummary) => boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-finish', name: 'Made It!', desc: 'Finish your first race', coins: 50, test: (s) => s.races >= 1 },
  { id: 'first-win', name: 'Top Capy', desc: 'Win a race', coins: 100, test: (s) => s.wins >= 1 },
  { id: 'podium-10', name: 'Podium Regular', desc: 'Finish on the podium 10 times', coins: 200, test: (s) => s.podiums >= 10 },
  { id: 'hat-trick', name: 'Hat Trick', desc: 'Win 3 races in a row', coins: 300, test: (s) => s.bestStreak >= 3 },
  { id: 'clean', name: 'Smooth Operator', desc: 'Finish a race without touching a fence', coins: 100, test: (_, l) => l.clean },
  { id: 'drift-100', name: 'Pink Spark Society', desc: 'Fire 100 pink mini-turbos', coins: 250, test: (s) => s.tier3 >= 100 },
  { id: 'tricks-50', name: 'Frequent Flyer', desc: 'Land 50 tricks', coins: 200, test: (s) => s.tricks >= 50 },
  { id: 'chill-25', name: 'Zen Master', desc: 'Use Chill Mode 25 times', coins: 250, test: (s) => s.chills >= 25 },
  { id: 'items-100', name: 'Fruit Enthusiast', desc: 'Use 100 items', coins: 150, test: (s) => s.items >= 100 },
  { id: 'hits-50', name: 'Gentle Menace', desc: 'Land 50 item hits', coins: 200, test: (s) => s.hitsLanded >= 50 },
  { id: 'online-1', name: 'Friends Online', desc: 'Finish an online race', coins: 100, test: (s) => s.online >= 1 },
  { id: 'races-50', name: 'Lifer', desc: 'Finish 50 races', coins: 300, test: (s) => s.races >= 50 },
];

/** What happened in one race, gathered by the game. */
export interface RaceSummary {
  track: string;
  place: number;
  field: number;
  online: boolean;
  clean: boolean;
  bestLap: number;
  /** Total time for a full 3-lap race (0 otherwise). */
  raceTime?: number;
  tier3: number;
  tricks: number;
  chills: number;
  items: number;
  hitsLanded: number;
  /** Track coins picked up. */
  coins?: number;
}

export interface Reward {
  lines: { label: string; coins: number }[];
  total: number;
  achievements: Achievement[];
  licenseUp: string | null;
  newBestLap: boolean;
}

/** Race pay (Moderate grind: about ⅔ of the launch rates). */
const PLACE_COINS = [65, 45, 35, 25, 18, 14, 10, 7];
const PLACE_POINTS = [10, 7, 5, 4, 3, 2, 1, 1];

export function newProfile(name = 'CapyRacer'): Profile {
  return {
    v: 1,
    name,
    look: structuredClone(DEFAULT_LOOK),
    owned: [],
    coins: 0,
    stats: { races: 0, wins: 0, podiums: 0, clean: 0, tier3: 0, tricks: 0, chills: 0, items: 0, hitsLanded: 0, online: 0, dailies: 0, winStreak: 0, bestStreak: 0, points: 0, bestLaps: {}, bestRaces: {}, cups: {} },
    achievements: [],
  };
}

/** Coins, stats, license and achievements for a finished race. Mutates the profile. */
export function applyRace(p: Profile, r: RaceSummary): Reward {
  const lines: Reward['lines'] = [{ label: 'Finished', coins: 15 }];
  const placeCoins = PLACE_COINS[Math.min(PLACE_COINS.length, r.place) - 1] ?? 10;
  lines.push({ label: `${r.place}${['th', 'st', 'nd', 'rd'][r.place] ?? 'th'} place`, coins: placeCoins });
  if (r.clean) lines.push({ label: 'Clean race', coins: 15 });
  if (r.tier3) lines.push({ label: 'Pink mini-turbos', coins: Math.min(14, r.tier3 * 2) });
  if (r.online) lines.push({ label: 'Online race', coins: 15 });
  if (r.coins) lines.push({ label: `Track coins ×${r.coins}`, coins: Math.min(40, r.coins * 2) });
  const prevBest = p.stats.bestLaps[r.track];
  const newBestLap = r.bestLap > 0 && (!prevBest || r.bestLap < prevBest);
  if (newBestLap && prevBest) lines.push({ label: 'New best lap', coins: 20 });

  const s = p.stats;
  const before = licenseOf(s.points).index;
  s.races++;
  if (r.place === 1) {
    s.wins++;
    s.winStreak++;
    s.bestStreak = Math.max(s.bestStreak, s.winStreak);
  } else s.winStreak = 0;
  if (r.place <= 3) s.podiums++;
  if (r.clean) s.clean++;
  s.tier3 += r.tier3;
  s.tricks += r.tricks;
  s.chills += r.chills;
  s.items += r.items;
  s.hitsLanded += r.hitsLanded;
  if (r.online) s.online++;
  s.points += PLACE_POINTS[Math.min(PLACE_POINTS.length, r.place) - 1] ?? 1;
  if (newBestLap) s.bestLaps[r.track] = Math.round(r.bestLap * 1000) / 1000;
  const prevRace = s.bestRaces[r.track];
  if (r.raceTime && r.raceTime > 0 && (!prevRace || r.raceTime < prevRace)) s.bestRaces[r.track] = Math.round(r.raceTime * 1000) / 1000;

  const achievements = ACHIEVEMENTS.filter((a) => !p.achievements.includes(a.id) && a.test(s, r));
  for (const a of achievements) {
    p.achievements.push(a.id);
    lines.push({ label: `Achievement: ${a.name}`, coins: a.coins });
  }
  const total = lines.reduce((t, l) => t + l.coins, 0);
  p.coins += total;
  const after = licenseOf(s.points);
  return { lines, total, achievements, licenseUp: after.index > before ? after.name : null, newBestLap };
}

export function owns(p: Profile, key: string): boolean {
  return p.owned.includes(key);
}

export function canBuyKart(p: Profile, id: keyof typeof KART_BY_ID): { ok: boolean; why?: string } {
  const k = KART_BY_ID[id];
  if (!k) return { ok: false };
  if (k.requires && licenseOf(p.stats.points).index < k.requires.license) return { ok: false, why: `Needs a ${k.requires.text}` };
  if (p.coins < k.price) return { ok: false, why: `${k.price - p.coins} more coins` };
  return { ok: true };
}

/** Spend coins on an item. Returns false if it can't be afforded (or is already owned). */
export function buy(p: Profile, key: string, price: number): boolean {
  if (owns(p, key) || price <= 0) return true;
  if (p.coins < price) return false;
  p.coins -= price;
  p.owned.push(key);
  return true;
}

/** The look actually worn: anything not owned is swapped back to the default for that slot. */
export function wearable(p: Profile): RacerLook {
  const look = sanitizeLook(p.look);
  const owned = new Set(p.owned);
  for (const miss of unownedParts(look, owned, kartPrice)) {
    const [slot] = miss.key.split(':');
    if (miss.key === 'glow') look.kart.glow = 'none';
    else if (slot === 'species') {
      look.capy.species = 'capybara';
      look.capy.fur = DEFAULT_LOOK.capy.fur;
    }
    else if (slot === 'kart') look.kart.kart = 'chillmobile';
    else if (slot === 'headphones') look.capy.headphones = false;
    else if (slot in look.capy) (look.capy as unknown as Record<string, unknown>)[slot] = (DEFAULT_LOOK.capy as unknown as Record<string, unknown>)[slot];
    else if (slot in look.kart) (look.kart as unknown as Record<string, unknown>)[slot] = (DEFAULT_LOOK.kart as unknown as Record<string, unknown>)[slot];
  }
  return look;
}

/** Repair a loaded profile (old versions, tampering, missing fields). */
export function sanitizeProfile(v: unknown): Profile {
  const base = newProfile();
  if (!v || typeof v !== 'object') return base;
  const x = v as Partial<Profile>;
  const p: Profile = {
    v: 1,
    name: String(x.name ?? base.name).replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) || base.name,
    look: sanitizeLook(x.look),
    owned: Array.isArray(x.owned) ? [...new Set(x.owned.filter((k) => typeof k === 'string' && k.length < 40))].slice(0, 300) : [],
    coins: Math.max(0, Math.min(1e7, Math.floor(Number(x.coins) || 0))),
    stats: { ...base.stats, bestLaps: {}, bestRaces: {}, cups: {} },
    achievements: Array.isArray(x.achievements) ? x.achievements.filter((a) => ACHIEVEMENTS.some((d) => d.id === a)) : [],
  };
  const d = x.daily;
  if (d && typeof d === 'object' && typeof d.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.day) && Array.isArray(d.done)) {
    p.daily = { day: d.day, done: d.done.filter((k) => typeof k === 'string' && k.length < 60).slice(0, 3) };
  }
  if (x.tutorial === true) p.tutorial = true;
  if (x.stats && typeof x.stats === 'object') {
    for (const key of Object.keys(base.stats) as (keyof CareerStats)[]) {
      if (key === 'bestLaps' || key === 'bestRaces' || key === 'cups') continue;
      const n = Number((x.stats as unknown as Record<string, unknown>)[key]);
      (p.stats as unknown as Record<string, number>)[key] = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
    }
    const bl = (x.stats as CareerStats).bestLaps;
    if (bl && typeof bl === 'object') for (const [t, s] of Object.entries(bl)) if (Number(s) > 5 && Number(s) < 600) p.stats.bestLaps[t.slice(0, 40)] = Number(s);
    const br = (x.stats as CareerStats).bestRaces;
    if (br && typeof br === 'object') for (const [t, s] of Object.entries(br)) if (Number(s) > 15 && Number(s) < 1800) p.stats.bestRaces[t.slice(0, 40)] = Number(s);
    const cups = (x.stats as CareerStats).cups;
    if (cups && typeof cups === 'object') for (const [t, s] of Object.entries(cups)) if ([1, 2, 3].includes(Number(s))) p.stats.cups[t.slice(0, 40)] = Number(s);
  }
  return p;
}

export { ownKey };
