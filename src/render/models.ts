import * as THREE from 'three';
import type { KartState } from '../game/kart';
import type { RacerLook } from '../game/race';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BAKED, bakeColor, mergeStatic } from './batch';
import { hawaiian } from './textures';

/**
 * Procedural low-poly capybara and kart. PLACEHOLDER art: built from primitives so the game is
 * playable before the Meshy models arrive. The attachment points (hat, glasses, shirt) are the
 * same slots the cosmetics system will use, so swapping in real models won't touch gameplay.
 *
 * Local space: +x forward, +y up, +z right.
 */

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  const key = color + JSON.stringify(opts);
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.75, ...opts });
    mats.set(key, m);
  }
  return m;
}

function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

function sphere(r: number, m: THREE.Material, x = 0, y = 0, z = 0, detail = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

export interface CapyParts {
  group: THREE.Group;
  head: THREE.Group;
  torso: THREE.Mesh;
}

/** A capybara, sitting. Unmistakably a capybara: barrel body, big blunt box head, tiny ears. */
export function buildCapybara(look: RacerLook, sitting = true): CapyParts {
  const g = new THREE.Group();
  const fur = mat(look.fur);
  const furDark = mat(new THREE.Color(look.fur).multiplyScalar(0.72).getStyle());
  const ink = mat('#2a1a12');

  const shirtMat = look.shirt === 'hawaiian'
    ? new THREE.MeshStandardMaterial({ map: hawaiian('#e8473c'), flatShading: true, roughness: 0.8 })
    : mat(look.shirt);
  const torso = box(0.78, 0.78, 0.86, shirtMat, -0.05, sitting ? 0.42 : 0.5, 0);
  g.add(torso);
  g.add(box(0.5, 0.5, 0.88, fur, 0.2, sitting ? 0.32 : 0.4, 0)); // belly
  if (sitting) {
    // Arms reaching to the wheel.
    for (const z of [-0.36, 0.36]) {
      const arm = box(0.52, 0.2, 0.2, fur, 0.32, 0.55, z);
      arm.rotation.z = -0.35;
      g.add(arm);
      g.add(sphere(0.12, furDark, 0.58, 0.46, z * 0.8));
    }
  } else {
    for (const [x, z] of [[0.3, -0.3], [0.3, 0.3], [-0.3, -0.3], [-0.3, 0.3]]) g.add(box(0.2, 0.3, 0.2, furDark, x, 0.12, z));
  }

  const head = new THREE.Group();
  head.position.set(0.12, sitting ? 0.98 : 0.95, 0);
  head.add(box(0.7, 0.6, 0.64, fur, 0.1, 0, 0)); // skull
  head.add(box(0.42, 0.46, 0.58, fur, 0.52, -0.05, 0)); // long muzzle
  head.add(box(0.2, 0.36, 0.5, furDark, 0.76, -0.07, 0)); // blunt nose
  head.add(box(0.04, 0.05, 0.08, ink, 0.87, 0.04, -0.12)); // nostrils
  head.add(box(0.04, 0.05, 0.08, ink, 0.87, 0.04, 0.12));
  head.add(box(0.04, 0.03, 0.22, ink, 0.86, -0.17, 0)); // calm little mouth
  for (const z of [-0.26, 0.26]) {
    head.add(box(0.03, 0.035, 0.12, ink, 0.32, 0.12, z * 1.18)); // relaxed, half-closed eyes
    const ear = sphere(0.13, furDark, -0.14, 0.34, z * 1.05, 0);
    ear.scale.set(0.7, 1, 0.75);
    head.add(ear);
  }

  if (look.hat === 'cap') {
    const crown = sphere(0.36, mat(look.hatColor), 0.08, 0.27, 0, 1);
    crown.scale.set(1.05, 0.55, 1);
    head.add(crown);
    head.add(box(0.36, 0.05, 0.56, mat(look.hatColor), 0.42, 0.28, 0)); // brim
    head.add(sphere(0.12, mat('#ffffff'), 0.32, 0.4, 0, 0)); // badge
  } else if (look.hat === 'helmet' || look.hat === 'viking') {
    const shell = sphere(0.44, mat(look.hatColor, { roughness: 0.35 }), 0.06, 0.16, 0, 1);
    shell.scale.set(1, 0.8, 0.95);
    head.add(shell);
    if (look.hat === 'viking') {
      for (const z of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), mat('#fff3d6'));
        horn.position.set(0.0, 0.42, z * 0.38);
        horn.rotation.x = z * 0.7;
        horn.castShadow = true;
        head.add(horn);
      }
    } else {
      head.add(box(0.06, 0.12, 0.6, mat('#ffffff'), 0.46, 0.22, 0)); // stripe
    }
  } else if (look.hat === 'flowers') {
    const cols = ['#ff6fae', '#ffd23f', '#ffffff', '#ff9a2e'];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      head.add(sphere(0.09, mat(cols[i % 4]), 0.08 + Math.cos(a) * 0.3, 0.33, Math.sin(a) * 0.3, 0));
    }
  } else if (look.hat === 'tophat') {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.44, 10), mat(look.hatColor));
    hat.position.set(0.06, 0.52, 0);
    head.add(hat);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 12), mat(look.hatColor));
    brim.position.set(0.06, 0.31, 0);
    head.add(brim);
    head.add(box(0.46, 0.08, 0.46, mat('#c0392b'), 0.06, 0.36, 0));
  }

  if (look.glasses === 'shades') {
    for (const z of [-0.2, 0.2]) head.add(box(0.05, 0.13, 0.22, mat('#111111', { roughness: 0.2 }), 0.42, 0.12, z));
    head.add(box(0.05, 0.04, 0.6, mat('#111111'), 0.42, 0.16, 0));
  } else if (look.glasses === 'hearts') {
    for (const z of [-0.2, 0.2]) {
      const lens = box(0.05, 0.15, 0.17, mat('#ff4fa3', { roughness: 0.3 }), 0.42, 0.12, z);
      lens.rotation.x = Math.PI / 4;
      head.add(lens);
    }
  } else if (look.glasses === 'goggles') {
    head.add(box(0.06, 0.06, 0.74, mat('#333333'), 0.3, 0.2, 0));
    for (const z of [-0.18, 0.18]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), mat('#8fe3ff', { roughness: 0.1 }));
      lens.rotation.z = Math.PI / 2;
      lens.position.set(0.42, 0.2, z);
      head.add(lens);
    }
  }
  head.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  g.add(head);
  return { group: g, head, torso };
}

export interface RacerModel {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Mesh[];
  steerPivots: THREE.Group[];
  head: THREE.Group;
  flames: THREE.Mesh[];
  shadow: THREE.Mesh;
  exhaust: THREE.Vector3[];
  rearWheels: THREE.Vector3[];
}

const flameMats = [
  new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
  new THREE.MeshBasicMaterial({ color: '#59c8ff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
];

export function buildRacer(look: RacerLook): RacerModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = mat(look.kart, { roughness: 0.4 });
  const trim = mat(look.trim, { roughness: 0.5 });
  const dark = mat('#2b2633');
  const chrome = mat('#d9dde3', { metalness: 0.6, roughness: 0.3 });

  // Chassis
  body.add(box(2.0, 0.28, 1.15, dark, 0, 0.36, 0));
  body.add(box(1.5, 0.36, 1.2, paint, -0.05, 0.6, 0));
  const nose = box(0.75, 0.3, 1.0, paint, 0.95, 0.52, 0);
  nose.rotation.z = -0.18;
  body.add(nose);
  body.add(box(0.22, 0.22, 1.36, trim, 1.28, 0.4, 0)); // bumper
  body.add(box(0.5, 0.06, 0.9, trim, 0.62, 0.79, 0)); // hood stripe
  for (const z of [-0.72, 0.72]) body.add(box(1.1, 0.3, 0.26, trim, -0.1, 0.52, z)); // side pods
  // Seat and spoiler
  body.add(box(0.2, 0.75, 0.9, dark, -0.62, 0.95, 0));
  for (const z of [-0.4, 0.4]) body.add(box(0.08, 0.5, 0.08, dark, -0.95, 0.95, z));
  body.add(box(0.42, 0.07, 1.5, paint, -1.0, 1.22, 0));
  body.add(box(0.44, 0.12, 0.06, trim, -1.0, 1.22, -0.75));
  body.add(box(0.44, 0.12, 0.06, trim, -1.0, 1.22, 0.75));
  // Steering wheel
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 6, 14), dark);
  wheelRing.position.set(0.52, 0.98, 0);
  wheelRing.rotation.set(0, Math.PI / 2, 0.5);
  body.add(wheelRing);
  // Exhausts
  const exhaust: THREE.Vector3[] = [];
  const flames: THREE.Mesh[] = [];
  for (const z of [-0.3, 0.3]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.36, 8), chrome);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(-1.08, 0.5, z);
    body.add(pipe);
    exhaust.push(new THREE.Vector3(-1.3, 0.5, z));
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.8, 8), flameMats[0]);
    flame.rotation.z = Math.PI / 2;
    flame.position.set(-1.62, 0.5, z);
    flame.visible = false;
    body.add(flame);
    flames.push(flame);
  }

  // Oversized wheels
  const wheels: THREE.Mesh[] = [];
  const steerPivots: THREE.Group[] = [];
  const tyre = mat('#1f1b24', { roughness: 0.9 });
  const hub = mat('#ffd23f', { roughness: 0.4 });
  // Tyre and hub in one vertex-coloured mesh: one draw call per wheel.
  const mkWheel = (r: number, w: number) => {
    const t = bakeColor(new THREE.CylinderGeometry(r, r, w, 14).toNonIndexed(), tyre.color);
    const h = bakeColor(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 8).toNonIndexed(), hub.color);
    const wg = new THREE.Mesh(mergeGeometries([t, h])!, BAKED);
    wg.rotation.x = Math.PI / 2;
    wg.castShadow = true;
    return wg;
  };
  const rearWheels: THREE.Vector3[] = [];
  for (const [x, z, r, w] of [[0.78, -0.72, 0.36, 0.32], [0.78, 0.72, 0.36, 0.32], [-0.74, -0.78, 0.44, 0.42], [-0.74, 0.78, 0.44, 0.42]]) {
    const wheel = mkWheel(r, w);
    if (x > 0) {
      const pivot = new THREE.Group();
      pivot.position.set(x, r, z);
      pivot.add(wheel);
      body.add(pivot);
      steerPivots.push(pivot);
    } else {
      wheel.position.set(x, r, z);
      body.add(wheel);
      rearWheels.push(new THREE.Vector3(x, 0.05, z));
    }
    wheels.push(wheel);
  }

  // Driver
  const capy = buildCapybara(look, true);
  capy.group.position.set(-0.28, 0.5, 0);
  capy.group.scale.setScalar(1.15);
  body.add(capy.group);

  body.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !flames.includes(o as THREE.Mesh)) (o as THREE.Mesh).castShadow = true;
  });

  // Soft blob shadow so the kart reads on the road even with shadows off.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.25, 20),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.35, 0.9, 1);
  root.add(shadow);

  // One mesh per material for the chassis and driver; wheels, head and flames still move.
  mergeStatic(capy.head);
  mergeStatic(body, new Set<THREE.Object3D>([...steerPivots, ...wheels, ...flames, capy.head]));

  return { root, body, wheels, steerPivots, head: capy.head, flames, shadow, exhaust, rearWheels };
}

const tmp = new THREE.Vector3();

/** Pose a racer model from its simulation state. */
export function poseRacer(m: RacerModel, k: KartState, groundY: number, t: number, dt: number, wheelSpin: { a: number }): void {
  m.root.position.set(k.x, k.y, k.z);
  m.root.rotation.y = -k.h;
  m.shadow.position.y = groundY - k.y + 0.06;
  const air = Math.max(0, k.y - groundY);
  const sh = Math.max(0.3, 1 - air * 0.12);
  m.shadow.scale.set(1.35 * sh, 0.9 * sh, 1);

  wheelSpin.a += (k.speed / 0.4) * dt;
  for (const w of m.wheels) w.rotation.y = -wheelSpin.a;
  for (const p of m.steerPivots) p.rotation.y = -k.steerVis * 0.45;

  const driftYaw = k.drifting ? -k.driftDir * 0.38 : 0;
  m.body.rotation.y += (driftYaw - m.body.rotation.y) * Math.min(1, dt * 8);
  const lean = k.steerVis * Math.min(1, Math.abs(k.speed) / 20) * 0.07 + (k.drifting ? k.driftDir * 0.06 : 0);
  m.body.rotation.x = lean;
  m.body.rotation.z = k.trick ? k.trickSpin : 0;
  // Squash on landing, stretch on take-off.
  const sq = k.air ? 1.04 : 1;
  m.body.scale.y += (sq - m.body.scale.y) * Math.min(1, dt * 12);
  // Relaxed head bob.
  m.head.rotation.x = Math.sin(t * 2.1 + k.x) * 0.04 - k.steerVis * 0.12;
  m.head.rotation.z = Math.sin(t * 1.3) * 0.03 + (k.speed > 20 ? 0.05 : 0);

  const boosting = k.boost > 0;
  m.flames.forEach((f, i) => {
    f.visible = boosting;
    if (boosting) {
      f.material = flameMats[k.boostTier >= 3 ? 1 : 0];
      const s = 0.8 + Math.sin(t * 40 + i) * 0.25;
      f.scale.set(1, s * (1 + Math.min(1, k.boost)), 1);
    }
  });
}

/** World-space positions of the rear tyres (for drift sparks and dust). */
export function rearTyres(m: RacerModel, out: THREE.Vector3[]): void {
  m.root.updateMatrixWorld();
  m.rearWheels.forEach((p, i) => {
    tmp.copy(p);
    m.body.localToWorld(tmp);
    out[i].copy(tmp);
  });
}
