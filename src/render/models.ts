import * as THREE from 'three';
import type { CapyLook, KartLoadout, Personality, RacerLook } from '../game/cosmetics';
import type { KartState } from '../game/kart';
import { mergeStatic } from './batch';
import { buildCapybara as buildCapy, type CapyParts } from './capy';
import { buildKart, TRAIL_COLORS, wheelMesh } from './kartModels';
import { mat } from './materials';

/**
 * A racer: one of the ten karts with its parts, the modular capybara in the seat, boost flames
 * in the kart's trail colour, and a soft blob shadow. Moving parts (wheels, head, flames, cape)
 * stay separate; everything else is merged for phones. PLACEHOLDER procedural art.
 *
 * Local space: +x forward, +y up, +z right.
 */

export { mat };
export type { CapyParts };

/** Capybara on its own (world decoration, stampede herd, creator). */
export function buildCapybara(capy: CapyLook, sitting = true): CapyParts {
  return buildCapy(capy, sitting);
}

export interface RacerModel {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Mesh[];
  steerPivots: THREE.Group[];
  head: THREE.Group;
  capy: THREE.Group;
  flappy: THREE.Object3D[];
  flames: THREE.Mesh[];
  shadow: THREE.Mesh;
  exhaust: THREE.Vector3[];
  rearWheels: THREE.Vector3[];
  personality: Personality;
  flameMats: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial];
}

const flameCache = new Map<string, [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial]>();
function flameMaterials(trail: KartLoadout['trail']): [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial] {
  let f = flameCache.get(trail);
  if (!f) {
    const [a, b] = TRAIL_COLORS[trail];
    const m = (c: string) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    f = [m(a), m(b)];
    flameCache.set(trail, f);
  }
  return f;
}

export function buildRacer(look: RacerLook): RacerModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const kart = buildKart(look.kart);
  for (const c of [...kart.body.children]) body.add(c);

  // Boost flames from each exhaust.
  const fm = flameMaterials(look.kart.trail);
  const flames: THREE.Mesh[] = kart.exhaust.map((p) => {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.8, 8), fm[0]);
    flame.rotation.z = Math.PI / 2;
    flame.position.set(p.x - 0.35, p.y, p.z);
    flame.visible = false;
    body.add(flame);
    return flame;
  });

  // Wheels.
  const wheels: THREE.Mesh[] = [];
  const steerPivots: THREE.Group[] = [];
  const rearWheels: THREE.Vector3[] = [];
  for (const w of kart.wheels) {
    const wheel = wheelMesh(look.kart.wheels, w.r, w.w);
    wheel.rotation.x = Math.PI / 2;
    if (w.front) {
      const pivot = new THREE.Group();
      pivot.position.set(w.x, w.r, w.z);
      pivot.add(wheel);
      body.add(pivot);
      steerPivots.push(pivot);
    } else {
      wheel.position.set(w.x, w.r, w.z);
      body.add(wheel);
      rearWheels.push(new THREE.Vector3(w.x, 0.05, w.z));
    }
    wheels.push(wheel);
  }

  // Driver.
  const capy = buildCapy(look.capy, true);
  capy.group.position.copy(kart.seat);
  capy.group.scale.multiplyScalar(1.15);
  body.add(capy.group);

  // Soft blob shadow so the kart reads on the road even with shadows off.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.25, 20),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.35, 0.95, 1);
  root.add(shadow);

  body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !flames.includes(m) && o.name !== 'glow') m.castShadow = true;
  });

  // One mesh per material for the chassis and driver; wheels, head, flames and cape still move.
  mergeStatic(capy.head);
  const keep = new Set<THREE.Object3D>([...steerPivots, ...wheels, ...flames, capy.head, ...capy.flappy]);
  body.traverse((o) => {
    const material = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (material && (material.transparent || (material as THREE.MeshStandardMaterial).map)) keep.add(o); // decals, plate, glow
  });
  mergeStatic(body, keep);

  return { root, body, wheels, steerPivots, head: capy.head, capy: capy.group, flappy: capy.flappy, flames, shadow, exhaust: kart.exhaust, rearWheels, personality: look.capy.personality, flameMats: fm };
}

const tmp = new THREE.Vector3();

/** Idle head motion by personality: same physics for everyone, different attitude. */
function idleHead(m: RacerModel, k: KartState, t: number): void {
  const h = m.head;
  const steer = k.steerVis * 0.12;
  switch (m.personality) {
    case 'sleepy': {
      const nod = Math.max(0, Math.sin(t * 0.7 + k.x * 0.1)) ** 6;
      h.rotation.x = -steer;
      h.rotation.z = -nod * 0.35 + Math.sin(t * 1.1) * 0.02;
      break;
    }
    case 'overconfident':
      h.rotation.x = Math.sin(t * 0.8) * 0.18 - steer;
      h.rotation.z = 0.12;
      break;
    case 'competitive':
      h.rotation.x = -steer * 1.5;
      h.rotation.z = -0.1 + Math.sin(t * 3) * 0.02;
      break;
    case 'goofy':
      h.rotation.x = Math.sin(t * 3.1) * 0.15 - steer;
      h.rotation.z = Math.sin(t * 2.3) * 0.12;
      break;
    case 'fancy':
      h.rotation.x = -steer * 0.5;
      h.rotation.z = 0.06 + Math.sin(t * 1.2) * 0.015;
      break;
    case 'chaotic':
      h.rotation.x = Math.sin(t * 7.3) * 0.12 + Math.sin(t * 2.9) * 0.1 - steer;
      h.rotation.z = Math.sin(t * 5.1) * 0.1;
      break;
    default: // chill
      h.rotation.x = Math.sin(t * 1.4 + k.x) * 0.05 - steer;
      h.rotation.z = Math.sin(t * 0.9) * 0.04;
  }
}

/** Victory-lap celebrations, by personality. `ft` = seconds since the celebration began. */
export function celebrate(m: RacerModel, ft: number): void {
  const b = m.body;
  const h = m.head;
  switch (m.personality) {
    case 'chill':
      m.capy.rotation.z = Math.min(0.35, ft * 0.5); // leans way back
      h.rotation.z = 0.3 + Math.sin(ft * 1.5) * 0.05;
      break;
    case 'sleepy':
      h.rotation.z = -0.45; // straight to sleep
      h.rotation.x = Math.sin(ft * 0.8) * 0.05;
      break;
    case 'overconfident':
      h.rotation.x = Math.sin(ft * 5) * 0.4;
      h.rotation.z = 0.25;
      b.position.y = Math.abs(Math.sin(ft * 4)) * 0.15;
      break;
    case 'competitive':
      b.position.y = Math.abs(Math.sin(ft * 9)) * 0.3; // hop hop hop
      h.rotation.z = 0.2;
      break;
    case 'goofy':
      b.rotation.y = ft * 6; // donuts
      h.rotation.x = Math.sin(ft * 8) * 0.3;
      break;
    case 'fancy':
      h.rotation.z = -Math.max(0, Math.sin(ft * 1.6)) * 0.45; // a polite bow
      break;
    case 'chaotic':
      b.rotation.z = (ft * 7) % (Math.PI * 2); // flips
      b.position.y = 0.5 + Math.sin(ft * 3.5) * 0.3;
      break;
  }
}

/** Pose a racer model from its simulation state. `finishedFor` < 0 while still racing. */
export function poseRacer(m: RacerModel, k: KartState, groundY: number, t: number, dt: number, wheelSpin: { a: number }, finishedFor = -1): void {
  m.root.position.set(k.x, k.y, k.z);
  m.root.rotation.y = -k.h;
  m.shadow.position.y = groundY - k.y + 0.06;
  const air = Math.max(0, k.y - groundY);
  const sh = Math.max(0.3, 1 - air * 0.12);
  m.shadow.scale.set(1.35 * sh, 0.95 * sh, 1);

  wheelSpin.a += (k.speed / 0.4) * dt;
  for (const w of m.wheels) w.rotation.y = -wheelSpin.a;
  for (const p of m.steerPivots) p.rotation.y = -k.steerVis * 0.45;

  const driftYaw = k.drifting ? -k.driftDir * 0.38 : 0;
  m.body.rotation.y += (driftYaw - m.body.rotation.y) * Math.min(1, dt * 8);
  const lean = k.steerVis * Math.min(1, Math.abs(k.speed) / 20) * 0.07 + (k.drifting ? k.driftDir * 0.06 : 0);
  m.body.rotation.x = lean;
  m.body.rotation.z = k.trick ? k.trickSpin : 0;
  m.body.position.y = 0;
  m.capy.rotation.z = 0;
  // Squash on landing, stretch on take-off.
  const sq = k.air ? 1.04 : 1;
  m.body.scale.y += (sq - m.body.scale.y) * Math.min(1, dt * 12);
  if (finishedFor > 1.2) celebrate(m, finishedFor - 1.2);
  else idleHead(m, k, t);
  for (const f of m.flappy) f.rotation.x = Math.sin(t * 9 + f.id) * 0.25 * Math.min(1, 0.3 + Math.abs(k.speed) / 15);

  const boosting = k.boost > 0;
  m.flames.forEach((f, i) => {
    f.visible = boosting;
    if (boosting) {
      f.material = m.flameMats[k.boostTier >= 3 ? 1 : 0];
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
