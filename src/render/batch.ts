import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Merge every static mesh under `root` into one mesh per material, in root's local space.
 * Phones are limited by draw calls far more than by triangles, and the procedural art is built
 * from hundreds of small parts, so this is the single biggest mobile win.
 * Subtrees in `keep` (moving parts: wheels, heads, flames) are left alone.
 */
/** Shared material for parts whose colour was baked into their vertices. */
export const BAKED = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7 });

/** Plain, matte, opaque, untextured materials can be folded into BAKED. */
function bakeable(m: THREE.Material): m is THREE.MeshStandardMaterial {
  const s = m as THREE.MeshStandardMaterial;
  return !!s.isMeshStandardMaterial && !s.map && !s.transparent && !s.vertexColors && s.metalness === 0 && s.roughness >= 0.5 && s.emissive.getHex() === 0 && s.side === THREE.FrontSide;
}

/** Copy a material's colour into a colour attribute (for merging into BAKED). */
export function bakeColor(g: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([color.r, color.g, color.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export function mergeStatic(root: THREE.Object3D, keep: Set<THREE.Object3D> = new Set(), bake = true): void {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  const remove: THREE.Mesh[] = [];

  const visit = (o: THREE.Object3D) => {
    if (keep.has(o)) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(mesh.material)) {
      let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      const toBake = bake && bakeable(mesh.material);
      const vc = (mesh.material as THREE.MeshStandardMaterial).vertexColors && g.attributes.color;
      g = keepAttributes(g, toBake || !!vc);
      if (toBake) bakeColor(g, (mesh.material as THREE.MeshStandardMaterial).color);
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
      const key = toBake ? BAKED : mesh.material;
      const entry = groups.get(key) ?? { geos: [], cast: false, receive: false };
      entry.geos.push(g);
      entry.cast ||= mesh.castShadow;
      entry.receive ||= mesh.receiveShadow;
      groups.set(key, entry);
      remove.push(mesh);
    }
    for (const c of o.children) visit(c);
  };
  for (const c of root.children) visit(c);

  for (const m of remove) m.removeFromParent();
  for (const [material, { geos, cast, receive }] of groups) {
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    root.add(mesh);
  }
  // Drop now-empty groups.
  const prune = (o: THREE.Object3D) => {
    for (const c of [...o.children]) {
      prune(c);
      if (!keep.has(c) && !(c as THREE.Mesh).isMesh && c.children.length === 0 && c.type === 'Group') c.removeFromParent();
    }
  };
  prune(root);
}

/** Give every geometry the same attribute set (position, normal, uv) so they can merge. */
function keepAttributes(g: THREE.BufferGeometry, colors = false): THREE.BufferGeometry {
  const allowed = colors ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
  for (const name of Object.keys(g.attributes)) if (!allowed.includes(name)) g.deleteAttribute(name);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.morphAttributes = {};
  return g;
}
