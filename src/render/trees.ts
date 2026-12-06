import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TreeKind } from './themes';

/**
 * Roadside plants and props, one per course theme. Each is a few vertex-coloured parts merged
 * into one geometry so a whole forest is a single instanced draw call. PLACEHOLDER art.
 */

export function colored(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  if (ng.attributes.uv) ng.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = ng.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return ng;
}

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);

export function palmGeometry(): THREE.BufferGeometry {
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
      const along = lp.getY(i) + 2.5;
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

function blobTree(trunk: string, leaves: string[], h: number, r: number): THREE.BufferGeometry {
  const parts = [colored(at(new THREE.CylinderGeometry(0.3, 0.5, h, 6), 0, h / 2, 0), trunk)];
  const spots: [number, number, number, number][] = [[0, h + r * 0.4, 0, r], [r * 0.7, h, 0.3, r * 0.75], [-r * 0.6, h + 0.2, -0.4, r * 0.7], [0.2, h + 0.1, r * 0.7, r * 0.65]];
  spots.forEach(([x, y, z, s], i) => parts.push(colored(at(new THREE.IcosahedronGeometry(s, 0), x, y, z), leaves[i % leaves.length])));
  return mergeGeometries(parts)!;
}

function pine(snow: boolean): THREE.BufferGeometry {
  const parts = [colored(at(new THREE.CylinderGeometry(0.3, 0.4, 2, 6), 0, 1, 0), '#6b4a2a')];
  for (let k = 0; k < 3; k++) {
    const s = 3.4 - k * 0.9;
    parts.push(colored(at(new THREE.ConeGeometry(s, 3.4, 7), 0, 3 + k * 2.2, 0), k % 2 ? '#2f7a44' : '#3a8a50'));
    if (snow) parts.push(colored(at(new THREE.ConeGeometry(s * 0.55, 1.3, 7), 0, 4.1 + k * 2.2, 0), '#ffffff'));
  }
  return mergeGeometries(parts)!;
}

function bamboo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const a = k * 2.3;
    const x = Math.cos(a) * 0.9;
    const z = Math.sin(a) * 0.9;
    const h = 8 + (k % 3) * 2.5;
    parts.push(colored(at(new THREE.CylinderGeometry(0.16, 0.18, h, 5), x, h / 2, z), k % 2 ? '#7cbf4a' : '#8fcf5a'));
    const leaf = at(new THREE.IcosahedronGeometry(1.1, 0), x, h, z);
    leaf.scale(1, 0.4, 1);
    parts.push(colored(leaf, '#5fae3a'));
  }
  return mergeGeometries(parts)!;
}

function cactus(): THREE.BufferGeometry {
  const g = '#4f9a4a';
  return mergeGeometries([
    colored(at(new THREE.CylinderGeometry(0.6, 0.65, 6, 8), 0, 3, 0), g),
    colored(at(new THREE.SphereGeometry(0.6, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0, 6, 0), g),
    colored(at(new THREE.CylinderGeometry(0.4, 0.4, 2.2, 7), 1.3, 3.6, 0), g),
    colored(at(new THREE.CylinderGeometry(0.4, 0.4, 1.0, 7).rotateZ(Math.PI / 2), 0.8, 2.6, 0), g),
    colored(at(new THREE.CylinderGeometry(0.4, 0.4, 1.8, 7), -1.2, 3.2, 0), g),
    colored(at(new THREE.CylinderGeometry(0.4, 0.4, 0.8, 7).rotateZ(Math.PI / 2), -0.7, 2.4, 0), g),
  ])!;
}

function lollipop(): THREE.BufferGeometry {
  const head = at(new THREE.CylinderGeometry(1.8, 1.8, 0.5, 14).rotateX(Math.PI / 2), 0, 6, 0);
  const ring = at(new THREE.TorusGeometry(1.1, 0.25, 5, 14), 0, 6, 0.3);
  return mergeGeometries([colored(at(new THREE.CylinderGeometry(0.15, 0.15, 6, 5), 0, 3, 0), '#ffffff'), colored(head, '#ff7ab8'), colored(ring, '#ffffff')])!;
}

function crystal(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cols = ['#b98bff', '#7fe9ff', '#9a6aff'];
  for (let k = 0; k < 4; k++) {
    const o = new THREE.OctahedronGeometry(1, 0);
    o.scale(0.8, 3 + (k % 2) * 1.5, 0.8);
    o.rotateZ((k - 1.5) * 0.25);
    o.translate((k - 1.5) * 0.9, 2.5, (k % 2) * 0.6);
    parts.push(colored(o, cols[k % 3]));
  }
  return mergeGeometries(parts)!;
}

function lampPost(): THREE.BufferGeometry {
  return mergeGeometries([
    colored(at(new THREE.CylinderGeometry(0.12, 0.18, 6, 6), 0, 3, 0), '#2b2633'),
    colored(at(new THREE.BoxGeometry(1.4, 0.15, 0.15), 0.5, 6, 0), '#2b2633'),
  ])!;
}

function cloud(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spots: [number, number, number, number][] = [[0, 1.4, 0, 1.8], [1.6, 1.0, 0.3, 1.3], [-1.5, 1.1, -0.2, 1.4], [0.3, 2.4, 0.2, 1.2]];
  for (const [x, y, z, s] of spots) parts.push(colored(at(new THREE.IcosahedronGeometry(s, 0), x, y, z), '#ffffff'));
  return mergeGeometries(parts)!;
}

export interface TreeSet {
  parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[];
  /** How far a tree needs from the kerb, and a size range. */
  margin: number;
  scale: [number, number];
}

const plain = (extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, ...extra });

export function treeSet(kind: TreeKind): TreeSet | null {
  switch (kind) {
    case 'palm': return { parts: [{ geo: palmGeometry(), mat: plain({ side: THREE.DoubleSide }) }], margin: 2.5, scale: [0.8, 1.3] };
    case 'jungle': return { parts: [{ geo: blobTree('#6b4a2a', ['#2f8a3a', '#3fa047', '#267a32'], 6, 2.6), mat: plain() }], margin: 2.5, scale: [0.9, 1.6] };
    case 'pine': return { parts: [{ geo: pine(false), mat: plain() }], margin: 2.5, scale: [0.8, 1.5] };
    case 'snowpine': return { parts: [{ geo: pine(true), mat: plain() }], margin: 2.5, scale: [0.8, 1.5] };
    case 'bamboo': return { parts: [{ geo: bamboo(), mat: plain() }], margin: 2, scale: [0.8, 1.3] };
    case 'cherry': return { parts: [{ geo: blobTree('#5a3a2a', ['#ffb7d0', '#ff9cc0', '#ffd0e0'], 4.5, 2.4), mat: plain() }], margin: 2.5, scale: [0.8, 1.3] };
    case 'cactus': return { parts: [{ geo: cactus(), mat: plain() }], margin: 2, scale: [0.7, 1.3] };
    case 'lollipop': return { parts: [{ geo: lollipop(), mat: plain({ roughness: 0.5 }) }], margin: 2.5, scale: [0.8, 1.4] };
    case 'crystal': return { parts: [{ geo: crystal(), mat: plain({ emissive: '#5a2ab0', emissiveIntensity: 0.6, roughness: 0.3 }) }], margin: 2, scale: [0.7, 1.6] };
    case 'cloud': return { parts: [{ geo: cloud(), mat: plain({ roughness: 1 }) }], margin: 3, scale: [0.8, 1.6] };
    case 'lamp': return {
      parts: [
        { geo: lampPost(), mat: plain() },
        { geo: at(new THREE.SphereGeometry(0.4, 8, 6), 1.1, 5.7, 0), mat: new THREE.MeshBasicMaterial({ color: '#ffe6a0' }) },
      ],
      margin: 1.2,
      scale: [1, 1],
    };
    default: return null;
  }
}
