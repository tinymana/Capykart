import { COURSES } from './courses';

/**
 * Daily challenges: three a day (easy, medium, hard), the same for everyone, picked from the
 * local date. Each pays Capy Coins once; finishing all three pays a bonus. They're checked
 * when a race ends, so any mode can count (Quick Race, Grand Prix, online, Battle, Time Trials).
 */

/** What a finished race tells the challenges. */
export interface DailyRace {
  course: string;
  cup: string;
  cc: number;
  weather: string;
  place: number;
  field: number;
  online: boolean;
  battle: boolean;
  timeTrial: boolean;
  clean: boolean;
  coins: number;
  tier3: number;
  tricks: number;
  chills: number;
  hitsLanded: number;
  items: number;
}

export interface Challenge {
  id: string;
  text: string;
  tier: 0 | 1 | 2;
  coins: number;
  test(r: DailyRace): boolean;
}

export const DAILY_COINS = [60, 100, 160];
export const DAILY_BONUS = 120;

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`;
const race = (r: DailyRace) => !r.battle && !r.timeTrial;

/** Small, fixed-seed generator so a day's challenges are the same on every device. */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

type Maker = (r: () => number) => Omit<Challenge, 'tier' | 'coins'>;
const pick = <T>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length)];
const course = (r: () => number) => pick(r, COURSES);

const EASY: Maker[] = [
  (r) => {
    const c = course(r);
    return { id: `finish:${c.id}`, text: `Finish a race on ${c.name}`, test: (x) => race(x) && x.course === c.id };
  },
  () => ({ id: 'coins:10', text: 'Collect 10 track coins in one race', test: (x) => x.coins >= 10 }),
  () => ({ id: 'items:5', text: 'Use 5 items in one race', test: (x) => x.items >= 5 }),
  () => ({ id: 'tricks:3', text: 'Land 3 tricks in one race', test: (x) => x.tricks >= 3 }),
  () => ({ id: 'top5', text: 'Finish in the top 5', test: (x) => race(x) && x.place <= 5 }),
  () => ({ id: 'tt', text: 'Finish a Time Trial', test: (x) => x.timeTrial }),
  () => ({ id: 'battle', text: 'Play a Balloon Battle', test: (x) => x.battle }),
];
const MEDIUM: Maker[] = [
  (r) => {
    const c = course(r);
    return { id: `podium:${c.id}`, text: `Finish in the top 3 on ${c.name}`, test: (x) => race(x) && x.course === c.id && x.place <= 3 };
  },
  () => ({ id: 'tier3:4', text: 'Fire 4 pink mini-turbos in one race', test: (x) => x.tier3 >= 4 }),
  () => ({ id: 'hits:3', text: 'Hit other racers with items 3 times in one race', test: (x) => x.hitsLanded >= 3 }),
  () => ({ id: 'clean', text: 'Finish a race without touching a fence', test: (x) => race(x) && x.clean }),
  () => ({ id: 'chill:2', text: 'Use Chill Mode twice in one race', test: (x) => x.chills >= 2 }),
  (r) => {
    const w = pick(r, [['night', 'at night'], ['rain', 'in the rain'], ['sunset', 'at sunset']] as const);
    return { id: `wx:${w[0]}`, text: `Finish a race ${w[1]}`, test: (x) => race(x) && x.weather === w[0] };
  },
  () => ({ id: 'coins:20', text: 'Collect 20 track coins in one race', test: (x) => x.coins >= 20 }),
];
const HARD: Maker[] = [
  (r) => {
    const c = course(r);
    return { id: `win:${c.id}`, text: `Win a race on ${c.name}`, test: (x) => race(x) && x.course === c.id && x.place === 1 };
  },
  () => ({ id: 'win150', text: 'Win a race at 150cc or Mirror', test: (x) => race(x) && x.place === 1 && x.cc >= 150 }),
  () => ({ id: 'winclean', text: 'Win a race without touching a fence', test: (x) => race(x) && x.place === 1 && x.clean }),
  () => ({ id: 'battlewin', text: 'Win a Balloon Battle', test: (x) => x.battle && x.place === 1 }),
  (r) => {
    const cup = pick(r, ['Tropical Cup', 'Chill Cup', 'Neon Cup', 'Chaos Cup', 'Mana Cup']);
    return { id: `cupwin:${cup}`, text: `Win any race in the ${cup}`, test: (x) => race(x) && x.cup === cup && x.place === 1 };
  },
  () => ({ id: 'tier3:10', text: 'Fire 10 pink mini-turbos in one race', test: (x) => x.tier3 >= 10 }),
  () => ({ id: 'online', text: `Finish ${ordinal(3)} or better in an online race`, test: (x) => x.online && !x.battle && x.place <= 3 }),
];

/** Today's three challenges (easy, medium, hard). */
export function dailyChallenges(day = dayKey()): Challenge[] {
  const seed = [...day].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
  const r = rng(seed);
  return [EASY, MEDIUM, HARD].map((list, tier) => {
    const c = list[Math.floor(r() * list.length)](r);
    return { ...c, tier: tier as 0 | 1 | 2, coins: DAILY_COINS[tier] };
  });
}

export interface DailyState {
  day: string;
  done: string[];
}

export interface DailyResult {
  completed: Challenge[];
  /** All three done with this race. */
  bonus: boolean;
  coins: number;
}

/** Check a finished race against today's challenges. Mutates `state` (resetting it on a new day). */
export function checkDaily(state: DailyState, r: DailyRace, day = dayKey()): DailyResult {
  if (state.day !== day) {
    state.day = day;
    state.done = [];
  }
  const completed = dailyChallenges(day).filter((c) => !state.done.includes(c.id) && c.test(r));
  for (const c of completed) state.done.push(c.id);
  const bonus = completed.length > 0 && state.done.length === 3;
  return { completed, bonus, coins: completed.reduce((t, c) => t + c.coins, 0) + (bonus ? DAILY_BONUS : 0) };
}

/** Time until midnight (local), for the "new challenges in…" line. */
export function untilTomorrow(now = new Date()): string {
  const m = new Date(now);
  m.setHours(24, 0, 0, 0);
  const mins = Math.max(1, Math.round((m.getTime() - now.getTime()) / 60000));
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
}
