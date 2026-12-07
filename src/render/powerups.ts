import * as THREE from 'three';
import type { WorldObject } from '../game/items';
import { SPIN_TIME } from '../game/items';
import type { Race, Racer } from '../game/race';
import type { Effects } from './effects';
import { DEFAULT_CAPY } from '../game/cosmetics';
import { mergeStatic } from './batch';
import { buildCapybara, mat, type RacerModel } from './models';

/**
 * How power-ups look: floating Mana Crystal item boxes (an original design, a nod to Tiny Mana),
 * projectiles and hazards, shields, Chill Mode aura and the blissful Chill face.
 * PLACEHOLDER procedural art.
 */

const add = (c: string, opacity = 0.9) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

export function objectMesh(type: WorldObject['type']): THREE.Object3D {
  const g = new THREE.Group();
  const m = (geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  switch (type) {
    case 'orange': {
      m(new THREE.IcosahedronGeometry(0.55, 1), '#ff9a1f', 0, 0.6);
      const leaf = m(new THREE.ConeGeometry(0.16, 0.45, 4), '#5fb84a', 0.1, 1.2);
      leaf.rotation.z = -0.6;
      break;
    }
    case 'coconut':
      m(new THREE.IcosahedronGeometry(0.6, 1), '#7d5532', 0, 0.6);
      break;
    case 'bamboo': {
      const b = m(new THREE.CylinderGeometry(0.16, 0.16, 1.8, 7), '#6fc04e', 0, 0.7);
      b.rotation.z = Math.PI / 2;
      break;
    }
    case 'pelican': {
      const body = m(new THREE.IcosahedronGeometry(0.7, 1), '#ffffff', 0, 0);
      body.scale.set(1.4, 0.8, 0.8);
      m(new THREE.IcosahedronGeometry(0.38, 1), '#ffffff', 0.85, 0.45);
      const beak = m(new THREE.ConeGeometry(0.16, 1.1, 5), '#ff9a1f', 1.6, 0.35);
      beak.rotation.z = -Math.PI / 2;
      for (const z of [-1, 1]) {
        const w = m(new THREE.BoxGeometry(0.9, 0.08, 1.6), '#e6e6f0', -0.1, 0.25, z * 1.0);
        w.name = 'wing';
        w.userData.side = z;
      }
      break;
    }
    case 'slick': {
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.8, 18), mat('#ff5f7e', { roughness: 0.2 }));
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.y = 0.1;
      g.add(puddle);
      const rind = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.16, 4, 20), mat('#4cbf4a'));
      rind.rotation.x = -Math.PI / 2;
      rind.position.y = 0.12;
      g.add(rind);
      for (const [x, z] of [[0.6, 0.3], [-0.5, -0.4], [0.1, -0.9]]) m(new THREE.SphereGeometry(0.1, 5, 4), '#1d1240', x, 0.16, z);
      break;
    }
    case 'banana': {
      const b = m(new THREE.TorusGeometry(0.42, 0.13, 6, 10, Math.PI * 1.1), '#ffd23f', 0, 0.25);
      b.rotation.x = -Math.PI / 2;
      break;
    }
  }
  return g;
}

interface Fx {
  bubble: THREE.Mesh;
  duck: THREE.Group;
  aura: THREE.Group;
  herd: THREE.Group;
  cloud: THREE.Group;
  frost: THREE.Group;
  bliss: THREE.Group;
}

export class PowerUpView {
  private readonly scene: THREE.Scene;
  private readonly effects: Effects;
  private crystals: THREE.InstancedMesh | null = null;
  private cores: THREE.InstancedMesh | null = null;
  /** Track coins: chunky gold discs with a capy-paw stamp. */
  private coins: THREE.InstancedMesh | null = null;
  private objs = new Map<number, { mesh: THREE.Object3D; type: WorldObject['type']; last: THREE.Vector3 }>();
  private fx = new Map<RacerModel, Fx>();
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene, effects: Effects) {
    this.scene = scene;
    this.effects = effects;
  }

  /** Call when a new race starts. */
  reset(race: Race): void {
    for (const o of this.objs.values()) this.scene.remove(o.mesh);
    this.objs.clear();
    this.fx.clear();
    if (this.crystals) this.scene.remove(this.crystals, this.cores!);
    this.crystals = this.cores = null;
    if (this.coins) this.scene.remove(this.coins);
    this.coins = null;
    if (race.coins.length) {
      const g = new THREE.CylinderGeometry(0.62, 0.62, 0.16, 10);
      g.rotateX(Math.PI / 2);
      this.coins = new THREE.InstancedMesh(
        g,
        new THREE.MeshStandardMaterial({ color: '#ffc928', emissive: '#a86a00', emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.55, flatShading: true }),
        race.coins.length,
      );
      this.coins.castShadow = true;
      this.scene.add(this.coins);
    }
    const boxes = race.pu?.boxes ?? [];
    if (!boxes.length) return;
    this.crystals = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({ color: '#8f5cff', emissive: '#4a2c9a', emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.88 }),
      boxes.length,
    );
    this.cores = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.42, 0), add('#7fe9ff', 1), boxes.length);
    this.crystals.castShadow = true;
    this.scene.add(this.crystals, this.cores);
  }

  update(race: Race, models: RacerModel[], t: number, dt: number): void {
    if (this.coins) {
      race.coins.forEach((c, i) => {
        const sc = c.respawn > 0 ? (c.respawn < 0.3 ? 1 - c.respawn / 0.3 : 0) : 1;
        this.dummy.position.set(c.x, c.y + Math.sin(t * 3 + i * 0.7) * 0.12, c.z);
        this.dummy.rotation.set(0, t * 3.2 + i * 0.4, 0);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.coins!.setMatrixAt(i, this.dummy.matrix);
      });
      this.coins.instanceMatrix.needsUpdate = true;
    }
    const pu = race.pu;
    if (!pu) return;
    // Boxes: spin, bob, and pop back in after respawning.
    if (this.crystals && this.cores) {
      pu.boxes.forEach((b, i) => {
        // Hidden while respawning, popping back in over the last 0.3 s.
        const sc = b.respawn > 0 ? (b.respawn < 0.3 ? 1 - b.respawn / 0.3 : 0) : 1;
        this.dummy.position.set(b.x, b.y + Math.sin(t * 2.2 + i) * 0.22, b.z);
        this.dummy.rotation.set(0.3, t * 1.6 + i, 0.2);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.crystals!.setMatrixAt(i, this.dummy.matrix);
        this.dummy.rotation.set(0, -t * 3 - i, 0);
        this.dummy.scale.setScalar(sc * (1 + Math.sin(t * 6 + i) * 0.12));
        this.dummy.updateMatrix();
        this.cores!.setMatrixAt(i, this.dummy.matrix);
      });
      this.crystals.instanceMatrix.needsUpdate = true;
      this.cores.instanceMatrix.needsUpdate = true;
    }

    // Projectiles and hazards.
    const seen = new Set<number>();
    for (const o of pu.objects) {
      seen.add(o.id);
      let v = this.objs.get(o.id);
      if (!v) {
        v = { mesh: objectMesh(o.type), type: o.type, last: new THREE.Vector3() };
        this.scene.add(v.mesh);
        this.objs.set(o.id, v);
      }
      const smp = race.track.at(o.s);
      v.mesh.position.set(o.x, o.y + (o.type === 'pelican' ? Math.sin(t * 6) * 0.2 : 0), o.z);
      // Point the way it's flying (thrown backwards, it faces back down the track).
      v.mesh.rotation.y = -Math.atan2(smp.tz, smp.tx) + (o.vs < 0 ? Math.PI : 0);
      if (o.type === 'orange' || o.type === 'coconut') v.mesh.children[0].rotation.z -= dt * 12;
      if (o.type === 'pelican') v.mesh.children.forEach((c) => c.name === 'wing' && (c.rotation.x = Math.sin(t * 14) * 0.6 * c.userData.side));
      v.last.copy(v.mesh.position);
    }
    for (const [id, v] of this.objs) {
      if (seen.has(id)) continue;
      this.scene.remove(v.mesh);
      this.objs.delete(id);
      if (v.type === 'orange') this.effects.citrus(v.last);
      else this.effects.poof(v.last);
    }

    // Racer effects.
    race.racers.forEach((r, i) => {
      const m = models[i];
      if (m) this.poseFx(r, m, t, dt);
    });
  }

  private makeFx(m: RacerModel): Fx {
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(2.1, 20, 14), new THREE.MeshStandardMaterial({ color: '#8fe3ff', transparent: true, opacity: 0.28, roughness: 0.1, depthWrite: false }));
    bubble.position.y = 1.1;
    const duck = new THREE.Group();
    const dbody = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), mat('#ffd23f'));
    dbody.scale.set(1.3, 0.9, 1);
    const dhead = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), mat('#ffd23f'));
    dhead.position.set(0.25, 0.3, 0);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 4), mat('#ff9a1f'));
    beak.position.set(0.47, 0.28, 0);
    beak.rotation.z = -Math.PI / 2;
    duck.add(dbody, dhead, beak);
    const aura = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.12, 6, 28), add('#ffd23f', 0.85));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.15;
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1.9, 16, 12), add('#ffcf4a', 0.18));
    glow.position.y = 1.1;
    aura.add(ring, glow);
    const herd = new THREE.Group();
    for (const [x, z] of [[-1.6, -2.2], [-1.6, 2.2], [-3.2, 0]]) {
      const c = buildCapybara({ ...DEFAULT_CAPY, fur: '#c48a55', hat: 'none', glasses: 'none', outfit: 'tee', outfitColor: '#c48a55', eyes: 'round', mouth: 'grin' }, false);
      mergeStatic(c.group);
      c.group.scale.setScalar(0.75);
      c.group.position.set(x, 0, z);
      herd.add(c.group);
    }
    const cloud = new THREE.Group();
    for (const [x, y, r] of [[0, 0, 0.5], [0.45, 0.1, 0.38], [-0.45, 0.05, 0.4], [0.1, 0.35, 0.36]]) {
      const p = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat('#d9dbe6'));
      p.position.set(x, y, 0);
      cloud.add(p);
    }
    cloud.position.y = 2.9;
    const frost = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), add('#9fe8ff', 0.9));
      const a = (k / 6) * Math.PI * 2;
      p.position.set(Math.cos(a) * 1.5, 1 + (k % 2) * 0.5, Math.sin(a) * 1.5);
      frost.add(p);
    }
    // The blissful Chill face: rosy cheeks and a contented smile on the driver.
    const bliss = new THREE.Group();
    for (const z of [-0.27, 0.27]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat('#ff8fb1'));
      cheek.position.set(0.55, -0.02, z);
      bliss.add(cheek);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 4, 10, Math.PI), mat('#2a1a12'));
    smile.position.set(0.87, -0.17, 0);
    smile.rotation.set(0, Math.PI / 2, Math.PI);
    bliss.add(smile);
    m.head.add(bliss);
    const fx: Fx = { bubble, duck, aura, herd, cloud, frost, bliss };
    m.root.add(bubble, duck, aura, herd, cloud, frost);
    for (const o of [bubble, duck, aura, herd, cloud, frost, bliss]) o.visible = false;
    this.fx.set(m, fx);
    return fx;
  }

  private poseFx(r: Racer, m: RacerModel, t: number, dt: number): void {
    const st = r.items;
    const k = r.kart;
    const any = st.bubble > 0 || st.duck > 0 || k.chillTime > 0 || st.stampede > 0 || k.drowsy > 0 || k.slow > 0;
    let fx = this.fx.get(m);
    if (!fx && !any) return;
    fx ??= this.makeFx(m);
    fx.bubble.visible = st.bubble > 0;
    if (fx.bubble.visible) fx.bubble.scale.setScalar(1 + Math.sin(t * 5) * 0.04);
    fx.duck.visible = st.duck > 0;
    if (fx.duck.visible) {
      const a = t * 3;
      fx.duck.position.set(Math.cos(a) * 1.6, 1.4 + Math.sin(t * 6) * 0.15, Math.sin(a) * 1.6);
      fx.duck.rotation.y = -a - Math.PI / 2;
    }
    fx.aura.visible = fx.bliss.visible = k.chillTime > 0;
    if (fx.aura.visible) {
      fx.aura.rotation.y += dt * 2;
      fx.aura.children[0].scale.setScalar(1 + Math.sin(t * 8) * 0.06);
      if (Math.random() < 0.5) this.effects.sparkle(new THREE.Vector3(k.x + (Math.random() - 0.5) * 2.5, k.y + 0.5 + Math.random() * 2, k.z + (Math.random() - 0.5) * 2.5));
    }
    fx.herd.visible = st.stampede > 0;
    if (fx.herd.visible) {
      fx.herd.children.forEach((c, i) => (c.position.y = Math.abs(Math.sin(t * 14 + i * 1.3)) * 0.35));
      if (Math.random() < 0.6) this.effects.sandKick(new THREE.Vector3(k.x, k.y + 0.2, k.z), 30);
    }
    fx.cloud.visible = k.drowsy > 0;
    if (fx.cloud.visible) fx.cloud.position.y = 2.9 + Math.sin(t * 2) * 0.12;
    fx.frost.visible = k.slow > 0;
    if (fx.frost.visible) fx.frost.rotation.y += dt * 3;
    // Spin-out: two turns, easing out.
    if (k.spin > 0) m.body.rotation.y = (1 - k.spin / SPIN_TIME) ** 0.7 * Math.PI * 4;
  }
}
