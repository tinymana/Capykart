import * as THREE from 'three';
import { DEFAULT_CAPY } from '../game/cosmetics';
import type { Sample } from '../game/track';
import { mergeStatic } from './batch';
import { mat } from './materials';
import { buildCapybara } from './models';
import * as tex from './textures';
import { flat, rng, superellipse, type WorldCtx } from './world';

/**
 * Course landmarks: the set pieces that make each course recognisable. Each builder places its
 * pieces in free spots (or along the road) and registers anything that moves. PLACEHOLDER art.
 */

type L = (c: WorldCtx) => void;

const shadow = (o: THREE.Object3D) => {
  o.traverse((m) => {
    (m as THREE.Mesh).castShadow = true;
    (m as THREE.Mesh).receiveShadow = true;
  });
  return o;
};

function put(c: WorldCtx, o: THREE.Object3D, x: number, z: number, y = 0, rot = 0): THREE.Object3D {
  o.position.set(x, y, z);
  o.rotation.y = rot;
  c.root.add(shadow(o));
  return o;
}

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
};

const glowMat = (c: WorldCtx, color: string, opacity = 1) =>
  c.own(new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));

const face = (c: WorldCtx, x: number, z: number) => Math.atan2(c.b.cx - x, c.b.cz - z);

/** Points along the roadside, `every` metres apart, alternating or both sides. */
function roadside(c: WorldCtx, every: number, off: number, fn: (s: Sample, side: number, x: number, z: number) => void, both = false): void {
  let k = 0;
  for (let d = every / 2; d < c.track.length - 10; d += every) {
    const s = c.track.at(d);
    if (s.bridge || s.ramp || d < 20) continue;
    for (const side of both ? [-1, 1] : [k++ % 2 ? 1 : -1]) {
      const o = side * (s.w / 2 + c.sh + off);
      fn(s, side, s.x + s.rx * o, s.z + s.rz * o);
    }
  }
}

/** A gate that spans the road (torii, castle arches). */
function overRoad(c: WorldCtx, fractions: number[], build: (span: number) => THREE.Object3D): void {
  for (const f of fractions) {
    let s = c.track.at(c.track.length * f);
    for (let k = 0; (s.bridge || s.ramp) && k < 20; k++) s = c.track.at(c.track.length * f + k * 5);
    const g = build(s.w + 2 * (c.sh + 0.9));
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = -Math.atan2(s.tz, s.tx);
    c.root.add(shadow(g));
  }
}

function lake(c: WorldCtx, x: number, z: number, r: number, water = '#3fd8e0', rim = '#f2d89a'): void {
  put(c, mesh(new THREE.CircleGeometry(r + 4, 40).rotateX(-Math.PI / 2), mat(rim)), x, z, 0.05);
  put(c, mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), mat(water, { roughness: 0.1, metalness: 0.1 })), x, z, 0.08);
}

function bathers(c: WorldCtx, x: number, z: number, r: number, n = 3): void {
  const group: THREE.Group[] = [];
  const looks = [
    { hat: 'flowers' as const, glasses: 'none' as const },
    { hat: 'none' as const, glasses: 'shades' as const },
    { hat: 'none' as const, glasses: 'none' as const },
  ];
  for (let i = 0; i < n; i++) {
    const l = looks[i % 3];
    const capy = buildCapybara({ ...DEFAULT_CAPY, hat: l.hat, glasses: l.glasses, outfit: 'tee', outfitColor: '#a8693d' }, false);
    const a = 1.2 + i * (6 / n);
    capy.group.position.set(x + Math.cos(a) * r * 0.55, -0.45, z + Math.sin(a) * r * 0.45);
    capy.group.rotation.y = -a + Math.PI;
    capy.group.scale.setScalar(1.4);
    mergeStatic(capy.group);
    c.root.add(capy.group);
    c.keep.add(capy.group);
    group.push(capy.group);
  }
  c.updates.push((t) => group.forEach((b, i) => (b.position.y = -0.4 + Math.sin(t * 1.2 + i) * 0.08)));
}

function smokeColumn(c: WorldCtx, x: number, y: number, z: number, size: number, rise: number, color = '#e8e2dc', n = 6): void {
  const puffs: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), c.own(new THREE.MeshStandardMaterial({ color, flatShading: true, transparent: true, opacity: 0.8, depthWrite: false })));
    c.root.add(p);
    c.keep.add(p);
    puffs.push(p);
  }
  c.updates.push((t) =>
    puffs.forEach((p, i) => {
      const life = (t * 0.08 + i / n) % 1;
      p.position.set(x + Math.sin(i * 3) * size * 0.8 + life * size * 2, y + life * rise, z - life * size);
      p.scale.setScalar(0.6 + life * 1.6);
      (p.material as THREE.MeshStandardMaterial).opacity = 0.8 * (1 - life);
    }),
  );
}

function volcano(c: WorldCtx, x: number, z: number, k: number): void {
  const h = 200 * k;
  put(c, mesh(new THREE.ConeGeometry(260 * k, h, 9, 1, true), mat('#6b5a63')), x, z, h / 2 - 1);
  put(c, mesh(new THREE.CylinderGeometry(42 * k, 60 * k, 18 * k, 9), mat('#ff6a2a', { emissive: '#ff4a00', emissiveIntensity: 0.9 })), x, z, h - 8 * k);
  smokeColumn(c, x, h + 6 * k, z, 24 * k, 160 * k);
}

function falls(c: WorldCtx, x: number, z: number, top: number, width: number, rot: number): void {
  const g = new THREE.Group();
  const rock = mat('#9a8f86');
  const cliff = mesh(new THREE.BoxGeometry(width + 30, top + 4, 22), rock, 0, (top + 4) / 2 - 0.2, 11);
  g.add(cliff, mesh(new THREE.DodecahedronGeometry((width + 30) * 0.55, 0).scale(1, 0.25, 0.5), mat('#5fb84a'), 0, top + 3.6, 11));
  const fallTex = tex.waterfall();
  fallTex.repeat.set(1, 2);
  const fall = mesh(new THREE.PlaneGeometry(width, top), c.own(new THREE.MeshStandardMaterial({ map: fallTex, transparent: true, opacity: 0.92, roughness: 0.2 })), 0, top / 2, -0.3);
  fall.rotation.y = Math.PI;
  g.add(fall);
  g.add(mesh(new THREE.CircleGeometry(width * 0.9, 24).rotateX(-Math.PI / 2), mat('#3fd8e0', { roughness: 0.1, metalness: 0.1 }), 0, 0.08, -width * 0.6));
  put(c, g, x, z, 0, rot);
  c.keep.add(fall);
  c.updates.push((_t, dt) => (fallTex.offset.y += dt * 1.4));
}

const stripes = (a: string, b: string, n = 8) => {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 8;
  const g = cv.getContext('2d')!;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? b : a;
    g.fillRect((i * 128) / n, 0, 128 / n + 1, 8);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

function house(wall: string, roof: string, w = 7, h = 4): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w, h, w * 0.8), mat(wall), 0, h / 2, 0));
  const rf = mesh(new THREE.ConeGeometry(w * 0.78, h * 0.8, 4), mat(roof), 0, h + h * 0.4, 0);
  rf.rotation.y = Math.PI / 4;
  g.add(rf);
  g.add(mesh(new THREE.BoxGeometry(1.1, 1.9, 0.1), mat('#6b4424'), 0, 0.95, w * 0.4 + 0.02));
  return g;
}

function towers(c: WorldCtx, n: number, lit: string, walls: string[]): void {
  for (let i = 0; i < n; i++) {
    const p = c.spot(14, i % 3 ? 'out' : 'far');
    if (!p) continue;
    const h = 25 + c.r() * 70;
    const w = 12 + c.r() * 10;
    const t = tex.windows(walls[i % walls.length], lit, 3 + i);
    t.repeat.set(w / 12, h / 20);
    const m = c.own(new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, ...(c.theme.night ? { emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.55 } : {}) }));
    const tw = put(c, mesh(new THREE.BoxGeometry(w, h, w), m), p.x, p.z, h / 2);
    tw.rotation.y = c.r() * Math.PI;
  }
}

export const LANDMARKS: Record<string, L> = {
  // ---------- Coconut Coast: the original hand-built island ----------
  coconut(c) {
    const sc = c.track.def.scenery!;
    const plankMat = c.data.plankMat as THREE.Material;
    const ocean = mesh(new THREE.PlaneGeometry(5000, 5000), mat('#14b3d6', { roughness: 0.18, metalness: 0.15 }), 0, -0.45, 0);
    ocean.rotation.x = -Math.PI / 2;
    c.root.add(ocean);
    const cx = 58;
    const cz = 88;
    c.root.add(flat(superellipse(cx, cz, 318, 186, 4, 0.03, 3), c.own(new THREE.MeshStandardMaterial({ color: '#61dfe0', transparent: true, opacity: 0.75, roughness: 0.2 })), -0.25));
    const sandTex = tex.sand();
    sandTex.repeat.set(0.05, 0.05);
    const sandMat = c.own(new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.95 }));
    c.root.add(flat(superellipse(cx, cz, 300, 172, 4, 0.03, 3), sandMat, 0));
    const grassTex = tex.grass();
    grassTex.repeat.set(0.04, 0.04);
    c.root.add(flat(superellipse(cx, cz + 22, 250, 128, 4, 0.05, 9), c.own(new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 })), 0.03));
    const lag = mesh(new THREE.CircleGeometry(sc.lagoon.r + 5, 40), sandMat, sc.lagoon.x, 0.05, sc.lagoon.z);
    lag.rotation.x = -Math.PI / 2;
    c.root.add(lag);
    const water = mesh(new THREE.CircleGeometry(sc.lagoon.r, 40), mat('#3fd8e0', { roughness: 0.1, metalness: 0.1 }), sc.lagoon.x, 0.08, sc.lagoon.z);
    water.rotation.x = -Math.PI / 2;
    c.root.add(water);
    const wf = sc.waterfall;
    c.blockers.push(
      (x, z) => Math.hypot(x - sc.lagoon.x, z - sc.lagoon.z) < sc.lagoon.r + 3,
      (x, z) => z > wf.z - 6 && Math.abs(x - wf.x) < 70,
      (_x, z) => z < sc.oceanZ + 2,
      (x, z) => ((x - cx) / 290) ** 4 + ((z - cz) / 165) ** 4 > 1,
    );

    // Beach huts on stilts, with piers.
    const thatch = mat('#d8b45a');
    const wood = mat('#c98f55');
    const woodDark = mat('#8a5a32');
    for (const h of sc.huts) {
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(8, 0.35, 7), plankMat, 0, 1.6, 0));
      for (const [x, z] of [[-3.6, -3.1], [3.6, -3.1], [-3.6, 3.1], [3.6, 3.1]]) g.add(mesh(new THREE.CylinderGeometry(0.18, 0.2, 2.6, 6), woodDark, x, 0.4, z));
      g.add(mesh(new THREE.BoxGeometry(5, 2.8, 4.4), wood, 0, 3.2, 0));
      g.add(mesh(new THREE.BoxGeometry(1.1, 1.8, 0.1), woodDark, 0, 2.7, 2.22));
      const roof = mesh(new THREE.ConeGeometry(4.6, 3.2, 4), thatch, 0, 6.2, 0);
      roof.rotation.y = Math.PI / 4;
      g.add(roof);
      const len = Math.abs(h.z - sc.oceanZ) + 2;
      g.add(mesh(new THREE.BoxGeometry(1.8, 0.25, len), plankMat, 0, 1.45, len / 2 + 3));
      put(c, g, h.x, h.z, 0, h.rot);
    }

    // Cliffs, waterfall, stone capybara.
    const rock = mat('#9a8f86');
    const rockDark = mat('#7f746c');
    const moss = mat('#5fb84a');
    const rocks: [number, number, number, number, number][] = [
      [wf.x, wf.z + 9, 26, wf.top + 2, 18],
      [wf.x - 30, wf.z + 12, 30, wf.top + 8, 24],
      [wf.x + 30, wf.z + 10, 28, wf.top + 4, 22],
      [wf.x - 58, wf.z + 16, 26, wf.top - 4, 22],
      [wf.x + 58, wf.z + 14, 26, wf.top - 6, 20],
    ];
    for (const [x, z, w, h, d] of rocks) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, 2, 3, 2), rock);
      const p = g.geometry.attributes.position;
      const rr = rng(Math.round(x * 7 + z));
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > -h / 2 + 0.1) {
          p.setX(i, p.getX(i) + (rr() - 0.5) * 3);
          p.setZ(i, p.getZ(i) + (rr() - 0.5) * 3);
        }
      }
      g.geometry.computeVertexNormals();
      put(c, g, x, z, h / 2 - 0.2);
      const cap = mesh(new THREE.DodecahedronGeometry(w * 0.55, 0), moss, x, h - 0.4, z);
      cap.scale.set(1, 0.25, d / w);
      c.root.add(cap);
      for (let k = 0; k < 3; k++) put(c, mesh(new THREE.DodecahedronGeometry(2 + k, 0), k % 2 ? rock : rockDark), x + (k - 1) * w * 0.35, z - d / 2 - 1, 1);
    }
    const fallTex = tex.waterfall();
    fallTex.repeat.set(1, 2);
    const fall = mesh(new THREE.PlaneGeometry(wf.width, wf.top), c.own(new THREE.MeshStandardMaterial({ map: fallTex, transparent: true, opacity: 0.92, roughness: 0.2 })), wf.x, wf.top / 2, wf.z - 0.2);
    fall.rotation.y = Math.PI;
    c.root.add(fall);
    const foam: THREE.Mesh[] = [];
    for (let i = 0; i < 7; i++) {
      const f = mesh(new THREE.IcosahedronGeometry(1.6, 0), mat('#ffffff', { transparent: true, opacity: 0.85 }), wf.x - wf.width / 2 + (i + 0.5) * (wf.width / 7), 0.4, wf.z - 2);
      c.root.add(f);
      c.keep.add(f);
      foam.push(f);
    }
    const statue = buildCapybara({ ...DEFAULT_CAPY, fur: '#a59a90', nose: '#8a5a44', hat: 'flowers', glasses: 'none', outfit: 'tee', outfitColor: '#a59a90', eyes: 'relaxed', mouth: 'serene' }, false);
    statue.group.scale.setScalar(9);
    put(c, statue.group, wf.x - 30, wf.z + 12, wf.top + 7, Math.PI / 2);
    bathers(c, sc.lagoon.x, sc.lagoon.z, 32);
    volcano(c, -80, 760, 1);
    for (const [x, z, s] of [[-260, -320, 40], [120, -420, 55], [420, -260, 34]]) c.root.add(mesh(new THREE.ConeGeometry(s, s * 0.35, 8), mat('#5fb84a'), x, s * 0.12, z));
    c.keep.add(fall);
    c.updates.push((t, dt) => {
      fallTex.offset.y += dt * 1.4;
      foam.forEach((f, i) => f.scale.setScalar(0.8 + Math.sin(t * 5 + i * 1.7) * 0.25));
    });
  },

  // ---------- Tropical ----------
  temple(c) {
    const p = c.spot(32, 'out') ?? c.spot(32, 'far');
    if (!p) return;
    const g = new THREE.Group();
    const stone = mat('#8f9a7a');
    for (let k = 0; k < 5; k++) g.add(mesh(new THREE.BoxGeometry(50 - k * 9, 5, 50 - k * 9), k % 2 ? stone : mat('#7c8a68'), 0, 2.5 + k * 5, 0));
    g.add(mesh(new THREE.BoxGeometry(8, 25, 30), mat('#a0a888'), 0, 12, 18));
    g.add(mesh(new THREE.CylinderGeometry(2.5, 2, 2, 8), mat('#c9a43a'), 0, 26, 0));
    const flame = mesh(new THREE.IcosahedronGeometry(1.8, 0), glowMat(c, '#ffb347'), 0, 28, 0);
    g.add(flame);
    c.keep.add(flame);
    put(c, g, p.x, p.z, 0, face(c, p.x, p.z));
    c.updates.push((t) => flame.scale.set(1, 1 + Math.sin(t * 9) * 0.25, 1));
  },
  river(c) {
    const p = c.spot(34, 'in') ?? c.spot(34, 'out');
    if (!p) return;
    lake(c, p.x, p.z, 30, '#3fc8e0', '#c8b080');
    c.data.lake = p;
    bathers(c, p.x, p.z, 30, 4);
  },
  tubes(c) {
    const p = c.data.lake as { x: number; z: number } | undefined;
    if (!p) return;
    const rings: THREE.Mesh[] = [];
    const cols = ['#ff5f7e', '#ffd23f', '#59c8ff', '#7ed06a'];
    for (let i = 0; i < 6; i++) {
      const m = mesh(new THREE.TorusGeometry(1.4, 0.5, 8, 16).rotateX(Math.PI / 2), mat(cols[i % 4], { roughness: 0.4 }), p.x + Math.cos(i) * 16, 0.2, p.z + Math.sin(i * 1.7) * 14);
      c.root.add(m);
      c.keep.add(m);
      rings.push(m);
    }
    c.updates.push((t) => rings.forEach((m, i) => (m.position.y = 0.15 + Math.sin(t * 1.5 + i) * 0.1)));
  },
  lighthouse(c) {
    const p = c.spot(10, 'out');
    if (!p) return;
    const g = new THREE.Group();
    for (let k = 0; k < 6; k++) g.add(mesh(new THREE.CylinderGeometry(3.4 - k * 0.3, 3.7 - k * 0.3, 5, 12), mat(k % 2 ? '#e8473c' : '#ffffff'), 0, 2.5 + k * 5, 0));
    g.add(mesh(new THREE.CylinderGeometry(2.2, 2.2, 3, 10), glowMat(c, '#fff4b0'), 0, 31.5, 0));
    g.add(mesh(new THREE.ConeGeometry(2.8, 3, 10), mat('#2b2633'), 0, 34.5, 0));
    const beam = mesh(new THREE.ConeGeometry(6, 60, 16, 1, true).rotateZ(Math.PI / 2).translate(30, 0, 0), c.own(new THREE.MeshBasicMaterial({ color: '#fff4b0', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })), 0, 31.5, 0);
    g.add(beam);
    c.keep.add(beam);
    put(c, g, p.x, p.z);
    beam.castShadow = false;
    c.updates.push((t) => (beam.rotation.y = t * 0.8));
  },
  boats(c) {
    for (let i = 0; i < 5; i++) {
      const p = c.spot(8, 'far');
      if (!p) continue;
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(10, 2, 4), mat(['#e8473c', '#2a8ff0', '#ffd23f'][i % 3]), 0, 0.6, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 9, 5), mat('#6b4424'), 0, 5, 0));
      g.add(mesh(new THREE.PlaneGeometry(4, 6), c.own(new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide })), 1.6, 5.5, 0));
      put(c, g, p.x, p.z, -0.3, c.r() * 6);
      c.keep.add(g);
      c.updates.push((t) => (g.rotation.z = Math.sin(t * 1.3 + i) * 0.05));
    }
  },
  melons(c) {
    for (let i = 0; i < 6; i++) {
      const p = c.spot(9, i % 2 ? 'in' : 'out');
      if (!p) continue;
      const g = new THREE.Group();
      const half = Math.PI;
      g.add(mesh(new THREE.CylinderGeometry(7, 7, 2.6, 20, 1, false, 0, half).rotateX(Math.PI / 2), mat('#ff5f7e'), 0, 0, 0));
      g.add(mesh(new THREE.CylinderGeometry(7.6, 7.6, 2.4, 20, 1, true, 0, half).rotateX(Math.PI / 2), c.own(new THREE.MeshStandardMaterial({ color: '#3f9a3a', side: THREE.DoubleSide, roughness: 0.7 }))));
      for (let k = 0; k < 6; k++) g.add(mesh(new THREE.SphereGeometry(0.35, 5, 4), mat('#2b2633'), Math.cos(0.4 + k * 0.45) * 4, Math.sin(0.4 + k * 0.45) * 4, 1.35));
      g.rotation.z = Math.PI / 2;
      const w = new THREE.Group();
      w.add(g);
      put(c, w, p.x, p.z, 0, c.r() * 6);
    }
  },
  falls(c) {
    const p = c.spot(30, 'out');
    if (p) falls(c, p.x, p.z, 22, 16, face(c, p.x, p.z) + Math.PI);
  },

  // ---------- Chill ----------
  onsen(c) {
    const p = c.spot(22, 'in') ?? c.spot(22, 'out');
    if (!p) return;
    lake(c, p.x, p.z, 16, '#8ee8f0', '#8a8478');
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      put(c, mesh(new THREE.DodecahedronGeometry(2 + (i % 3) * 0.6, 0), mat('#7a7468')), p.x + Math.cos(a) * 19, p.z + Math.sin(a) * 19, 0.8);
    }
    smokeColumn(c, p.x, 1, p.z, 4, 22, '#ffffff', 8);
    bathers(c, p.x, p.z, 18, 3);
  },
  torii(c) {
    const red = mat('#d8342a');
    overRoad(c, [0.22, 0.45, 0.7], (span) => {
      const g = new THREE.Group();
      for (const side of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.55, 0.65, 9, 10), red, 0, 4.5, (side * span) / 2));
      g.add(mesh(new THREE.BoxGeometry(1.2, 1, span + 6), mat('#2b2633'), 0, 9.3, 0));
      g.add(mesh(new THREE.BoxGeometry(0.8, 0.8, span + 2), red, 0, 7.5, 0));
      return g;
    });
  },
  steam() {
    /* steam rises from the onsen pool (built with it) */
  },
  chalets(c) {
    for (let i = 0; i < 8; i++) {
      const p = c.spot(8, i % 3 ? 'out' : 'in');
      if (p) put(c, house(['#a8693d', '#c98f55', '#8a5a32'][i % 3], '#ffffff', 8, 5), p.x, p.z, 0, face(c, p.x, p.z));
    }
  },
  snowmen(c) {
    for (let i = 0; i < 10; i++) {
      const p = c.spot(3, 'any');
      if (!p) continue;
      const g = new THREE.Group();
      const snow = mat('#ffffff');
      g.add(mesh(new THREE.SphereGeometry(1.6, 10, 8), snow, 0, 1.4, 0), mesh(new THREE.SphereGeometry(1.15, 10, 8), snow, 0, 3.4, 0), mesh(new THREE.SphereGeometry(0.8, 10, 8), snow, 0, 4.8, 0));
      g.add(mesh(new THREE.ConeGeometry(0.18, 0.9, 6).rotateX(Math.PI / 2), mat('#ff9a1f'), 0, 4.8, 1));
      g.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.8, 10), mat('#2b2633'), 0, 5.7, 0));
      put(c, g, p.x, p.z, 0, face(c, p.x, p.z));
    }
  },
  snowfall(c) {
    const n = 1200;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(c.r() - 0.5) * 120, c.r() * 40, (c.r() - 0.5) * 120], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const dg = dot.getContext('2d')!;
    const grad = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = grad;
    dg.fillRect(0, 0, 32, 32);
    const pts = new THREE.Points(g, c.own(new THREE.PointsMaterial({ color: '#ffffff', size: 0.3, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false })));
    c.root.add(pts);
    c.keep.add(pts);
    c.updates.push((_t, dt, f) => {
      const a = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) {
        let y = a.getY(i) - dt * 3;
        if (y < 0) y += 40;
        a.setY(i, y);
      }
      a.needsUpdate = true;
      pts.position.set(f.x, f.y - 5, f.z);
    });
  },
  pagoda(c) {
    const p = c.spot(16, 'in') ?? c.spot(16, 'out');
    if (!p) return;
    const g = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const w = 14 - k * 2.2;
      g.add(mesh(new THREE.BoxGeometry(w, 4, w), mat('#c0392b'), 0, 2 + k * 5.2, 0));
      const roof = mesh(new THREE.ConeGeometry(w * 0.95, 2.2, 4), mat('#2b2633'), 0, 5.1 + k * 5.2, 0);
      roof.rotation.y = Math.PI / 4;
      g.add(roof);
    }
    g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 6, 6), mat('#c9a43a'), 0, 29, 0));
    put(c, g, p.x, p.z, 0, face(c, p.x, p.z));
  },
  pond(c) {
    const p = c.spot(20, 'any');
    if (!p) return;
    lake(c, p.x, p.z, 16, '#4ac0c8', '#a8c88a');
    const fish: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const f = mesh(new THREE.SphereGeometry(0.6, 6, 4).scale(1.8, 0.5, 0.8), mat(i % 2 ? '#ff9a1f' : '#ffffff'), p.x, 0.1, p.z);
      c.root.add(f);
      c.keep.add(f);
      fish.push(f);
    }
    c.updates.push((t) => fish.forEach((f, i) => {
      const a = t * 0.4 + i * 1.3;
      f.position.set(p.x + Math.cos(a) * (6 + i * 1.5), 0.1, p.z + Math.sin(a) * (6 + i * 1.5));
      f.rotation.y = -a;
    }));
  },

  // ---------- Neon ----------
  towers(c) {
    towers(c, 24, c.theme.night ? '#ffd8a0' : '#bfe4ff', c.theme.night ? ['#1d1240', '#2a2a3a', '#2c1a5a'] : ['#c0c6cf', '#a8b0bc', '#e0d8c8']);
  },
  neon(c) {
    const cols = ['#ff4fd8', '#59c8ff', '#ffd23f', '#7ed06a'];
    let i = 0;
    roadside(c, 45, 3, (s, side, x, z) => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(0.3, 7, 0.3), mat('#2b2633'), 0, 3.5, 0));
      g.add(mesh(new THREE.BoxGeometry(6, 2.2, 0.3), glowMat(c, cols[i++ % 4]), 0, 7.5, 0));
      g.add(mesh(new THREE.BoxGeometry(6.4, 2.6, 0.2), mat('#1d1240'), 0, 7.5, -0.2));
      put(c, g, x, z, 0, Math.atan2(-s.tx, -s.tz) + (side > 0 ? 0 : 0));
    });
  },
  billboards(c) {
    const t = new THREE.TextureLoader().load('assets/logo.webp');
    t.colorSpace = THREE.SRGBColorSpace;
    const face = c.own(new THREE.MeshStandardMaterial({ map: t, color: '#ffffff', roughness: 0.6 }));
    const board = mat('#1d1240');
    roadside(c, 120, 5, (s, _side, x, z) => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(0.5, 8, 0.5), mat('#555555'), -3, 4, 0), mesh(new THREE.BoxGeometry(0.5, 8, 0.5), mat('#555555'), 3, 4, 0));
      g.add(mesh(new THREE.BoxGeometry(11, 6, 0.4), board, 0, 10, -0.25));
      g.add(mesh(new THREE.PlaneGeometry(10, 5), face, 0, 10, 0));
      put(c, g, x, z, 0, Math.atan2(-s.tx, -s.tz));
    });
  },
  discoball(c) {
    const ball = mesh(new THREE.IcosahedronGeometry(14, 2), mat('#d8d8f0', { metalness: 0.9, roughness: 0.15, flatShading: true, emissive: '#3a2a6a', emissiveIntensity: 0.6 }), c.b.cx, 55, c.b.cz);
    c.root.add(ball);
    c.keep.add(ball);
    c.root.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 60, 5), mat('#555555'), c.b.cx, 90, c.b.cz));
    c.updates.push((t) => (ball.rotation.y = t * 0.4));
  },
  dancefloor(c) {
    const p = c.spot(22, 'in') ?? c.spot(22, 'out');
    if (!p) return;
    const n = 8;
    const tile = new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(tile, c.own(new THREE.MeshBasicMaterial({ color: '#ffffff' })), n * n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n * n; i++) {
      m.makeTranslation(p.x + ((i % n) - n / 2 + 0.5) * 5, 0.1, p.z + (Math.floor(i / n) - n / 2 + 0.5) * 5);
      im.setMatrixAt(i, m);
    }
    const cols = ['#ff4fd8', '#59c8ff', '#ffd23f', '#7a4be0', '#7ed06a'].map((x) => new THREE.Color(x));
    let last = -1;
    const paint = (k: number) => {
      for (let i = 0; i < n * n; i++) im.setColorAt(i, cols[(i * 7 + k + Math.floor(i / n)) % cols.length]);
      im.instanceColor!.needsUpdate = true;
    };
    paint(0);
    c.root.add(im);
    c.keep.add(im);
    c.updates.push((t) => {
      const k = Math.floor(t * 2);
      if (k !== last) paint((last = k));
    });
  },
  beams(c) {
    const cols = ['#ff4fd8', '#59c8ff', '#ffd23f', '#7ed06a'];
    const beams: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const p = c.spot(4, 'out');
      if (!p) continue;
      const b = mesh(new THREE.ConeGeometry(5, 120, 12, 1, true).translate(0, -60, 0), c.own(new THREE.MeshBasicMaterial({ color: cols[i % 4], transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })), p.x, 120, p.z);
      b.rotation.x = Math.PI;
      c.root.add(b);
      c.keep.add(b);
      beams.push(b);
    }
    c.updates.push((t) => beams.forEach((b, i) => {
      b.rotation.set(Math.PI + Math.sin(t * 0.7 + i) * 0.35, 0, Math.cos(t * 0.5 + i * 2) * 0.35);
    }));
  },
  stalls(c) {
    const awnings = ['#e8473c', '#2a8ff0', '#ffd23f', '#7ed06a'].map((col) => c.own(new THREE.MeshStandardMaterial({ map: stripes(col, '#ffffff'), roughness: 0.8 })));
    let i = 0;
    roadside(c, 24, 4, (s, _side, x, z) => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(5, 1.2, 2.4), mat('#8a5a32'), 0, 0.6, 0));
      for (const px of [-2.4, 2.4]) g.add(mesh(new THREE.BoxGeometry(0.15, 3.2, 0.15), mat('#6b4424'), px, 1.6, -1));
      const aw = mesh(new THREE.BoxGeometry(5.6, 0.2, 3), awnings[i++ % 4], 0, 3.2, -0.2);
      aw.rotation.x = 0.25;
      g.add(aw);
      for (let k = 0; k < 4; k++) g.add(mesh(new THREE.SphereGeometry(0.35, 6, 4), mat(['#ff9a1f', '#ffd23f', '#e8473c'][k % 3]), -1.8 + k * 1.2, 1.4, 0.4));
      put(c, g, x, z, 0, Math.atan2(-s.tx, -s.tz) + Math.PI / 2 * 0);
    });
  },
  lanterns(c) {
    const pts: THREE.Vector3[] = [];
    roadside(c, 7, 0.4, (s, _side, x, z) => pts.push(new THREE.Vector3(x, s.y + 4.2, z)), true);
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.45, 8, 6).scale(1, 1.25, 1), c.own(new THREE.MeshBasicMaterial({ color: '#ffffff' })), pts.length);
    const cols = ['#ff6a3a', '#ffb347', '#ff4f6d'].map((x) => new THREE.Color(x));
    const m = new THREE.Matrix4();
    pts.forEach((p, i) => {
      im.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z));
      im.setColorAt(i, cols[i % 3]);
    });
    c.root.add(im);
    roadside(c, 28, 0.4, (s, _side, x, z) => put(c, mesh(new THREE.BoxGeometry(0.2, 4.6, 0.2), mat('#3a2a2a')), x, z, s.y + 2.3), true);
  },

  // ---------- Chaos ----------
  bigvolcano(c) {
    const p = c.spot(120, 'far');
    if (p) volcano(c, p.x, p.z, 0.8);
  },
  lava(c) {
    const lavaMat = mat('#ff6a2a', { emissive: '#ff4a00', emissiveIntensity: 1 });
    const pools: THREE.Mesh[] = [];
    for (let i = 0; i < 7; i++) {
      const p = c.spot(9, i % 2 ? 'in' : 'out');
      if (!p) continue;
      const r = 5 + c.r() * 5;
      put(c, mesh(new THREE.CircleGeometry(r + 2, 18).rotateX(-Math.PI / 2), mat('#2a1a1a')), p.x, p.z, 0.05);
      const l = mesh(new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2), lavaMat, p.x, 0.08, p.z);
      c.root.add(l);
      pools.push(l);
    }
    smokeColumn(c, c.b.cx, 0, c.b.cz + c.b.rz + 40, 8, 50, '#8a7a7a', 5);
  },
  rocks(c) {
    for (let i = 0; i < 30; i++) {
      const p = c.spot(3, 'any');
      if (!p) continue;
      const k = 1.5 + c.r() * 3.5;
      const m = put(c, mesh(new THREE.DodecahedronGeometry(k, 0), mat(i % 2 ? '#3a2a2a' : '#4a3434')), p.x, p.z, k * 0.5);
      m.rotation.set(c.r() * 3, c.r() * 3, 0);
    }
  },
  ferris(c) {
    const p = c.spot(24, 'out') ?? c.spot(24, 'in');
    if (!p) return;
    const base = new THREE.Group();
    for (const s of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.8, 30, 0.8), mat('#ffffff'), 0, 15, s * 3);
      leg.rotation.x = s * 0.0;
      base.add(leg);
    }
    put(c, base, p.x, p.z, 0, face(c, p.x, p.z) + Math.PI / 2);
    const wheel = new THREE.Group();
    wheel.add(mesh(new THREE.TorusGeometry(20, 0.6, 6, 40), mat('#ff4f6d')));
    for (let k = 0; k < 12; k++) {
      const sp = mesh(new THREE.BoxGeometry(0.3, 40, 0.3), mat('#ffffff'));
      sp.rotation.z = (k / 12) * Math.PI;
      wheel.add(sp);
    }
    const cars: THREE.Mesh[] = [];
    const cols = ['#ffd23f', '#59c8ff', '#7ed06a', '#ff9ad0'];
    for (let k = 0; k < 10; k++) {
      const car = mesh(new THREE.BoxGeometry(3, 2.6, 3), mat(cols[k % 4]));
      c.root.add(car);
      c.keep.add(car);
      cars.push(car);
    }
    wheel.position.set(p.x, 31, p.z);
    wheel.rotation.y = face(c, p.x, p.z) + Math.PI / 2;
    c.root.add(wheel);
    c.keep.add(wheel);
    const ax = new THREE.Vector3();
    c.updates.push((t) => {
      wheel.rotation.z = t * 0.15;
      cars.forEach((car, k) => {
        const a = t * 0.15 + (k / 10) * Math.PI * 2;
        ax.set(Math.cos(a) * 20, Math.sin(a) * 20 - 2, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), wheel.rotation.y);
        car.position.set(p.x + ax.x, 31 + ax.y, p.z + ax.z);
        car.rotation.y = wheel.rotation.y;
      });
    });
  },
  bigtop(c) {
    const p = c.spot(22, 'in') ?? c.spot(22, 'out');
    if (!p) return;
    const t = stripes('#e8473c', '#ffffff', 16);
    t.wrapS = THREE.RepeatWrapping;
    const m = c.own(new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(18, 18, 8, 24, 1, true), c.own(new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, side: THREE.DoubleSide })), 0, 4, 0));
    g.add(mesh(new THREE.ConeGeometry(20, 14, 24), m, 0, 15, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 5, 5), mat('#555555'), 0, 24, 0));
    g.add(mesh(new THREE.PlaneGeometry(3, 1.8), c.own(new THREE.MeshStandardMaterial({ color: '#ffd23f', side: THREE.DoubleSide })), 1.5, 25.5, 0));
    put(c, g, p.x, p.z);
  },
  balloons(c) {
    const cols = ['#ff4f6d', '#ffd23f', '#59c8ff', '#7ed06a', '#b98bff'];
    const all: THREE.Group[] = [];
    for (let i = 0; i < 14; i++) {
      const p = c.spot(2, 'any');
      if (!p) continue;
      const g = new THREE.Group();
      g.add(mesh(new THREE.SphereGeometry(1.4, 10, 8).scale(1, 1.2, 1), mat(cols[i % 5], { roughness: 0.3 }), 0, 0, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 5, 3), mat('#ffffff'), 0, -3.5, 0));
      g.position.set(p.x, 8 + c.r() * 8, p.z);
      c.root.add(g);
      c.keep.add(g);
      all.push(g);
    }
    c.updates.push((t) => all.forEach((g, i) => (g.position.y = 10 + Math.sin(t * 0.7 + i) * 1.5)));
  },
  floortiles(c) {
    const t = tex.tiles('#f4ecdc', '#7ab8e8');
    t.repeat.set(0.05, 0.05);
    c.root.add(flat(superellipse(c.b.cx, c.b.cz, c.b.rx + 120, c.b.rz + 120, 6, 0, 1), c.own(new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 })), 0.035));
  },
  giantprops(c) {
    const props: (() => THREE.Object3D)[] = [
      () => {
        const g = new THREE.Group();
        g.add(mesh(new THREE.CylinderGeometry(16, 13, 30, 24, 1, true), c.own(new THREE.MeshStandardMaterial({ color: '#ff6a2a', side: THREE.DoubleSide, roughness: 0.4 })), 0, 15, 0));
        g.add(mesh(new THREE.TorusGeometry(8, 2.2, 8, 18, Math.PI), mat('#ff6a2a', { roughness: 0.4 }), 16, 15, 0).rotateZ(-Math.PI / 2));
        return g;
      },
      () => mesh(new THREE.TorusGeometry(14, 6, 12, 24).rotateX(Math.PI / 2), mat('#ff9ad0', { roughness: 0.5 }), 0, 6, 0),
      () => mesh(new THREE.CylinderGeometry(26, 22, 2, 32), mat('#ffffff', { roughness: 0.3 }), 0, 1, 0),
      () => {
        const g = new THREE.Group();
        g.add(mesh(new THREE.BoxGeometry(30, 22, 18), mat('#c0c6cf', { metalness: 0.5, roughness: 0.3 }), 0, 11, 0));
        for (const x of [-6, 6]) g.add(mesh(new THREE.BoxGeometry(3, 1, 12), mat('#2b2633'), x, 22.1, 0));
        return g;
      },
      () => {
        const g = new THREE.Group();
        g.add(mesh(new THREE.BoxGeometry(4, 1, 60), mat('#c0c6cf', { metalness: 0.6, roughness: 0.3 }), 0, 0.5, 0));
        for (const x of [-3, -1, 1, 3]) g.add(mesh(new THREE.BoxGeometry(0.8, 0.8, 14), mat('#c0c6cf', { metalness: 0.6, roughness: 0.3 }), x * 1.5, 0.5, 34));
        return g;
      },
      () => {
        const g = new THREE.Group();
        g.add(mesh(new THREE.SphereGeometry(10, 16, 12), mat('#e8473c', { roughness: 0.4 }), 0, 10, 0));
        g.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 4, 6), mat('#6b4424'), 0, 21, 0));
        return g;
      },
    ];
    props.forEach((build, i) => {
      const p = c.spot(30, i % 2 ? 'out' : 'far') ?? c.spot(30, 'far');
      if (p) put(c, build(), p.x, p.z, 0, c.r() * 6);
    });
  },
  rainbows(c) {
    const cols = ['#ff4f6d', '#ff9a1f', '#ffd23f', '#7ed06a', '#59c8ff', '#b98bff'];
    for (let k = 0; k < 3; k++) {
      const p = c.spot(80, 'far');
      if (!p) continue;
      const g = new THREE.Group();
      cols.forEach((col, i) => g.add(mesh(new THREE.TorusGeometry(90 - i * 5, 2.6, 5, 48, Math.PI), c.own(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.75, depthWrite: false })))));
      g.position.set(p.x, 0, p.z);
      g.rotation.y = face(c, p.x, p.z) + Math.PI / 2;
      c.root.add(g);
    }
  },

  // ---------- Mana ----------
  bigcrystal(c) {
    const cols = ['#b98bff', '#7fe9ff', '#9a6aff'];
    for (let i = 0; i < 6; i++) {
      const p = c.spot(10, i % 2 ? 'in' : 'out');
      if (!p) continue;
      const g = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const o = mesh(new THREE.OctahedronGeometry(2.4, 0).scale(1, 4 + (k % 3) * 1.5, 1), mat(cols[k % 3], { emissive: cols[k % 3], emissiveIntensity: 0.45, roughness: 0.25, flatShading: true }), (k - 2) * 2.5, 8, (k % 2) * 2);
        o.rotation.z = (k - 2) * 0.22;
        g.add(o);
      }
      put(c, g, p.x, p.z);
      const light = new THREE.PointLight(cols[i % 3], 60, 40, 1.6);
      light.position.set(p.x, 10, p.z);
      if (i < 3) c.root.add(light);
    }
  },
  cave(c) {
    const rock = mat('#2a1a4a');
    const N = 28;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const x = c.b.cx + Math.cos(a) * (c.b.rx + 90);
      const z = c.b.cz + Math.sin(a) * (c.b.rz + 90);
      const h = 50 + c.r() * 50;
      const m = put(c, mesh(new THREE.DodecahedronGeometry(40, 0).scale(1, h / 40, 1), rock), x, z, h * 0.3);
      m.rotation.y = c.r() * 6;
    }
  },
  pyramids(c) {
    for (let i = 0; i < 3; i++) {
      const p = c.spot(70, 'far');
      if (!p) continue;
      const h = 70 + i * 25;
      const m = put(c, mesh(new THREE.ConeGeometry(h * 1.1, h, 4), mat('#d8b070')), p.x, p.z, h / 2);
      m.rotation.y = Math.PI / 4;
    }
  },
  mesas(c) {
    for (let i = 0; i < 6; i++) {
      const p = c.spot(40, i < 2 ? 'out' : 'far');
      if (!p) continue;
      const h = 20 + c.r() * 40;
      put(c, mesh(new THREE.CylinderGeometry(25 + c.r() * 15, 35 + c.r() * 15, h, 9), mat(i % 2 ? '#c8703a' : '#b05a30')), p.x, p.z, h / 2);
    }
  },
  islands(c) {
    const all: THREE.Group[] = [];
    for (let i = 0; i < 7; i++) {
      const p = c.spot(30, 'far');
      if (!p) continue;
      const g = new THREE.Group();
      const r = 14 + c.r() * 16;
      g.add(mesh(new THREE.ConeGeometry(r, r * 1.4, 8).rotateX(Math.PI), mat('#9a7a5a'), 0, -r * 0.7, 0));
      g.add(mesh(new THREE.CylinderGeometry(r, r, 1.5, 8), mat('#7ed06a'), 0, 0.5, 0));
      g.add(mesh(new THREE.ConeGeometry(2.5, 7, 7), mat('#3a8a50'), r * 0.3, 4.5, 0));
      g.position.set(p.x, 20 + c.r() * 40, p.z);
      c.root.add(g);
      c.keep.add(g);
      all.push(g);
    }
    c.updates.push((t) => all.forEach((g, i) => (g.position.y += Math.sin(t * 0.4 + i) * 0.01)));
  },
  airballoons(c) {
    const cols = ['#ff4f6d', '#ffd23f', '#59c8ff', '#7a4be0'];
    const all: THREE.Group[] = [];
    for (let i = 0; i < 6; i++) {
      const p = c.spot(10, i % 2 ? 'far' : 'any');
      if (!p) continue;
      const g = new THREE.Group();
      g.add(mesh(new THREE.SphereGeometry(6, 14, 10).scale(1, 1.2, 1), c.own(new THREE.MeshStandardMaterial({ map: stripes(cols[i % 4], '#ffffff', 10), roughness: 0.6 }))));
      g.add(mesh(new THREE.BoxGeometry(2.4, 1.6, 2.4), mat('#8a5a32'), 0, -10, 0));
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 4, 3), mat('#2b2633'), x, -7.5, z));
      g.position.set(p.x, 30 + c.r() * 30, p.z);
      c.root.add(g);
      c.keep.add(g);
      all.push(g);
    }
    c.updates.push((t) => all.forEach((g, i) => {
      g.position.y += Math.sin(t * 0.3 + i) * 0.02;
      g.rotation.y = t * 0.05 + i;
    }));
  },
  castle(c) {
    const p = c.spot(40, 'in') ?? c.spot(40, 'out') ?? c.spot(40, 'far');
    if (!p) return;
    c.data.castle = p;
    const g = new THREE.Group();
    const stone = mat('#b8b0a0');
    const dark = mat('#8a8478');
    const roof = mat('#7a4be0');
    const W = 28;
    for (const [x, z, w, d] of [[0, -W / 2, W, 2], [0, W / 2, W, 2], [-W / 2, 0, 2, W], [W / 2, 0, 2, W]]) {
      g.add(mesh(new THREE.BoxGeometry(w, 9, d), stone, x, 4.5, z));
      const n = Math.round(Math.max(w, d) / 3);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n - 0.5;
        g.add(mesh(new THREE.BoxGeometry(1.2, 1.4, 1.2), dark, x + (w > d ? t * w : 0), 9.7, z + (d > w ? t * d : 0)));
      }
    }
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      g.add(mesh(new THREE.CylinderGeometry(3.4, 3.6, 16, 10), stone, (x * W) / 2, 8, (z * W) / 2));
      g.add(mesh(new THREE.ConeGeometry(4.2, 7, 10), roof, (x * W) / 2, 19.5, (z * W) / 2));
    }
    g.add(mesh(new THREE.BoxGeometry(12, 22, 12), stone, 0, 11, 0));
    g.add(mesh(new THREE.ConeGeometry(9, 10, 4), roof, 0, 27, 0).rotateY(Math.PI / 4));
    g.add(mesh(new THREE.BoxGeometry(5, 7, 0.4), mat('#6b4424'), 0, 3.5, W / 2 + 1.05));
    put(c, g, p.x, p.z, 0, face(c, p.x, p.z));
  },
  moat(c) {
    const p = c.data.castle as { x: number; z: number } | undefined;
    if (!p) return;
    put(c, mesh(new THREE.RingGeometry(23, 30, 40).rotateX(-Math.PI / 2), mat('#3a9ad0', { roughness: 0.1, metalness: 0.1 })), p.x, p.z, 0.07);
  },
  flags(c) {
    const cols = ['#7a4be0', '#ffd23f', '#e8473c', '#59c8ff'];
    const flags: THREE.Mesh[] = [];
    let i = 0;
    roadside(c, 30, 1, (s, _side, x, z) => {
      put(c, mesh(new THREE.CylinderGeometry(0.1, 0.1, 6, 5), mat('#555555')), x, z, s.y + 3);
      const f = mesh(new THREE.ConeGeometry(0.9, 3, 3).rotateZ(-Math.PI / 2).translate(1.5, 0, 0), mat(cols[i++ % 4], { side: THREE.DoubleSide }), x, s.y + 5.4, z);
      c.root.add(f);
      c.keep.add(f);
      flags.push(f);
    });
    c.updates.push((t) => flags.forEach((f, k) => (f.rotation.y = Math.sin(t * 2 + k) * 0.5 + t * 0.0)));
  },
};
