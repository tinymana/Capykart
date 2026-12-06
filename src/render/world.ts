import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Sample, Track } from '../game/track';
import { mergeStatic } from './batch';
import { DEFAULT_CAPY } from '../game/cosmetics';
import { buildCapybara, mat } from './models';
import * as tex from './textures';

/**
 * Coconut Coast scenery, generated from the track spline: road, kerbs, sand shoulders, fences,
 * causeway walls, the wooden bridge, island, ocean, lagoon and waterfall, palms, beach huts, the
 * start arch with the CD's logo, corner chevrons, a stone capybara and a smoking volcano.
 * All geometry is procedural PLACEHOLDER art in the approved palette.
 */

export interface World {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  update(t: number, dt: number, focus: THREE.Vector3): void;
}

type Cat = 'road' | 'bridge' | 'ramp';
const catOf = (s: Sample): Cat => (s.bridge ? 'bridge' : s.ramp ? 'ramp' : 'road');

function rng(seed: number) {
  let a = seed;
  return () => ((a = (a * 16807) % 2147483647) / 2147483647);
}

/** Split the closed loop into runs of one category; each run includes the next sample to close gaps. */
function runs(track: Track, want: (c: Cat) => boolean): number[][] {
  const S = track.samples;
  const n = S.length;
  let start = 0;
  while (start < n && catOf(S[start]) === catOf(S[(start - 1 + n) % n])) start++;
  if (start === n) start = 0;
  const out: number[][] = [];
  let cur: number[] = [];
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    const c = catOf(S[i]);
    if (!want(c)) {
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
  a: (s: Sample) => number; // lateral offset of edge A
  b: (s: Sample) => number; // lateral offset of edge B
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

function superellipse(cx: number, cz: number, rx: number, rz: number, p: number, noise: number, seed: number): THREE.Shape {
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

function flat(shape: THREE.Shape, m: THREE.Material, y: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 2), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

function colored(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  ng.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = ng.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return ng;
}

function palmGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.26, 0.42, 9, 7, 6);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i) + 4.5;
    tp.setX(i, tp.getX(i) + (y / 9) ** 2 * 1.3);
    tp.setY(i, y);
  }
  trunk.computeVertexNormals();
  // Banded bark from vertex colours (cheaper than ring geometry).
  const bark = colored(trunk, '#9a6b3f');
  const bc = bark.attributes.color as THREE.BufferAttribute;
  const bp = bark.attributes.position as THREE.BufferAttribute;
  const dark = new THREE.Color('#7d5532');
  for (let i = 0; i < bc.count; i++) if (Math.floor(bp.getY(i) / 1.5) % 2) bc.setXYZ(i, dark.r, dark.g, dark.b);
  parts.push(bark);
  const topX = 1.3;
  for (let f = 0; f < 7; f++) {
    const leaf = new THREE.PlaneGeometry(1.3, 5, 1, 5);
    const lp = leaf.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const along = lp.getY(i) + 2.5; // 0..5
      const across = lp.getX(i);
      lp.setXYZ(i, across * (1 - along / 6), -0.09 * along * along + Math.abs(across) * 0.25, along);
    }
    leaf.computeVertexNormals();
    leaf.rotateY((f / 7) * Math.PI * 2);
    leaf.translate(topX, 9, 0);
    parts.push(colored(leaf, f % 2 ? '#3fae4a' : '#57c35a'));
  }
  for (let c = 0; c < 3; c++) {
    const nut = new THREE.IcosahedronGeometry(0.28, 0);
    const a = (c / 3) * Math.PI * 2;
    nut.translate(topX + Math.cos(a) * 0.35, 8.6, Math.sin(a) * 0.35);
    parts.push(colored(nut, '#6b4a2a'));
  }
  return mergeGeometries(parts)!;
}

export function buildWorld(track: Track, quality: 'high' | 'low'): World {
  const scene = new THREE.Scene();
  const def = track.def;
  const sc = def.scenery;
  scene.background = tex.skyGradient();
  scene.fog = new THREE.Fog('#d4f1ff', 240, 1100);

  // --- Light ---
  scene.add(new THREE.HemisphereLight('#cdeeff', '#e8d3a0', 1.25));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
  sun.position.set(80, 140, -60);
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
  scene.add(sun, sun.target);

  // --- Ocean, island, lagoon ---
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), mat('#14b3d6', { roughness: 0.18, metalness: 0.15 }));
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.45;
  scene.add(ocean);
  const cx = 58;
  const cz = 88;
  scene.add(flat(superellipse(cx, cz, 318, 186, 4, 0.03, 3), mat('#61dfe0', { transparent: true, opacity: 0.75, roughness: 0.2 }), -0.25));
  const sandTex = tex.sand();
  sandTex.repeat.set(0.05, 0.05);
  const sandMat = new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.95 });
  scene.add(flat(superellipse(cx, cz, 300, 172, 4, 0.03, 3), sandMat, 0));
  const grassTex = tex.grass();
  grassTex.repeat.set(0.04, 0.04);
  scene.add(flat(superellipse(cx, cz + 22, 250, 128, 4, 0.05, 9), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 }), 0.03));
  const lag = new THREE.Mesh(new THREE.CircleGeometry(sc.lagoon.r + 5, 40), sandMat);
  lag.rotation.x = -Math.PI / 2;
  lag.position.set(sc.lagoon.x, 0.05, sc.lagoon.z);
  scene.add(lag);
  const water = new THREE.Mesh(new THREE.CircleGeometry(sc.lagoon.r, 40), mat('#3fd8e0', { roughness: 0.1, metalness: 0.1 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(sc.lagoon.x, 0.08, sc.lagoon.z);
  scene.add(water);

  // --- Road, kerbs, shoulders, causeway walls, fences ---
  const roadTex = tex.asphalt();
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 });
  const plankMat = new THREE.MeshStandardMaterial({ map: tex.planks(), roughness: 0.8 });
  const rampMat = new THREE.MeshStandardMaterial({ map: tex.rampStripes(), roughness: 0.6 });
  const kerbMat = new THREE.MeshStandardMaterial({ map: tex.kerb(), roughness: 0.7 });
  const shoulderTex = tex.sand();
  const shoulderMat = new THREE.MeshStandardMaterial({ map: shoulderTex, roughness: 0.95, color: '#f6e1ad' });
  const wallMat = mat('#b98a5a', { side: THREE.DoubleSide });
  const fenceMat = new THREE.MeshStandardMaterial({ map: tex.fence(), roughness: 0.8, side: THREE.DoubleSide });
  const sh = def.shoulder;
  const ground = runs(track, (c) => c !== 'bridge');
  const roadOnly = runs(track, (c) => c === 'road');
  const bridge = runs(track, (c) => c === 'bridge');
  const ramp = runs(track, (c) => c === 'ramp');
  const add = (g: THREE.BufferGeometry, m: THREE.Material, shadow = true) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = shadow;
    scene.add(mesh);
    return mesh;
  };
  const Y = (o: number) => (s: Sample) => s.y + o;
  add(strip(track, roadOnly, { a: (s) => -s.w / 2, b: (s) => s.w / 2, ya: Y(0.06), yb: Y(0.06), vScale: 10 }), roadMat);
  add(strip(track, ramp, { a: (s) => -s.w / 2, b: (s) => s.w / 2, ya: Y(0.06), yb: Y(0.06), vScale: 6 }), rampMat);
  add(strip(track, bridge, { a: (s) => -s.w / 2 - 0.6, b: (s) => s.w / 2 + 0.6, ya: Y(0.06), yb: Y(0.06), vScale: 4 }), plankMat);
  for (const side of [-1, 1]) {
    const e = (o: number) => (s: Sample) => side * (s.w / 2 + o);
    add(strip(track, ground, { a: e(0), b: e(1.1), ya: Y(0.075), yb: Y(0.075), vScale: 2 }), kerbMat);
    add(strip(track, ground, { a: e(1.1), b: e(sh + 0.3), ya: Y(0.04), yb: Y(0.04), vScale: 12 }), shoulderMat);
    // Causeway wall from the shoulder edge down into the ground.
    add(strip(track, ground, { a: e(sh + 0.3), b: e(sh + 1.6), ya: Y(0.04), yb: () => -0.4, vScale: 8 }), wallMat);
    // Fence along the barrier line.
    add(strip(track, ground, { a: e(sh - 0.1), b: e(sh - 0.1), ya: Y(0.04), yb: Y(1.0), vScale: 4 }), fenceMat);
    // Bridge railings and deck edge.
    add(strip(track, bridge, { a: e(0.55), b: e(0.55), ya: Y(0.06), yb: Y(1.1), vScale: 4 }), fenceMat);
    add(strip(track, bridge, { a: e(0.6), b: e(0.6), ya: Y(0.06), yb: Y(-0.8), vScale: 4 }), plankMat);
  }
  // Bridge pillars.
  const pillarGeo = new THREE.CylinderGeometry(0.35, 0.45, 1, 7);
  const pillarMat = mat('#8a5a32');
  for (const seg of bridge) {
    for (let k = 0; k < seg.length; k += 9) {
      const s = track.samples[seg[k]];
      for (const side of [-1, 1]) {
        const p = new THREE.Mesh(pillarGeo, pillarMat);
        p.scale.y = s.y;
        p.position.set(s.x + s.rx * side * (s.w / 2 + 0.3), s.y / 2 - 0.2, s.z + s.rz * side * (s.w / 2 + 0.3));
        p.castShadow = true;
        scene.add(p);
      }
    }
  }

  // --- Start / finish ---
  const s0 = track.at(0);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(2.4, s0.w), new THREE.MeshStandardMaterial({ map: tex.checker() }));
  line.rotation.x = -Math.PI / 2;
  line.rotation.z = Math.atan2(-s0.tz, s0.tx);
  line.position.set(s0.x, s0.y + 0.085, s0.z);
  line.receiveShadow = true;
  scene.add(line);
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
  const chk = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.5, span + 0.1), new THREE.MeshStandardMaterial({ map: tex.checker() }));
  chk.position.y = 8.1;
  arch.add(chk);
  const logoTex = new THREE.TextureLoader().load('assets/logo.webp');
  logoTex.colorSpace = THREE.SRGBColorSpace;
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5), new THREE.MeshBasicMaterial({ map: logoTex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.05 }));
  logo.position.set(0, 12.4, 0);
  logo.rotation.y = -Math.PI / 2;
  arch.add(logo);
  arch.position.set(s0.x, s0.y, s0.z);
  arch.rotation.y = -Math.atan2(s0.tz, s0.tx);
  scene.add(arch);

  // --- Corner chevrons ---
  const chevTex = tex.chevron();
  const chevMat = new THREE.MeshStandardMaterial({ map: chevTex, roughness: 0.6 });
  const chevMatL = new THREE.MeshStandardMaterial({ map: chevTex.clone(), roughness: 0.6 });
  chevMatL.map!.wrapS = THREE.RepeatWrapping;
  chevMatL.map!.repeat.x = -1;
  chevMatL.map!.needsUpdate = true;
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
    scene.add(g);
  }

  // --- Palms ---
  const r = rng(42);
  const palms: THREE.Matrix4[] = [];
  const clearOfTrack = (x: number, z: number, margin: number) => {
    const p = track.project(x, z);
    return Math.abs(p.d) > p.w / 2 + sh + margin;
  };
  const inLagoon = (x: number, z: number) => Math.hypot(x - sc.lagoon.x, z - sc.lagoon.z) < sc.lagoon.r + 3;
  const inCliffs = (x: number, z: number) => z > sc.waterfall.z - 6 && Math.abs(x - sc.waterfall.x) < 70;
  const tryPalm = (x: number, z: number) => {
    if (z < sc.oceanZ + 2 || inLagoon(x, z) || inCliffs(x, z) || !clearOfTrack(x, z, 2.5)) return;
    const m = new THREE.Matrix4();
    const sc2 = 0.8 + r() * 0.5;
    m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2), new THREE.Vector3(sc2, sc2, sc2));
    palms.push(m);
  };
  for (let s = 0; s < track.length; s += 11) {
    const smp = track.at(s);
    for (const side of [-1, 1]) {
      if (r() < 0.25) continue;
      const off = side * (smp.w / 2 + sh + 3.5 + r() * 12);
      tryPalm(smp.x + smp.rx * off + (r() - 0.5) * 4, smp.z + smp.rz * off + (r() - 0.5) * 4);
    }
  }
  for (let i = 0; i < 160; i++) tryPalm(cx - 240 + r() * 480, cz - 140 + r() * 270);
  for (let i = 0; i < 26; i++) tryPalm(-200 + r() * 480, sc.oceanZ + 3 + r() * 8);
  const palmMesh = new THREE.InstancedMesh(palmGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, side: THREE.DoubleSide }), palms.length);
  palms.forEach((m, i) => palmMesh.setMatrixAt(i, m));
  palmMesh.castShadow = true;
  scene.add(palmMesh);

  // --- Beach huts on stilts, with piers ---
  const thatch = mat('#d8b45a');
  const wood = mat('#c98f55');
  const woodDark = mat('#8a5a32');
  for (const h of sc.huts) {
    const g = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8, 0.35, 7), plankMat);
    deck.position.y = 1.6;
    g.add(deck);
    for (const [x, z] of [[-3.6, -3.1], [3.6, -3.1], [-3.6, 3.1], [3.6, 3.1]]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 2.6, 6), woodDark);
      st.position.set(x, 0.4, z);
      g.add(st);
    }
    const walls = new THREE.Mesh(new THREE.BoxGeometry(5, 2.8, 4.4), wood);
    walls.position.y = 3.2;
    g.add(walls);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 0.1), woodDark);
    door.position.set(0, 2.7, 2.22);
    g.add(door);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 3.2, 4), thatch);
    roof.position.y = 6.2;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, Math.abs(h.z - sc.oceanZ) + 2), plankMat);
    pier.position.set(0, 1.45, (Math.abs(h.z - sc.oceanZ) + 2) / 2 + 3);
    g.add(pier);
    g.position.set(h.x, 0, h.z);
    g.rotation.y = h.rot;
    g.traverse((o) => {
      (o as THREE.Mesh).castShadow = true;
      (o as THREE.Mesh).receiveShadow = true;
    });
    scene.add(g);
  }

  // --- Cliffs, waterfall, stone capybara ---
  const rock = mat('#9a8f86');
  const rockDark = mat('#7f746c');
  const moss = mat('#5fb84a');
  const wf = sc.waterfall;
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
    g.position.set(x, h / 2 - 0.2, z);
    g.castShadow = g.receiveShadow = true;
    scene.add(g);
    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(w * 0.55, 0), moss);
    cap.scale.set(1, 0.25, d / w);
    cap.position.set(x, h - 0.4, z);
    scene.add(cap);
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(2 + k, 0), k % 2 ? rock : rockDark);
      b.position.set(x + (k - 1) * w * 0.35, 1, z - d / 2 - 1);
      b.castShadow = true;
      scene.add(b);
    }
  }
  const fallTex = tex.waterfall();
  fallTex.repeat.set(1, 2);
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(wf.width, wf.top), new THREE.MeshStandardMaterial({ map: fallTex, transparent: true, opacity: 0.92, roughness: 0.2 }));
  fall.position.set(wf.x, wf.top / 2, wf.z - 0.2);
  fall.rotation.y = Math.PI;
  scene.add(fall);
  const foam: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 0), mat('#ffffff', { transparent: true, opacity: 0.85 }));
    f.position.set(wf.x - wf.width / 2 + (i + 0.5) * (wf.width / 7), 0.4, wf.z - 2);
    scene.add(f);
    foam.push(f);
  }
  // A giant, serene stone capybara watching over the course.
  const statue = buildCapybara({ ...DEFAULT_CAPY, fur: '#a59a90', nose: '#8a5a44', hat: 'flowers', glasses: 'none', outfit: 'tee', outfitColor: '#a59a90', eyes: 'relaxed', mouth: 'serene' }, false);
  statue.group.scale.setScalar(9);
  statue.group.position.set(wf.x - 30, wf.top + 7, wf.z + 12);
  statue.group.rotation.y = Math.PI / 2;
  scene.add(statue.group);

  // Lounging capybaras in the lagoon.
  const bathers: THREE.Group[] = [];
  const looks = [
    { hat: 'flowers' as const, glasses: 'none' as const },
    { hat: 'none' as const, glasses: 'shades' as const },
    { hat: 'none' as const, glasses: 'none' as const },
  ];
  looks.forEach((l, i) => {
    const c = buildCapybara({ ...DEFAULT_CAPY, hat: l.hat, glasses: l.glasses, outfit: 'tee', outfitColor: '#a8693d' }, false);
    const a = 1.2 + i * 1.1;
    c.group.position.set(sc.lagoon.x + Math.cos(a) * 18, -0.45, sc.lagoon.z + Math.sin(a) * 14);
    c.group.rotation.y = -a + Math.PI;
    c.group.scale.setScalar(1.4);
    scene.add(c.group);
    bathers.push(c.group);
  });

  // --- Volcano on the horizon ---
  const volcano = new THREE.Mesh(new THREE.ConeGeometry(260, 200, 9, 1, true), mat('#6b5a63'));
  volcano.position.set(-80, 99, 760);
  scene.add(volcano);
  const crater = new THREE.Mesh(new THREE.CylinderGeometry(42, 60, 18, 9), mat('#ff6a2a', { emissive: '#ff4a00', emissiveIntensity: 0.9 }));
  crater.position.set(-80, 192, 760);
  scene.add(crater);
  const smoke: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(24, 0), new THREE.MeshStandardMaterial({ color: '#e8e2dc', flatShading: true, transparent: true, opacity: 0.8 }));
    scene.add(p);
    smoke.push(p);
  }
  // Little islands out at sea.
  for (const [x, z, s] of [[-260, -320, 40], [120, -420, 55], [420, -260, 34]]) {
    const isle = new THREE.Mesh(new THREE.ConeGeometry(s, s * 0.35, 8), mat('#5fb84a'));
    isle.position.set(x, s * 0.12, z);
    scene.add(isle);
  }

  // Phones are limited by draw calls: fold every static part into one mesh per material.
  for (const b of bathers) mergeStatic(b);
  mergeStatic(scene, new Set<THREE.Object3D>([...foam, ...smoke, ...bathers, palmMesh]));

  const update = (t: number, dt: number, focus: THREE.Vector3) => {
    sun.target.position.copy(focus);
    sun.position.set(focus.x + 80, focus.y + 140, focus.z - 60);
    fallTex.offset.y += dt * 1.4;
    foam.forEach((f, i) => f.scale.setScalar(0.8 + Math.sin(t * 5 + i * 1.7) * 0.25));
    bathers.forEach((b, i) => (b.position.y = -0.5 + Math.sin(t * 1.2 + i) * 0.08));
    smoke.forEach((p, i) => {
      const life = (t * 0.06 + i / smoke.length) % 1;
      p.position.set(-80 + Math.sin(i * 3) * 20 + life * 60, 205 + life * 160, 760 - life * 30);
      p.scale.setScalar(0.6 + life * 1.6);
      (p.material as THREE.MeshStandardMaterial).opacity = 0.8 * (1 - life);
    });
  };

  return { scene, sun, update };
}
