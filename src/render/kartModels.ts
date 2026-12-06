import { skinMaterial } from './patterns';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { KartLoadout } from '../game/cosmetics';
import { BAKED, bakeColor } from './batch';
import { mat } from './materials';

/**
 * The ten karts, each with its own silhouette, plus the shared parts (wheels, spoilers,
 * exhausts, underglow, livery decal, number plate). PLACEHOLDER procedural art.
 * Local space: +x forward, +y up, +z right.
 */

export interface KartBuild {
  body: THREE.Group;
  /** Wheel mounts: x, z, radius, width, front (steers). */
  wheels: { x: number; z: number; r: number; w: number; front: boolean }[];
  seat: THREE.Vector3;
  exhaust: THREE.Vector3[];
}

interface Shape {
  wheels: { x: number; z: number; r: number; w: number; front: boolean }[];
  seat: [number, number, number];
  exhaust: [number, number, number];
  spoiler: [number, number, number] | null;
  hood: [number, number, number, number, number] | null; // x, y, z, length, width
  plate: [number, number, number];
  glow: [number, number];
}

const W = (x: number, z: number, r: number, w: number, front: boolean) => ({ x, z, r, w, front });

const SHAPES: Record<KartLoadout['kart'], Shape> = {
  chillmobile: { wheels: [W(0.78, -0.72, 0.36, 0.32, true), W(0.78, 0.72, 0.36, 0.32, true), W(-0.74, -0.78, 0.44, 0.42, false), W(-0.74, 0.78, 0.44, 0.42, false)], seat: [-0.28, 0.5, 0], exhaust: [-1.08, 0.5, 0.3], spoiler: [-1.0, 1.22, 0], hood: [0.62, 0.8, 0, 0.6, 0.9], plate: [-1.17, 0.42, 0], glow: [2.4, 1.4] },
  coconut: { wheels: [W(0.85, -0.8, 0.42, 0.36, true), W(0.85, 0.8, 0.42, 0.36, true), W(-0.78, -0.84, 0.48, 0.44, false), W(-0.78, 0.84, 0.48, 0.44, false)], seat: [-0.25, 0.48, 0], exhaust: [-1.05, 0.55, 0.32], spoiler: [-1.0, 1.35, 0], hood: [0.7, 0.72, 0, 0.6, 0.8], plate: [-1.12, 0.42, 0], glow: [2.5, 1.5] },
  hottub: { wheels: [W(0.65, -0.72, 0.3, 0.26, true), W(0.65, 0.72, 0.3, 0.26, true), W(-0.65, -0.72, 0.34, 0.3, false), W(-0.65, 0.72, 0.34, 0.3, false)], seat: [-0.05, 0.62, 0], exhaust: [-1.1, 0.55, 0.28], spoiler: null, hood: null, plate: [-1.16, 0.45, 0], glow: [2.0, 1.6] },
  banana: { wheels: [W(0.85, -0.6, 0.32, 0.28, true), W(0.85, 0.6, 0.32, 0.28, true), W(-0.8, -0.66, 0.38, 0.34, false), W(-0.8, 0.66, 0.38, 0.34, false)], seat: [-0.2, 0.5, 0], exhaust: [-1.55, 0.72, 0], spoiler: [-1.1, 1.2, 0], hood: null, plate: [-1.35, 0.42, 0], glow: [2.6, 1.2] },
  duck: { wheels: [W(0.7, -0.66, 0.3, 0.26, true), W(0.7, 0.66, 0.3, 0.26, true), W(-0.7, -0.7, 0.34, 0.3, false), W(-0.7, 0.7, 0.34, 0.3, false)], seat: [-0.45, 0.85, 0], exhaust: [-1.25, 0.5, 0.3], spoiler: null, hood: null, plate: [-1.28, 0.45, 0], glow: [2.4, 1.6] },
  camper: { wheels: [W(0.8, -0.76, 0.36, 0.3, true), W(0.8, 0.76, 0.36, 0.3, true), W(-0.8, -0.76, 0.38, 0.32, false), W(-0.8, 0.76, 0.38, 0.32, false)], seat: [0.18, 0.55, 0], exhaust: [-1.25, 0.45, 0.35], spoiler: [-0.9, 1.95, 0], hood: [0.95, 0.78, 0, 0.35, 0.95], plate: [-1.27, 0.55, 0], glow: [2.6, 1.6] },
  bigchill: { wheels: [W(1.05, -0.78, 0.38, 0.32, true), W(1.05, 0.78, 0.38, 0.32, true), W(-1.0, -0.8, 0.42, 0.36, false), W(-1.0, 0.8, 0.42, 0.36, false)], seat: [-0.35, 0.5, 0], exhaust: [-1.55, 0.42, 0.4], spoiler: [-1.35, 1.15, 0], hood: [0.85, 0.74, 0, 0.9, 1.0], plate: [-1.6, 0.48, 0], glow: [3.2, 1.6] },
  tater: { wheels: [W(0.62, -0.68, 0.34, 0.32, true), W(0.62, 0.68, 0.34, 0.32, true), W(-0.62, -0.72, 0.42, 0.42, false), W(-0.62, 0.72, 0.42, 0.42, false)], seat: [-0.15, 0.62, 0], exhaust: [-0.85, 1.0, 0.3], spoiler: null, hood: null, plate: [-1.0, 0.5, 0], glow: [2.0, 1.4] },
  bamboo: { wheels: [W(0.85, -0.82, 0.42, 0.34, true), W(0.85, 0.82, 0.42, 0.34, true), W(-0.82, -0.86, 0.46, 0.4, false), W(-0.82, 0.86, 0.46, 0.4, false)], seat: [-0.2, 0.55, 0], exhaust: [-1.1, 0.6, 0.3], spoiler: [-1.0, 1.4, 0], hood: null, plate: [-1.15, 0.45, 0], glow: [2.5, 1.6] },
  golden: { wheels: [W(0.85, -0.72, 0.34, 0.3, true), W(0.85, 0.72, 0.34, 0.3, true), W(-0.8, -0.78, 0.42, 0.4, false), W(-0.8, 0.78, 0.42, 0.4, false)], seat: [-0.3, 0.45, 0], exhaust: [-1.2, 0.45, 0.3], spoiler: [-1.08, 1.12, 0], hood: [0.7, 0.66, 0, 0.7, 0.8], plate: [-1.25, 0.4, 0], glow: [2.6, 1.4] },
};

function box(g: THREE.Group, w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.rotation.z = rz;
  mesh.castShadow = true;
  g.add(mesh);
  return mesh;
}
function ball(g: THREE.Group, r: number, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, detail = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), m);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  g.add(mesh);
  return mesh;
}
function tube(g: THREE.Group, r: number, len: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0, seg = 7): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, 0, rz);
  mesh.castShadow = true;
  g.add(mesh);
  return mesh;
}

const texCache = new Map<string, THREE.Texture>();
function canvasTexture(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  let t = texCache.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(key, t);
  }
  return t;
}

function liveryTexture(kind: KartLoadout['livery'], trim: string): THREE.Texture | null {
  return canvasTexture(`liv-${kind}-${trim}`, 128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = trim;
    if (kind === 'stripe') {
      g.fillRect(44, 0, 14, 128);
      g.fillRect(70, 0, 14, 128);
    } else if (kind === 'checker') {
      for (let y = 0; y < 128; y += 16) for (let x = (y / 16) % 2 ? 16 : 0; x < 128; x += 32) g.fillRect(x, y, 16, 16);
    } else if (kind === 'dots') {
      for (let y = 12; y < 128; y += 28) for (let x = (y / 28) % 2 ? 26 : 12; x < 128; x += 28) {
        g.beginPath();
        g.arc(x, y, 7, 0, Math.PI * 2);
        g.fill();
      }
    } else if (kind === 'flames') {
      g.fillStyle = '#ff6a2a';
      g.beginPath();
      g.moveTo(0, 128);
      for (let x = 0; x <= 128; x += 16) g.lineTo(x + 8, 40 + ((x / 16) % 2) * 30), g.lineTo(x + 16, 110);
      g.lineTo(128, 128);
      g.fill();
      g.fillStyle = '#ffd23f';
      g.beginPath();
      g.moveTo(0, 128);
      for (let x = 0; x <= 128; x += 16) g.lineTo(x + 8, 75 + ((x / 16) % 2) * 20), g.lineTo(x + 16, 118);
      g.lineTo(128, 128);
      g.fill();
    }
  });
}

function plateTexture(text: string): THREE.Texture | null {
  return canvasTexture(`plate-${text}`, 128, 48, (g) => {
    g.fillStyle = '#fff6e2';
    g.fillRect(0, 0, 128, 48);
    g.strokeStyle = '#1d1240';
    g.lineWidth = 4;
    g.strokeRect(2, 2, 124, 44);
    g.fillStyle = '#1d1240';
    g.font = 'bold 26px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 64, 26);
  });
}

/** Tyre + hub in one vertex-coloured mesh (one draw call per wheel). */
export function wheelMesh(style: KartLoadout['wheels'], r: number, w: number): THREE.Mesh {
  const tyreC = new THREE.Color(style === 'wooden' ? '#8a5a32' : '#1f1b24');
  const hubC = new THREE.Color(style === 'golden' ? '#ffd23f' : style === 'racing' ? '#d9dde3' : style === 'wooden' ? '#5a3a1e' : '#ffd23f');
  const width = style === 'chunky' ? w * 1.25 : style === 'racing' ? w * 0.85 : w;
  const rad = style === 'chunky' ? r * 1.1 : r;
  const parts = [
    bakeColor(new THREE.CylinderGeometry(rad, rad, width, 14).toNonIndexed(), tyreC),
    bakeColor(new THREE.CylinderGeometry(rad * (style === 'racing' ? 0.7 : 0.55), rad * (style === 'racing' ? 0.7 : 0.55), width + 0.02, 8).toNonIndexed(), hubC),
  ];
  if (style === 'chunky') {
    for (let i = 0; i < 8; i++) {
      const lug = new THREE.BoxGeometry(0.08, width + 0.04, 0.12).toNonIndexed();
      const a = (i / 8) * Math.PI * 2;
      lug.translate(Math.cos(a) * rad, 0, Math.sin(a) * rad);
      parts.push(bakeColor(lug, tyreC.clone().multiplyScalar(1.4)));
    }
  }
  if (style === 'golden') parts.push(bakeColor(new THREE.TorusGeometry(rad * 0.98, 0.03, 4, 16).rotateX(Math.PI / 2).toNonIndexed(), new THREE.Color('#ffd23f')));
  const m = new THREE.Mesh(mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p; }))!, BAKED);
  m.castShadow = true;
  return m;
}

export function buildKart(load: KartLoadout): KartBuild {
  const S = SHAPES[load.kart] ?? SHAPES.chillmobile;
  const g = new THREE.Group();
  const paint = load.wrap && load.wrap !== 'none' ? skinMaterial(load.wrap, load.paint, { roughness: 0.4 }) : mat(load.paint, { roughness: 0.4 });
  const trim = mat(load.trim, { roughness: 0.5 });
  const dark = mat('#2b2633');
  const chrome = mat('#d9dde3', { metalness: 0.6, roughness: 0.3 });
  const wood = mat('#b07a46');
  const woodDark = mat('#7d5532');

  switch (load.kart) {
    case 'chillmobile':
      box(g, 2.0, 0.28, 1.15, dark, 0, 0.36, 0);
      box(g, 1.5, 0.36, 1.2, paint, -0.05, 0.6, 0);
      box(g, 0.75, 0.3, 1.0, paint, 0.95, 0.52, 0, -0.18);
      box(g, 0.22, 0.22, 1.36, trim, 1.28, 0.4, 0);
      for (const z of [-0.72, 0.72]) box(g, 1.1, 0.3, 0.26, trim, -0.1, 0.52, z);
      box(g, 0.2, 0.75, 0.9, dark, -0.62, 0.95, 0);
      break;
    case 'coconut': {
      box(g, 1.9, 0.26, 1.1, dark, 0, 0.42, 0);
      box(g, 1.4, 0.32, 1.15, paint, -0.1, 0.62, 0);
      ball(g, 0.62, mat('#7d5532'), 0.85, 0.62, 0, 1, 0.6, 0.9);
      ball(g, 0.12, mat('#3a2418'), 1.35, 0.7, -0.15, 1, 1, 1, 0);
      ball(g, 0.12, mat('#3a2418'), 1.35, 0.7, 0.15, 1, 1, 1, 0);
      // Roll cage
      for (const z of [-0.5, 0.5]) {
        tube(g, 0.05, 1.0, trim, -0.55, 1.1, z);
        tube(g, 0.05, 0.9, trim, -0.15, 1.3, z, 0, Math.PI / 2.6);
      }
      tube(g, 0.05, 1.0, trim, -0.55, 1.6, 0, Math.PI / 2);
      box(g, 0.2, 0.7, 0.9, dark, -0.62, 0.95, 0);
      break;
    }
    case 'hottub': {
      const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.78, 0.8, 14), wood);
      tub.position.y = 0.72;
      tub.castShadow = true;
      g.add(tub);
      for (const y of [0.45, 0.95]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.83, 0.04, 4, 18), woodDark);
        band.rotation.x = Math.PI / 2;
        band.position.y = y;
        g.add(band);
      }
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.07, 5, 18), trim);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 1.12;
      g.add(rim);
      const water = new THREE.Mesh(new THREE.CircleGeometry(0.8, 18), mat('#3fd8e0', { roughness: 0.15 }));
      water.rotation.x = -Math.PI / 2;
      water.position.y = 1.0;
      g.add(water);
      for (const [x, z] of [[0.4, 0.4], [-0.3, 0.5], [0.5, -0.35]]) ball(g, 0.07, mat('#ffffff'), x, 1.04, z, 1, 1, 1, 0);
      box(g, 0.5, 0.5, 0.7, paint, -0.95, 0.55, 0);
      box(g, 1.9, 0.18, 1.0, dark, 0, 0.3, 0);
      break;
    }
    case 'banana': {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(1.3, 0.85, 0), new THREE.Vector3(0.6, 0.55, 0), new THREE.Vector3(-0.3, 0.45, 0), new THREE.Vector3(-1.1, 0.6, 0), new THREE.Vector3(-1.45, 0.95, 0)]);
      const b = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.42, 9, false), paint);
      b.castShadow = true;
      g.add(b);
      ball(g, 0.42, paint, 1.3, 0.85, 0, 1, 1, 1);
      ball(g, 0.2, mat('#5a3a1e'), 1.55, 0.95, 0);
      ball(g, 0.42, paint, -1.45, 0.95, 0);
      tube(g, 0.24, 0.5, trim, -1.55, 0.72, 0, 0, Math.PI / 2, 10);
      box(g, 1.7, 0.2, 0.9, dark, 0, 0.3, 0);
      break;
    }
    case 'duck': {
      ball(g, 0.85, paint, -0.1, 0.75, 0, 1.45, 0.75, 1.0);
      ball(g, 0.45, paint, 0.85, 1.3, 0);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 6), mat('#ff9a1f'));
      beak.rotation.z = -Math.PI / 2;
      beak.position.set(1.32, 1.22, 0);
      g.add(beak);
      ball(g, 0.07, mat('#1d1240'), 1.15, 1.45, -0.22, 1, 1, 1, 0);
      ball(g, 0.07, mat('#1d1240'), 1.15, 1.45, 0.22, 1, 1, 1, 0);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 6), paint);
      tail.rotation.z = Math.PI / 2.6;
      tail.position.set(-1.25, 1.05, 0);
      g.add(tail);
      box(g, 1.8, 0.18, 1.0, dark, 0, 0.3, 0);
      break;
    }
    case 'camper': {
      box(g, 2.3, 0.3, 1.25, dark, 0, 0.4, 0);
      box(g, 2.3, 0.4, 1.3, paint, 0, 0.7, 0);
      box(g, 1.2, 1.05, 1.3, trim, -0.55, 1.42, 0);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.2, 12, 1, false, 0, Math.PI), trim);
      roof.rotation.set(0, 0, Math.PI / 2);
      roof.rotation.order = 'ZXY';
      roof.position.set(-0.55, 1.95, 0);
      roof.scale.set(1, 1, 0.35);
      g.add(roof);
      for (const z of [-0.66, 0.66]) box(g, 0.7, 0.4, 0.02, mat('#8fe3ff', { roughness: 0.1 }), -0.55, 1.5, z);
      box(g, 0.25, 0.5, 1.2, paint, 1.05, 0.95, 0, -0.3);
      box(g, 0.08, 0.2, 1.36, chrome, 1.17, 0.5, 0);
      break;
    }
    case 'bigchill': {
      box(g, 3.0, 0.3, 1.3, dark, 0, 0.42, 0);
      box(g, 2.9, 0.38, 1.38, paint, 0, 0.7, 0);
      box(g, 0.1, 0.3, 1.1, chrome, 1.48, 0.62, 0);
      for (let i = -3; i <= 3; i++) box(g, 0.12, 0.26, 0.03, dark, 1.5, 0.62, i * 0.14);
      for (const z of [-0.6, 0.6]) {
        const fin = box(g, 0.7, 0.4, 0.06, trim, -1.2, 1.0, z);
        fin.rotation.z = 0.35;
      }
      box(g, 0.2, 0.7, 1.0, mat('#ffffff'), -0.75, 1.0, 0);
      box(g, 0.08, 0.06, 1.4, chrome, 0, 0.9, 0);
      break;
    }
    case 'tater': {
      const geo = new THREE.IcosahedronGeometry(0.9, 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const n = 1 + 0.08 * Math.sin(x * 5 + z * 3) + 0.06 * Math.cos(y * 7);
        p.setXYZ(i, x * n * 1.25, y * n * 0.6, z * n * 0.85);
      }
      geo.computeVertexNormals();
      const tater = new THREE.Mesh(geo, paint);
      tater.position.y = 0.7;
      tater.castShadow = true;
      g.add(tater);
      for (const [x, y, z] of [[0.7, 0.85, 0.3], [0.2, 1.05, -0.4], [-0.6, 0.95, 0.45], [0.9, 0.7, -0.2]]) ball(g, 0.06, mat('#5a3a1e'), x, y, z, 1, 0.5, 1, 0);
      for (const z of [-0.3, 0.3]) tube(g, 0.1, 0.7, chrome, -0.85, 0.95, z, 0, -0.3);
      break;
    }
    case 'bamboo': {
      const bam = mat('#9fcf6a');
      const rope = mat('#d8b45a');
      for (const z of [-0.55, 0.55]) tube(g, 0.08, 2.1, bam, 0, 0.5, z, 0, Math.PI / 2);
      for (const x of [-0.8, -0.2, 0.5, 1.0]) tube(g, 0.07, 1.2, bam, x, 0.52, 0, Math.PI / 2);
      for (const [x, z] of [[-0.8, -0.55], [-0.8, 0.55], [1.0, -0.55], [1.0, 0.55]]) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 4, 8), rope);
        r.position.set(x, 0.52, z);
        g.add(r);
      }
      box(g, 0.9, 0.12, 0.9, paint, -0.25, 0.62, 0);
      box(g, 0.15, 0.7, 0.8, paint, -0.65, 0.95, 0);
      tube(g, 0.03, 1.2, bam, -0.9, 1.3, 0.45);
      const flag = box(g, 0.4, 0.26, 0.02, trim, -0.7, 1.78, 0.45);
      flag.rotation.y = 0.2;
      break;
    }
    case 'golden': {
      // The Golden Capy is always gold; paint colours its trim stripe instead.
      const gold = mat('#ffd23f', { roughness: 0.25, metalness: 0.55 });
      box(g, 2.1, 0.26, 1.15, dark, 0, 0.34, 0);
      box(g, 1.6, 0.3, 1.2, gold, -0.05, 0.56, 0);
      box(g, 0.85, 0.24, 1.0, gold, 1.0, 0.48, 0, -0.14);
      for (const z of [-0.7, 0.7]) box(g, 1.3, 0.22, 0.2, trim, -0.1, 0.5, z);
      box(g, 0.2, 0.7, 0.9, dark, -0.62, 0.92, 0);
      // Hood ornament: a tiny serene capybara head.
      ball(g, 0.12, mat('#ffd23f', { metalness: 0.6, roughness: 0.25 }), 1.3, 0.72, 0, 1.3, 1, 1);
      break;
    }
  }

  // Steering wheel
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 6, 14), dark);
  wheelRing.position.set(S.seat[0] + 0.8, S.seat[1] + 0.48, 0);
  wheelRing.rotation.set(0, Math.PI / 2, 0.5);
  g.add(wheelRing);

  // Spoiler
  if (S.spoiler && load.spoiler !== 'none') {
    const [x, y, z] = S.spoiler;
    if (load.spoiler === 'surfboard') {
      const board = ball(g, 0.5, mat('#ffffff'), x - 0.1, y + 0.1, z, 0.5, 1.6, 0.12);
      board.rotation.x = Math.PI / 2;
      box(g, 0.06, 0.06, 1.5, trim, x - 0.1, y + 0.1, z);
      for (const zz of [-0.3, 0.3]) box(g, 0.06, 0.4, 0.06, dark, x, y - 0.2, zz);
    } else {
      const big = load.spoiler === 'big';
      for (const zz of [-0.4, 0.4]) box(g, 0.08, big ? 0.7 : 0.5, 0.08, dark, x + 0.05, y - (big ? 0.15 : 0.25), zz);
      box(g, big ? 0.55 : 0.42, 0.07, big ? 1.8 : 1.5, paint, x, y + (big ? 0.15 : 0), z);
      box(g, big ? 0.56 : 0.44, 0.14, 0.06, trim, x, y + (big ? 0.15 : 0), -(big ? 0.9 : 0.75));
      box(g, big ? 0.56 : 0.44, 0.14, 0.06, trim, x, y + (big ? 0.15 : 0), big ? 0.9 : 0.75);
    }
  }

  // Exhausts
  const exhaust: THREE.Vector3[] = [];
  if (load.exhaust !== 'none') {
    const [x, y, z] = S.exhaust;
    const zs = load.kart === 'banana' ? [0] : load.exhaust === 'quad' ? [-z - 0.12, -z + 0.06, z - 0.06, z + 0.12] : [-z, z];
    for (const zz of zs) {
      const pipe = tube(g, load.exhaust === 'quad' ? 0.06 : 0.08, 0.36, chrome, x, y, zz, 0, Math.PI / 2, 8);
      pipe.scale.y = 1;
      exhaust.push(new THREE.Vector3(x - 0.25, y, zz));
    }
  } else exhaust.push(new THREE.Vector3(S.exhaust[0] - 0.2, S.exhaust[1], 0));

  // Livery decal on the hood
  if (S.hood && load.livery !== 'none') {
    const tex = liveryTexture(load.livery, load.trim);
    if (tex) {
      const [x, y, z, l, w] = S.hood;
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(l, w), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(x, y + 0.012, z);
      g.add(decal);
    }
  }

  // Number plate
  const ptex = plateTexture(load.plate);
  if (ptex) {
    const [x, y, z] = S.plate;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), new THREE.MeshBasicMaterial({ map: ptex }));
    plate.position.set(x - 0.01, y, z);
    plate.rotation.y = -Math.PI / 2;
    g.add(plate);
  }

  // Underglow
  if (load.glow !== 'none') {
    const [l, w] = S.glow;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(l, w), new THREE.MeshBasicMaterial({ color: load.glow, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.08;
    glow.name = 'glow';
    g.add(glow);
  }

  return { body: g, wheels: S.wheels, seat: new THREE.Vector3(...S.seat), exhaust };
}

export const TRAIL_COLORS: Record<KartLoadout['trail'], [string, string]> = {
  classic: ['#ffb347', '#59c8ff'],
  blue: ['#59c8ff', '#b98bff'],
  pink: ['#ff4fd8', '#ffd23f'],
  leaves: ['#7ee06a', '#ffd23f'],
  bubbles: ['#bff4ff', '#ffffff'],
  rainbow: ['#ff4f6d', '#7ee06a'],
};
