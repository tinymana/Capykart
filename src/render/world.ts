import * as THREE from 'three';
import { PAD_LEN, PAD_W, type Sample, type Track } from '../game/track';
import { mergeStatic } from './batch';
import { LANDMARKS } from './landmarks';
import { mat } from './materials';
import { effectiveWeather, type Weather } from '../game/weather';
import { themeOf, weatherTheme, type Theme } from './themes';
import * as tex from './textures';
import { treeSet } from './trees';

/**
 * Course scenery, generated from the track spline and the course theme: road, kerbs, shoulders,
 * fences, embankment walls, bridges, ground or ocean, trees, the start arch with the CD's logo,
 * corner chevrons and the course's landmarks. Everything lives under one group so courses can be
 * swapped without rebuilding karts, effects or power-ups. All geometry is PLACEHOLDER art.
 */

export interface World {
  root: THREE.Group;
  background: THREE.Texture;
  fog: THREE.Fog;
  sun: THREE.DirectionalLight;
  update(t: number, dt: number, focus: THREE.Vector3): void;
  dispose(): void;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
}

/** What landmark builders get to work with. */
export interface WorldCtx {
  track: Track;
  theme: Theme;
  root: THREE.Group;
  r: () => number;
  b: Bounds;
  sh: number;
  /** Moving objects: not merged into static batches. */
  keep: Set<THREE.Object3D>;
  updates: ((t: number, dt: number, focus: THREE.Vector3) => void)[];
  blockers: ((x: number, z: number, r: number) => boolean)[];
  /** Register a material made for this course so it is freed on course change. */
  own<T extends THREE.Material>(m: T): T;
  clearOfTrack(x: number, z: number, margin: number): boolean;
  insideLoop(x: number, z: number): boolean;
  /** A free spot of the given radius: inside the loop, outside it, anywhere, or far out on the horizon. */
  spot(radius: number, where?: 'in' | 'out' | 'any' | 'far'): { x: number; z: number } | null;
  data: Record<string, unknown>;
}

type Cat = 'road' | 'bridge' | 'ramp';
const catOf = (s: Sample): Cat => (s.bridge ? 'bridge' : s.ramp ? 'ramp' : 'road');

export function rng(seed: number) {
  let a = seed;
  return () => ((a = (a * 16807) % 2147483647) / 2147483647);
}

/** Split the closed loop into runs of one category; each run includes the next sample to close gaps. */
function runs(track: Track, want: (c: Cat, s: Sample) => boolean): number[][] {
  const S = track.samples;
  const n = S.length;
  let start = 0;
  while (start < n && catOf(S[start]) === catOf(S[(start - 1 + n) % n]) && want(catOf(S[start]), S[start]) === want(catOf(S[(start - 1 + n) % n]), S[(start - 1 + n) % n])) start++;
  if (start === n) start = 0;
  const out: number[][] = [];
  let cur: number[] = [];
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    const c = catOf(S[i]);
    if (!want(c, S[i])) {
      if (cur.length) {
        cur.push(i);
        out.push(cur);
        cur = [];
      }
      continue;
    }
    cur.push(i);
  }
  if (cur.length) {
    cur.push((start + n) % n);
    out.push(cur);
  }
  return out;
}

interface StripSpec {
  a: (s: Sample) => number;
  b: (s: Sample) => number;
  ya: (s: Sample) => number;
  yb: (s: Sample) => number;
  vScale: number;
}

function strip(track: Track, segs: number[][], spec: StripSpec): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const S = track.samples;
  for (const seg of segs) {
    const base = pos.length / 3;
    seg.forEach((i, k) => {
      const s = S[i];
      const oa = spec.a(s);
      const ob = spec.b(s);
      pos.push(s.x + s.rx * oa, spec.ya(s), s.z + s.rz * oa, s.x + s.rx * ob, spec.yb(s), s.z + s.rz * ob);
      const v = (S[seg[0]].s + k) / spec.vScale;
      uv.push(0, v, 1, v);
    });
    for (let k = 0; k < seg.length - 1; k++) {
      const p = base + k * 2;
      idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function superellipse(cx: number, cz: number, rx: number, rz: number, p: number, noise: number, seed: number): THREE.Shape {
  const r = rng(seed);
  const shape = new THREE.Shape();
  const N = 96;
  const wob = Array.from({ length: 8 }, () => r() * Math.PI * 2);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = 1 + (Math.sin(a * 5 + wob[0]) * 0.5 + Math.sin(a * 11 + wob[1]) * 0.3) * noise;
    const x = cx + Math.sign(c) * Math.abs(c) ** (2 / p) * rx * k;
    const z = cz + Math.sign(s) * Math.abs(s) ** (2 / p) * rz * k;
    // Shapes live in the xy plane; we rotate them flat, so y here becomes -z in the world.
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  }
  return shape;
}

export function flat(shape: THREE.Shape, m: THREE.Material, y: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 2), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildWorld(track: Track, quality: 'high' | 'low', weather: Weather = 'day'): World {
  const root = new THREE.Group();
  const def = track.def;
  const wx = effectiveWeather(def.theme, weather);
  const theme = weatherTheme(themeOf(def.theme), wx);
  // The sun hangs low at sunset (long shadows) and the moon sits a little lower than noon.
  const sunAt = wx === 'sunset' ? new THREE.Vector3(140, 45, -40) : wx === 'night' ? new THREE.Vector3(60, 110, -90) : new THREE.Vector3(80, 140, -60);
  const owned = new Set<THREE.Material>();
  const own = <T extends THREE.Material>(m: T): T => (owned.add(m), m);
  const sh = def.shoulder;

  // --- Bounds and placement helpers ---
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of track.samples) {
    minX = Math.min(minX, s.x);
    maxX = Math.max(maxX, s.x);
    minZ = Math.min(minZ, s.z);
    maxZ = Math.max(maxZ, s.z);
  }
  const b: Bounds = { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, rx: (maxX - minX) / 2, rz: (maxZ - minZ) / 2 };
  const poly = track.samples.filter((_, i) => i % 4 === 0);
  const insideLoop = (x: number, z: number) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const c = poly[j];
      if (a.z > z !== c.z > z && x < ((c.x - a.x) * (z - a.z)) / (c.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  const clearOfTrack = (x: number, z: number, margin: number) => {
    const p = track.project(x, z);
    return Math.abs(p.d) > p.w / 2 + sh + margin;
  };
  const r = rng(1 + [...def.id].reduce((t, ch) => t * 31 + ch.charCodeAt(0), 7) % 100000);
  const blockers: WorldCtx['blockers'] = [];
  const ctx: WorldCtx = {
    track, theme, root, r, b, sh, own, clearOfTrack, insideLoop, blockers,
    keep: new Set(),
    updates: [],
    data: {},
    spot(radius, where = 'any') {
      for (let i = 0; i < 300; i++) {
        let x: number;
        let z: number;
        if (where === 'far') {
          const a = r() * Math.PI * 2;
          const d = 1.35 + r() * 0.9;
          x = b.cx + Math.cos(a) * (b.rx + 40) * d;
          z = b.cz + Math.sin(a) * (b.rz + 40) * d;
        } else {
          x = b.cx + (r() * 2 - 1) * (b.rx + 30);
          z = b.cz + (r() * 2 - 1) * (b.rz + 30);
        }
        const inside = insideLoop(x, z);
        if ((where === 'in' && !inside) || (where === 'out' && inside)) continue;
        if (!clearOfTrack(x, z, radius + 3)) continue;
        if (blockers.some((f) => f(x, z, radius))) continue;
        blockers.push((px, pz, pr) => Math.hypot(px - x, pz - z) < radius + pr);
        return { x, z };
      }
      return null;
    },
  };

  // --- Sky and light ---
  const background = tex.skyGradient(...theme.sky);
  const fog = new THREE.Fog(theme.fog[0], theme.fog[1], theme.fog[2]);
  root.add(new THREE.HemisphereLight(theme.hemi[0], theme.hemi[1], theme.hemi[2]));
  const sun = new THREE.DirectionalLight(theme.sun[0], theme.sun[1]);
  sun.position.copy(sunAt);
  if (quality === 'high') {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = c.bottom = -70;
    c.right = c.top = 70;
    c.near = 10;
    c.far = 400;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
  }
  root.add(sun, sun.target);
  if (theme.night) {
    // Stars on a far dome (no fog, so they stay crisp).
    const n = 900;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const e = 0.12 + r() * 1.3;
      pos.set([Math.cos(a) * Math.cos(e) * 1800, Math.sin(e) * 1800, Math.sin(a) * Math.cos(e) * 1800], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(g, own(new THREE.PointsMaterial({ color: '#ffffff', size: 3, sizeAttenuation: false, fog: false })));
    ctx.keep.add(stars);
    root.add(stars);
    ctx.updates.push((_t, _dt, f) => stars.position.set(f.x, 0, f.z));
  }

  // --- Ground (Coconut Coast draws its own island in its landmark) ---
  if (!def.scenery) {
    const [outer, inner] = theme.ground;
    const outerTex = tex.sand(outer);
    outerTex.repeat.set(0.05, 0.05);
    if (theme.water) {
      const outerMat = own(new THREE.MeshStandardMaterial({ map: outerTex, roughness: 0.95 }));
      const ocean = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), mat(theme.water, { roughness: 0.18, metalness: 0.15 }));
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.y = -0.45;
      root.add(ocean);
      root.add(flat(superellipse(b.cx, b.cz, b.rx + 95, b.rz + 95, 4, 0.03, 3), own(new THREE.MeshStandardMaterial({ color: theme.water, transparent: true, opacity: 0.6, roughness: 0.2 })), -0.25));
      root.add(flat(superellipse(b.cx, b.cz, b.rx + 80, b.rz + 80, 4, 0.03, 3), outerMat, 0));
      blockers.push((x, z) => {
        const u = (x - b.cx) / (b.rx + 72);
        const v = (z - b.cz) / (b.rz + 72);
        return u ** 4 + v ** 4 > 1;
      });
    } else {
      const farTex = tex.sand(outer);
      farTex.repeat.set(250, 250);
      const g = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), own(new THREE.MeshStandardMaterial({ map: farTex, roughness: 0.95 })));
      g.rotation.x = -Math.PI / 2;
      g.position.y = -0.02;
      g.receiveShadow = true;
      root.add(g);
    }
    const innerTex = tex.grass(inner);
    innerTex.repeat.set(0.04, 0.04);
    root.add(flat(superellipse(b.cx, b.cz, b.rx + 45, b.rz + 45, 4, 0.05, 9), own(new THREE.MeshStandardMaterial({ map: innerTex, roughness: 0.95 })), 0.03));
  }

  // --- Road, kerbs, shoulders, embankment walls, fences ---
  const roadBase = theme.road === '#ffffff' ? '#6d6873' : '#' + new THREE.Color('#6d6873').lerp(new THREE.Color(theme.road), 0.45).getHexString();
  // Wet roads shine a little in the rain.
  const roadMat = own(new THREE.MeshStandardMaterial({ map: tex.asphalt(theme.line, roadBase), roughness: wx === 'rain' ? 0.42 : 0.85, metalness: wx === 'rain' ? 0.12 : 0 }));
  const plankMat = own(new THREE.MeshStandardMaterial({ map: tex.planks(), roughness: 0.8 }));
  ctx.data.plankMat = plankMat;
  const rampMat = own(new THREE.MeshStandardMaterial({ map: tex.rampStripes(), roughness: 0.6 }));
  const kerbMat = own(new THREE.MeshStandardMaterial({ map: tex.kerb(...theme.kerb), roughness: 0.7 }));
  const shoulderMat = own(new THREE.MeshStandardMaterial({ map: tex.sand(theme.shoulder), roughness: 0.95, color: def.scenery ? '#f6e1ad' : '#ffffff' }));
  const wallMat = mat(theme.wall, { side: THREE.DoubleSide });
  const fenceMat = own(new THREE.MeshStandardMaterial({ map: def.theme === 'coconut' ? tex.fence() : tex.fence(theme.fence, theme.kerb[0]), roughness: 0.8, side: THREE.DoubleSide }));
  const ground = runs(track, (c) => c !== 'bridge');
  const roadOnly = runs(track, (c) => c === 'road');
  const bridge = runs(track, (c) => c === 'bridge');
  const ramp = runs(track, (c) => c === 'ramp');
  const add = (g: THREE.BufferGeometry, m: THREE.Material, shadow = true) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = shadow;
    root.add(mesh);
    return mesh;
  };
  const Y = (o: number) => (s: Sample) => s.y + o;
  add(strip(track, roadOnly, { a: (s) => -s.w / 2, b: (s) => s.w / 2, ya: Y(0.06), yb: Y(0.06), vScale: 10 }), roadMat);
  add(strip(track, ramp, { a: (s) => -s.w / 2, b: (s) => s.w / 2, ya: Y(0.06), yb: Y(0.06), vScale: 6 }), rampMat);
  add(strip(track, bridge, { a: (s) => -s.w / 2 - 0.6, b: (s) => s.w / 2 + 0.6, ya: Y(0.06), yb: Y(0.06), vScale: 4 }), plankMat);
  const glow = theme.night ? own(new THREE.MeshBasicMaterial({ color: theme.line })) : null;
  // The shortcut's two mouths are gaps in the fence (and the embankment) on its side.
  const sc = track.shortcut;
  const inGap = (s: Sample, side: number) =>
    !!sc && side === sc.side && [sc.sa, sc.sb].some((m) => Math.abs(track.wrap(s.s - m + track.length / 2) - track.length / 2) < sc.half + 1.5);
  for (const side of [-1, 1]) {
    const e = (o: number) => (s: Sample) => side * (s.w / 2 + o);
    const fenced = runs(track, (c, s) => c !== 'bridge' && !inGap(s, side));
    add(strip(track, ground, { a: e(0), b: e(1.1), ya: Y(0.075), yb: Y(0.075), vScale: 2 }), kerbMat);
    add(strip(track, ground, { a: e(1.1), b: e(sh + 0.3), ya: Y(0.04), yb: Y(0.04), vScale: 12 }), shoulderMat);
    add(strip(track, fenced, { a: e(sh + 0.3), b: e(sh + 1.6), ya: Y(0.04), yb: () => -0.4, vScale: 8 }), wallMat);
    add(strip(track, fenced, { a: e(sh - 0.1), b: e(sh - 0.1), ya: Y(0.04), yb: Y(1.0), vScale: 4 }), fenceMat);
    add(strip(track, bridge, { a: e(0.55), b: e(0.55), ya: Y(0.06), yb: Y(1.1), vScale: 4 }), fenceMat);
    add(strip(track, bridge, { a: e(0.6), b: e(0.6), ya: Y(0.06), yb: Y(-0.8), vScale: 4 }), plankMat);
    // Night courses: glowing edge lines.
    if (glow) add(strip(track, roadOnly, { a: (s) => side * (s.w / 2 - 0.15), b: (s) => side * (s.w / 2 - 0.5), ya: Y(0.08), yb: Y(0.08), vScale: 4 }), glow, false);
  }
  const pillarGeo = new THREE.CylinderGeometry(0.35, 0.45, 1, 7);
  const pillarMat = mat('#8a5a32');
  for (const seg of bridge) {
    for (let k = 0; k < seg.length; k += 9) {
      const s = track.samples[seg[k]];
      for (const side of [-1, 1]) {
        const p = new THREE.Mesh(pillarGeo, pillarMat);
        p.scale.y = s.y + 0.4;
        p.position.set(s.x + s.rx * side * (s.w / 2 + 0.3), (s.y - 0.4) / 2, s.z + s.rz * side * (s.w / 2 + 0.3));
        p.castShadow = true;
        root.add(p);
      }
    }
  }

  // --- Boost pads ---
  if (track.pads.length) {
    const padTex = tex.padArrows();
    padTex.repeat.set(1, 3);
    const padMat = own(new THREE.MeshBasicMaterial({ map: padTex }));
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (const pad of track.pads) {
      const base = pos.length / 3;
      const N = 4;
      for (let k = 0; k <= N; k++) {
        const smp = track.at(pad.s - PAD_LEN / 2 + (k / N) * PAD_LEN);
        for (const side of [-1, 1]) {
          const o = pad.d + (side * PAD_W) / 2;
          pos.push(smp.x + smp.rx * o, smp.y + 0.1, smp.z + smp.rz * o);
          uv.push(side < 0 ? 0 : 1, k / N);
        }
      }
      for (let k = 0; k < N; k++) {
        const p = base + k * 2;
        idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const padMesh = new THREE.Mesh(g, padMat);
    padMat.side = THREE.DoubleSide;
    root.add(padMesh);
    ctx.keep.add(padMesh);
    ctx.updates.push((_t, dt) => (padTex.offset.y -= dt * 2.2));
  }

  // --- Shortcut: a packed-dirt path across the bend, raised to road height on a little bank ---
  if (sc) {
    const dirtTex = tex.sand('#b08a5a');
    dirtTex.repeat.set(1, sc.len / 6);
    const dirt = own(new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.95, side: THREE.DoubleSide }));
    const vx = sc.bx - sc.ax;
    const vz = sc.bz - sc.az;
    const ang = Math.atan2(vz, vx);
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const N = Math.max(2, Math.round(sc.len / 4));
    const px = -Math.sin(ang);
    const pz = Math.cos(ang);
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = sc.ax + vx * t;
      const z = sc.az + vz * t;
      const y = sc.ay + (sc.by - sc.ay) * t + 0.05;
      // Top: two edges; skirts: down to the ground on both sides.
      for (const [o, yy] of [[-sc.half - 0.8, -0.4], [-sc.half, y], [sc.half, y], [sc.half + 0.8, -0.4]] as const) {
        pos.push(x + px * o, yy, z + pz * o);
        uv.push((o + sc.half) / (2 * sc.half), t * N / 2);
      }
    }
    for (let i = 0; i < N; i++) {
      const b = i * 4;
      for (const k of [0, 1, 2]) idx.push(b + k, b + k + 4, b + k + 1, b + k + 1, b + k + 4, b + k + 5);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const path = new THREE.Mesh(g, dirt);
    path.receiveShadow = true;
    root.add(path);
    // Keep trees and landmarks off the path.
    blockers.push((x, z, pr) => {
      const t = Math.max(0, Math.min(1, ((x - sc.ax) * vx + (z - sc.az) * vz) / (vx * vx + vz * vz)));
      return Math.hypot(x - (sc.ax + vx * t), z - (sc.az + vz * t)) < sc.half + 2.5 + pr;
    });
  }

  // --- Start / finish ---
  const s0 = track.at(0);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(2.4, s0.w), own(new THREE.MeshStandardMaterial({ map: tex.checker() })));
  line.rotation.x = -Math.PI / 2;
  line.rotation.z = Math.atan2(-s0.tz, s0.tx);
  line.position.set(s0.x, s0.y + 0.085, s0.z);
  line.receiveShadow = true;
  root.add(line);
  const arch = new THREE.Group();
  const purple = mat('#4a2c9a');
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9, 0.9), purple);
    post.position.set(0, 4.5, side * (s0.w / 2 + sh + 0.9));
    post.castShadow = true;
    arch.add(post);
  }
  const span = s0.w + 2 * (sh + 0.9);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, span), purple);
  beam.position.y = 8.6;
  arch.add(beam);
  const chk = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.5, span + 0.1), own(new THREE.MeshStandardMaterial({ map: tex.checker() })));
  chk.position.y = 8.1;
  arch.add(chk);
  const logoTex = new THREE.TextureLoader().load('assets/logo.webp');
  logoTex.colorSpace = THREE.SRGBColorSpace;
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5), own(new THREE.MeshBasicMaterial({ map: logoTex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.05 })));
  logo.position.set(0, 12.4, 0);
  logo.rotation.y = -Math.PI / 2;
  arch.add(logo);
  arch.position.set(s0.x, s0.y, s0.z);
  arch.rotation.y = -Math.atan2(s0.tz, s0.tx);
  root.add(arch);
  blockers.push((x, z, pr) => Math.hypot(x - s0.x, z - s0.z) < 25 + pr);

  // --- Corner chevrons ---
  const chevTex = tex.chevron();
  const chevMat = own(new THREE.MeshStandardMaterial({ map: chevTex, roughness: 0.6 }));
  const chevTexL = chevTex.clone();
  chevTexL.wrapS = THREE.RepeatWrapping;
  chevTexL.repeat.x = -1;
  chevTexL.needsUpdate = true;
  const chevMatL = own(new THREE.MeshStandardMaterial({ map: chevTexL, roughness: 0.6 }));
  const boardGeo = new THREE.PlaneGeometry(3.2, 1.6);
  const postGeo = new THREE.BoxGeometry(0.15, 2.2, 0.15);
  let lastSign = -99;
  for (const s of track.samples) {
    if (s.bridge || Math.abs(s.curv) < 0.022 || s.s - lastSign < 14) continue;
    lastSign = s.s;
    const out = -Math.sign(s.curv);
    const off = out * (s.w / 2 + sh + 0.9);
    const g = new THREE.Group();
    const board = new THREE.Mesh(boardGeo, s.curv > 0 ? chevMat : chevMatL);
    board.position.y = 2.1;
    g.add(board);
    for (const x of [-1.2, 1.2]) {
      const p = new THREE.Mesh(postGeo, mat('#555555'));
      p.position.set(x, 1.0, -0.05);
      g.add(p);
    }
    g.position.set(s.x + s.rx * off, s.y, s.z + s.rz * off);
    g.rotation.y = Math.atan2(-s.tx, -s.tz);
    g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    root.add(g);
  }

  // --- Landmarks (before trees, so trees keep clear of them) ---
  if (def.scenery) LANDMARKS.coconut(ctx);
  for (const name of theme.landmarks) if (name !== 'coconut') LANDMARKS[name]?.(ctx);

  // --- Trees ---
  const set = treeSet(theme.trees);
  if (set) {
    const mats: THREE.Matrix4[] = [];
    const tryTree = (x: number, z: number) => {
      if (!clearOfTrack(x, z, set.margin) || blockers.some((f) => f(x, z, 1.5))) return;
      const m = new THREE.Matrix4();
      const k = set.scale[0] + r() * (set.scale[1] - set.scale[0]);
      m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2), new THREE.Vector3(k, k, k));
      mats.push(m);
    };
    const skip = 1 - Math.min(1, 0.75 * theme.treeDensity);
    for (let s = 0; s < track.length; s += 11) {
      const smp = track.at(s);
      for (const side of [-1, 1]) {
        if (r() < skip) continue;
        const off = side * (smp.w / 2 + sh + set.margin + 1 + r() * 12);
        tryTree(smp.x + smp.rx * off + (r() - 0.5) * 4, smp.z + smp.rz * off + (r() - 0.5) * 4);
      }
    }
    const fill = Math.round((((b.rx + 60) * (b.rz + 60) * 4) / 800) * theme.treeDensity);
    for (let i = 0; i < fill; i++) tryTree(b.cx + (r() * 2 - 1) * (b.rx + 60), b.cz + (r() * 2 - 1) * (b.rz + 60));
    for (const part of set.parts) {
      const im = new THREE.InstancedMesh(part.geo, own(part.mat), mats.length);
      mats.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = true;
      root.add(im);
    }
  }

  // --- Rain or snow, in a box that follows the camera ---
  if (wx === 'rain' || wx === 'snow') {
    const snow = wx === 'snow';
    const n = (quality === 'high' ? 1800 : 900) * (snow ? 0.8 : 1);
    const W = 70, H = 34;
    const drops = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) drops.set([(r() - 0.5) * W, r() * H, (r() - 0.5) * W], i * 3);
    const g = new THREE.BufferGeometry();
    let obj: THREE.Object3D;
    if (snow) {
      g.setAttribute('position', new THREE.BufferAttribute(drops.slice(), 3));
      // Soft round flakes (plain points draw as squares).
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const cg = c.getContext('2d')!;
      const grad = cg.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.8)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      cg.fillStyle = grad;
      cg.fillRect(0, 0, 32, 32);
      const flake = new THREE.CanvasTexture(c);
      obj = new THREE.Points(g, own(new THREE.PointsMaterial({ map: flake, color: '#ffffff', size: 0.45, transparent: true, depthWrite: false })));
    } else {
      // Each drop is a short streak, leaning slightly with the wind.
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      obj = new THREE.LineSegments(g, own(new THREE.LineBasicMaterial({ color: '#cfdff0', transparent: true, opacity: 0.5, depthWrite: false })));
    }
    obj.frustumCulled = false;
    obj.renderOrder = 5;
    ctx.keep.add(obj);
    root.add(obj);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const fall = snow ? 3.2 : 34;
    ctx.updates.push((t, dt, f) => {
      const a = pos.array as Float32Array;
      for (let i = 0; i < n; i++) {
        let y = drops[i * 3 + 1] - fall * dt * (0.8 + (i % 5) * 0.1);
        if (y < 0) y += H;
        drops[i * 3 + 1] = y;
        const sway = snow ? Math.sin(t * 0.8 + i) * 0.6 : 0;
        // Wrap round the focus so the drops always surround the kart.
        const x = f.x + ((((drops[i * 3] + sway - f.x) % W) + W * 1.5) % W) - W / 2;
        const z = f.z + ((((drops[i * 3 + 2] - f.z) % W) + W * 1.5) % W) - W / 2;
        const yy = f.y - 4 + y;
        if (snow) a.set([x, yy, z], i * 3);
        else a.set([x, yy, z, x + 0.12, yy + 0.9, z + 0.05], i * 6);
      }
      pos.needsUpdate = true;
    });
  }

  // Phones are limited by draw calls: fold every static part into one mesh per material.
  mergeStatic(root, ctx.keep);

  const update = (t: number, dt: number, focus: THREE.Vector3) => {
    sun.target.position.copy(focus);
    sun.position.set(focus.x + sunAt.x, focus.y + sunAt.y, focus.z + sunAt.z);
    for (const u of ctx.updates) u(t, dt, focus);
  };

  const dispose = () => {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
    });
    for (const m of owned) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
    background.dispose();
  };

  return { root, background, fog, sun, update, dispose };
}
