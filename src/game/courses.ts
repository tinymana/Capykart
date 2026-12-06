import { COCONUT_COAST, type ControlPoint, type TrackDef } from './tracks';

/**
 * The course list: 20 courses in 5 cups. Coconut Coast is hand-placed; the rest come from a
 * layout generator so each one is a smooth, drivable closed loop with its own shape, hills,
 * jumps and bridge, tuned per course below. Every course is raced to the finish by CPUs in
 * the test suite before it ships.
 */

interface CourseSpec {
  id: string;
  name: string;
  cup: string;
  theme: string;
  blurb: string;
  seed: number;
  /** Overall size (metres) and squash. */
  radius: number;
  aspect: number;
  /** Shape: [harmonic, amplitude] pairs. Higher harmonics make tighter, twistier sections. */
  shape: [number, number][];
  /** Hill height (metres) and how many rises around the lap. */
  hills: number;
  hillWaves: number;
  width: number;
  ramps: number;
  bridge: boolean;
  shoulder?: number;
  laps?: number;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A star-shaped closed loop: radius varies smoothly with angle (sum of harmonics kept under 50%
 * of the base radius, so the loop never crosses itself). Heights follow a separate wave.
 */
export function generateCourse(c: CourseSpec): TrackDef {
  const r = rng(c.seed);
  const n = 18;
  const phases = c.shape.map(() => r() * Math.PI * 2);
  const hillPhase = r() * Math.PI * 2;
  const total = c.shape.reduce((t, [, a]) => t + Math.abs(a), 0);
  const scale = total > 0.48 ? 0.48 / total : 1;
  const rot = r() * Math.PI * 2;
  const points: ControlPoint[] = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2;
    let rad = 1;
    c.shape.forEach(([k, a], j) => (rad += a * scale * Math.sin(k * th + phases[j])));
    const x0 = Math.cos(th) * rad * c.radius * c.aspect;
    const z0 = Math.sin(th) * rad * c.radius;
    const x = x0 * Math.cos(rot) - z0 * Math.sin(rot);
    const z = x0 * Math.sin(rot) + z0 * Math.cos(rot);
    const y = c.hills * (0.5 + 0.5 * Math.sin(c.hillWaves * th + hillPhase));
    points.push({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, y: Math.round(y * 10) / 10, w: c.width + Math.round((r() - 0.5) * 2) });
  }
  // The start/finish straight: point 0 sits on flat ground.
  points[0].y = points[1].y = Math.min(points[0].y, points[1].y);

  // Jumps go on the straightest downhill stretches, away from the start.
  const straightness = points.map((p, i) => {
    const a = points[(i - 1 + n) % n];
    const b = points[(i + 1) % n];
    const h1 = Math.atan2(p.z - a.z, p.x - a.x);
    const h2 = Math.atan2(b.z - p.z, b.x - p.x);
    let d = h2 - h1;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return { i, turn: Math.abs(d), down: p.y - b.y };
  });
  const ramps = straightness
    .filter((s) => s.i > 3 && s.i < n - 2)
    .sort((a, b) => a.turn - a.down * 0.05 - (b.turn - b.down * 0.05))
    .slice(0, c.ramps)
    .map((s) => s.i);

  // One raised wooden bridge over the highest stretch.
  const bridges: [number, number][] = [];
  if (c.bridge) {
    let hi = 2;
    for (let i = 2; i < n - 2; i++) if (points[i].y > points[hi].y) hi = i;
    if (ramps.every((ri) => Math.abs(ri - hi) > 2)) {
      for (const k of [hi - 1, hi, hi + 1]) points[k].y = Math.max(points[k].y, 6);
      bridges.push([hi - 0.7, hi + 0.7]);
    }
  }

  return { id: c.id, name: c.name, cup: c.cup, theme: c.theme, blurb: c.blurb, laps: c.laps ?? 3, points, bridges, ramps, shoulder: c.shoulder ?? 6 };
}

const C = (spec: CourseSpec) => generateCourse(spec);

export const CUPS = ['Tropical Cup', 'Chill Cup', 'Neon Cup', 'Chaos Cup', 'Mana Cup'];

export const COURSES: TrackDef[] = [
  // --- Tropical Cup ---
  COCONUT_COAST,
  C({ id: 'amazon-mayhem', name: 'Amazon Mayhem', cup: 'Tropical Cup', theme: 'jungle', blurb: 'Twisting jungle trail past a lost temple', seed: 11, radius: 150, aspect: 1.2, shape: [[2, 0.18], [3, 0.12], [5, 0.1]], hills: 6, hillWaves: 2, width: 14, ramps: 1, bridge: true }),
  C({ id: 'banana-bay', name: 'Banana Bay', cup: 'Tropical Cup', theme: 'harbor', blurb: 'Harbour sweepers by the lighthouse', seed: 23, radius: 160, aspect: 1.45, shape: [[2, 0.22], [4, 0.08]], hills: 3, hillWaves: 1, width: 16, ramps: 1, bridge: false }),
  C({ id: 'watermelon-falls', name: 'Watermelon Falls', cup: 'Tropical Cup', theme: 'watermelon', blurb: 'Up and over the juicy cliffs', seed: 37, radius: 145, aspect: 1.0, shape: [[3, 0.2], [4, 0.1]], hills: 10, hillWaves: 1, width: 14, ramps: 2, bridge: true }),
  // --- Chill Cup ---
  C({ id: 'hot-spring-speedway', name: 'Hot Spring Speedway', cup: 'Chill Cup', theme: 'onsen', blurb: 'Steamy onsen village under the torii', seed: 41, radius: 150, aspect: 1.15, shape: [[2, 0.15], [3, 0.15], [6, 0.05]], hills: 4, hillWaves: 2, width: 15, ramps: 1, bridge: true }),
  C({ id: 'snowy-capy-village', name: 'Snowy Capy Village', cup: 'Chill Cup', theme: 'snow', blurb: 'Pine forest, chalets and snowmen', seed: 53, radius: 155, aspect: 1.1, shape: [[2, 0.2], [5, 0.12]], hills: 8, hillWaves: 2, width: 15, ramps: 1, bridge: false }),
  C({ id: 'bamboo-gardens', name: 'Bamboo Gardens', cup: 'Chill Cup', theme: 'bamboo', blurb: 'Through the bamboo grove to the pagoda', seed: 67, radius: 140, aspect: 1.3, shape: [[3, 0.18], [4, 0.14]], hills: 5, hillWaves: 3, width: 14, ramps: 1, bridge: true }),
  C({ id: 'lazy-river-raceway', name: 'Lazy River Raceway', cup: 'Chill Cup', theme: 'river', blurb: 'Long riverside curves with floating capys', seed: 71, radius: 175, aspect: 1.35, shape: [[2, 0.12], [3, 0.08]], hills: 2, hillWaves: 1, width: 16, ramps: 1, bridge: true }),
  // --- Neon Cup ---
  C({ id: 'tokyo-driftwood', name: 'Tokyo Driftwood', cup: 'Neon Cup', theme: 'tokyo', blurb: 'Neon city at night, made for drifting', seed: 83, radius: 145, aspect: 1.2, shape: [[4, 0.16], [2, 0.14], [6, 0.06]], hills: 6, hillWaves: 2, width: 15, ramps: 1, bridge: true }),
  C({ id: 'capy-city', name: 'Capy City', cup: 'Neon Cup', theme: 'city', blurb: 'Downtown blocks and a park loop', seed: 97, radius: 160, aspect: 1.05, shape: [[4, 0.22], [8, 0.04]], hills: 3, hillWaves: 2, width: 16, ramps: 1, bridge: true }),
  C({ id: 'disco-speedway', name: 'Disco Speedway', cup: 'Neon Cup', theme: 'disco', blurb: 'Under the giant mirror ball', seed: 101, radius: 135, aspect: 1.25, shape: [[3, 0.2], [5, 0.1]], hills: 5, hillWaves: 3, width: 15, ramps: 2, bridge: false }),
  C({ id: 'midnight-market', name: 'Midnight Market', cup: 'Neon Cup', theme: 'market', blurb: 'Lantern-lit stalls and tight turns', seed: 113, radius: 130, aspect: 1.1, shape: [[2, 0.14], [3, 0.12], [5, 0.12]], hills: 3, hillWaves: 2, width: 14, ramps: 1, bridge: false }),
  // --- Chaos Cup ---
  C({ id: 'volcano-vacation', name: 'Volcano Vacation', cup: 'Chaos Cup', theme: 'volcano', blurb: 'Lava pools at the foot of the volcano', seed: 127, radius: 150, aspect: 1.15, shape: [[2, 0.18], [3, 0.14], [7, 0.04]], hills: 12, hillWaves: 1, width: 14, ramps: 2, bridge: true }),
  C({ id: 'capy-carnival', name: 'Capy Carnival', cup: 'Chaos Cup', theme: 'carnival', blurb: 'Ferris wheel, big top and candy trees', seed: 131, radius: 145, aspect: 1.3, shape: [[3, 0.16], [4, 0.14]], hills: 6, hillWaves: 2, width: 15, ramps: 2, bridge: false }),
  C({ id: 'kitchen-catastrophe', name: 'Kitchen Catastrophe', cup: 'Chaos Cup', theme: 'kitchen', blurb: 'Tiny karts, giant kitchen', seed: 149, radius: 135, aspect: 1.4, shape: [[2, 0.2], [4, 0.12]], hills: 7, hillWaves: 2, width: 14, ramps: 2, bridge: true }),
  C({ id: 'rainbow-rapids', name: 'Rainbow Rapids', cup: 'Chaos Cup', theme: 'rainbow', blurb: 'Over the rapids under the rainbows', seed: 157, radius: 165, aspect: 1.2, shape: [[2, 0.16], [3, 0.12], [5, 0.08]], hills: 10, hillWaves: 2, width: 15, ramps: 2, bridge: true }),
  // --- Mana Cup ---
  C({ id: 'crystal-caverns', name: 'Crystal Caverns', cup: 'Mana Cup', theme: 'crystal', blurb: 'Glowing mana crystals in the deep', seed: 163, radius: 140, aspect: 1.15, shape: [[3, 0.18], [5, 0.12]], hills: 6, hillWaves: 3, width: 14, ramps: 1, bridge: true }),
  C({ id: 'desert-drift', name: 'Desert Drift', cup: 'Mana Cup', theme: 'desert', blurb: 'Wide dunes, pyramids and cacti', seed: 179, radius: 175, aspect: 1.3, shape: [[2, 0.18], [3, 0.1]], hills: 5, hillWaves: 2, width: 17, ramps: 2, bridge: false }),
  C({ id: 'cloud-nine', name: 'Cloud Nine', cup: 'Mana Cup', theme: 'clouds', blurb: 'A road across the clouds', seed: 181, radius: 155, aspect: 1.2, shape: [[2, 0.14], [4, 0.14], [6, 0.05]], hills: 9, hillWaves: 2, width: 15, ramps: 2, bridge: true }),
  C({ id: 'capy-castle', name: 'Capy Castle', cup: 'Mana Cup', theme: 'castle', blurb: 'Round the castle, over the moat', seed: 191, radius: 160, aspect: 1.1, shape: [[3, 0.2], [2, 0.1], [6, 0.06]], hills: 7, hillWaves: 2, width: 15, ramps: 1, bridge: true }),
];

/** Balloon Battle arenas: wide rings with an island in the middle. */
const A = (spec: Omit<CourseSpec, 'cup' | 'hills' | 'hillWaves' | 'ramps' | 'bridge' | 'laps'>) => ({
  ...generateCourse({ ...spec, cup: 'Battle', hills: 0, hillWaves: 1, ramps: 0, bridge: false, laps: 1, shoulder: 3 }),
  arena: true,
});
export const ARENAS: TrackDef[] = [
  A({ id: 'coconut-cove', name: 'Coconut Cove', theme: 'harbor', blurb: 'A sandy ring round a palm island', seed: 211, radius: 52, aspect: 1.25, shape: [[2, 0.08]], width: 34 }),
  A({ id: 'snow-globe', name: 'Snow Globe', theme: 'snow', blurb: 'Slippery fun round the snowmen', seed: 223, radius: 50, aspect: 1.0, shape: [[3, 0.08]], width: 32 }),
  A({ id: 'neon-plaza', name: 'Neon Plaza', theme: 'disco', blurb: 'Round the dance floor under the mirror ball', seed: 227, radius: 54, aspect: 1.15, shape: [[2, 0.06], [4, 0.05]], width: 34 }),
  A({ id: 'crystal-bowl', name: 'Crystal Bowl', theme: 'crystal', blurb: 'Glowing crystals, nowhere to hide', seed: 229, radius: 48, aspect: 1.1, shape: [[3, 0.06]], width: 32 }),
];

export const COURSE_BY_ID: Record<string, TrackDef> = Object.fromEntries([...COURSES, ...ARENAS].map((c) => [c.id, c]));

export function courseById(id: string | undefined): TrackDef {
  return (id && COURSE_BY_ID[id]) || COCONUT_COAST;
}

const MIRRORS = new Map<string, TrackDef>();
/** The same course flipped left-to-right (same id; `mirror` marks it). */
export function mirrorOf(def: TrackDef): TrackDef {
  let m = MIRRORS.get(def.id);
  if (!m) {
    const sc = def.scenery;
    m = {
      ...def,
      mirror: true,
      points: def.points.map((p) => ({ ...p, x: -p.x })),
      scenery: sc && {
        ...sc,
        lagoon: { ...sc.lagoon, x: -sc.lagoon.x },
        waterfall: { ...sc.waterfall, x: -sc.waterfall.x },
        huts: sc.huts.map((h) => ({ ...h, x: -h.x, rot: -h.rot })),
      },
    };
    MIRRORS.set(def.id, m);
  }
  return m;
}
/** The course to race for an id and speed class (Mirror flips it). */
export function courseFor(id: string | undefined, cc?: number): TrackDef {
  const def = courseById(id);
  return cc === 200 && !def.arena ? mirrorOf(def) : def;
}
