import * as THREE from 'three';
import { HAZARD_SIZES, hazardState, type Hazard } from '../game/hazards';
import type { Track } from '../game/track';
import { mat } from './materials';

/**
 * Draws a course's hazards from the race clock (the same functions the simulation uses), with
 * a pulsing warning before anything erupts or crosses. PLACEHOLDER art.
 */

const ball = (r: number, color: string, detail = 1) => {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), mat(color, { flatShading: true }));
  m.castShadow = true;
  return m;
};

function rollerModel(look: string): THREE.Group {
  const g = new THREE.Group();
  const R = HAZARD_SIZES.ROLL_R;
  switch (look) {
    case 'snowball': g.add(ball(R, '#ffffff', 2)); break;
    case 'coconut': g.add(ball(R, '#7d5532', 1)); break;
    case 'melon': {
      const m = ball(R, '#3f9a3a', 2);
      g.add(m);
      for (let i = 0; i < 4; i++) {
        const s = new THREE.Mesh(new THREE.TorusGeometry(R * 1.005, 0.06, 4, 20), mat('#2a6a28'));
        s.rotation.y = (i / 4) * Math.PI;
        g.add(s);
      }
      break;
    }
    case 'barrel': {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.9, R * 0.9, R * 1.8, 12), mat('#a8693d'));
      b.rotation.x = Math.PI / 2;
      b.castShadow = true;
      g.add(b);
      for (const z of [-0.6, 0.6]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(R * 0.92, 0.07, 4, 16), mat('#555555', { metalness: 0.4 }));
        hoop.position.z = z * R;
        g.add(hoop);
      }
      break;
    }
    case 'cabbage': {
      g.add(ball(R, '#9be15d', 1));
      for (let i = 0; i < 5; i++) {
        const leaf = ball(R * 0.6, '#7cc45a', 0);
        leaf.position.set(Math.cos(i * 1.3) * R * 0.6, Math.sin(i * 1.9) * R * 0.5, Math.sin(i * 1.3) * R * 0.6);
        g.add(leaf);
      }
      break;
    }
    case 'beachball': {
      const cols = ['#ff4f6d', '#ffffff', '#59c8ff', '#ffd23f', '#ffffff', '#7ed06a'];
      cols.forEach((c, i) => {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(R, 8, 8, (i / 6) * Math.PI * 2, Math.PI / 3), mat(c, { roughness: 0.3 }));
        seg.castShadow = true;
        g.add(seg);
      });
      break;
    }
    case 'tumbleweed': {
      for (let i = 0; i < 4; i++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(R * 0.8, 0.08, 4, 12), mat('#b08a50'));
        t.rotation.set(i * 0.8, i * 1.3, 0);
        g.add(t);
      }
      g.add(ball(R * 0.5, '#9a7448', 0));
      break;
    }
    default: g.add(ball(R, '#ffffff'));
  }
  return g;
}

function burstModel(look: string): THREE.Group {
  const g = new THREE.Group();
  const col: Record<string, string> = { lava: '#ff6a2a', steam: '#ffffff', geyser: '#7fe9ff', bamboo: '#7cbf4a', pan: '#2b2633', spike: '#b98bff', lightning: '#fff4a0', boulder: '#8a8478' };
  const c = col[look] ?? '#ffffff';
  const glow = look === 'lava' || look === 'lightning' || look === 'spike';
  if (look === 'bamboo' || look === 'spike') {
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.35, 3.2, 6), mat(c, glow ? { emissive: c, emissiveIntensity: 0.5 } : {}));
      const a = i * 1.05;
      sp.position.set(Math.cos(a) * 1.6, 1.6, Math.sin(a) * 1.6);
      sp.castShadow = true;
      g.add(sp);
    }
  } else if (look === 'pan' || look === 'boulder') {
    // Drops from the sky.
    const m =
      look === 'pan'
        ? new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.5, 0.35, 16), mat('#2b2633', { metalness: 0.5, roughness: 0.3 }))
        : new THREE.Mesh(new THREE.DodecahedronGeometry(1.8, 0), mat('#8a8478', { flatShading: true }));
    m.castShadow = true;
    m.name = 'faller';
    g.add(m);
  } else if (look === 'lightning') {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.6, 40, 6), new THREE.MeshBasicMaterial({ color: '#fff8c0' }));
    bolt.position.y = 20;
    g.add(bolt);
  } else {
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 6, 12, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
    jet.position.y = 3;
    g.add(jet);
    for (let i = 0; i < 5; i++) {
      const b = ball(0.9, c, 0);
      if (glow) (b.material as THREE.MeshStandardMaterial) = mat(c, { emissive: c, emissiveIntensity: 0.9, flatShading: true }) as THREE.MeshStandardMaterial;
      b.position.set(Math.cos(i * 1.3) * 1.2, 4 + i * 0.8, Math.sin(i * 1.3) * 1.2);
      g.add(b);
    }
  }
  return g;
}

function crossingModel(look: string): THREE.Group {
  const g = new THREE.Group();
  const L = HAZARD_SIZES.CROSS_LEN;
  if (look === 'laser') {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, L), new THREE.MeshBasicMaterial({ color: '#ff4fd8' }));
    beam.position.y = 0.9;
    g.add(beam);
    return g;
  }
  if (look === 'tram' || look === 'bus') {
    const col = look === 'tram' ? '#ffd23f' : '#e8473c';
    const body = new THREE.Mesh(new THREE.BoxGeometry(3, 3.2, L), mat(col));
    body.position.y = 2.1;
    body.castShadow = true;
    g.add(body);
    const win = new THREE.Mesh(new THREE.BoxGeometry(3.05, 1, L * 0.85), mat('#bfe4ff', { emissive: '#bfe4ff', emissiveIntensity: 0.3 }));
    win.position.y = 2.6;
    g.add(win);
    for (const z of [-L / 2 + 1, L / 2 - 1]) for (const x of [-1.3, 1.3]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 10), mat('#2b2633'));
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.45, z);
      g.add(w);
    }
    return g;
  }
  // Stampede: a little herd of capybaras (simple blocky ones).
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1, 0.9), mat('#a8693d'));
    body.position.y = 0.8;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.7), mat('#9c6238'));
    head.position.set(0.95, 1.1, 0);
    c.add(body, head);
    c.position.set((i % 2) * 1.2 - 0.6, 0, (i - 1.5) * 1.8);
    c.rotation.y = Math.PI / 2;
    c.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    g.add(c);
  }
  return g;
}

export class HazardView {
  readonly group = new THREE.Group();
  private items: { h: Hazard; obj: THREE.Group; warn: THREE.Mesh; base: THREE.Vector3; heading: number }[] = [];
  private lamps: { lamp: THREE.Mesh; h: Hazard }[] = [];

  constructor(private readonly track: Track) {
    const warnMat = () => new THREE.MeshBasicMaterial({ color: '#ff4f3a', transparent: true, opacity: 0.0, depthWrite: false });
    for (const h of track.hazards) {
      const smp = track.at(h.s);
      const obj = h.kind === 'roller' ? rollerModel(h.look) : h.kind === 'burst' ? burstModel(h.look) : crossingModel(h.look);
      const warn =
        h.kind === 'crossing'
          ? new THREE.Mesh(new THREE.PlaneGeometry(6, smp.w + 4).rotateX(-Math.PI / 2), warnMat())
          : new THREE.Mesh(new THREE.CircleGeometry(HAZARD_SIZES.BURST_R, 24).rotateX(-Math.PI / 2), warnMat());
      this.group.add(obj, warn);
      // A permanent marking so players learn where the danger is: a scorch/vent ring for
      // bursts, zebra stripes for crossings.
      if (h.kind === 'burst') {
        const ring = new THREE.Mesh(new THREE.RingGeometry(HAZARD_SIZES.BURST_R - 0.5, HAZARD_SIZES.BURST_R, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff9a1f', transparent: true, opacity: 0.55, depthWrite: false }));
        const vent = new THREE.Mesh(new THREE.CircleGeometry(HAZARD_SIZES.BURST_R - 0.5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1d1240', transparent: true, opacity: 0.25, depthWrite: false }));
        const smpB = track.at(h.s);
        for (const m of [ring, vent]) {
          m.position.set(smpB.x + smpB.rx * h.d, smpB.y + 0.09, smpB.z + smpB.rz * h.d);
          this.group.add(m);
        }
      } else if (h.kind === 'crossing') {
        const stripes = new THREE.Group();
        const n = Math.ceil(smp.w / 1.6);
        for (let k = 0; k < n; k++) {
          const st = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }));
          st.position.z = (k - (n - 1) / 2) * 1.6;
          stripes.add(st);
        }
        stripes.position.set(smp.x, smp.y + 0.09, smp.z);
        stripes.rotation.y = -Math.atan2(smp.tz, smp.tx);
        this.group.add(stripes);
        // Warning lights on posts at both kerbs.
        for (const side of [-1, 1]) {
          const post = new THREE.Group();
          post.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 6), mat('#2b2633')));
          post.children[0].position.y = 1.7;
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshBasicMaterial({ color: '#552222' }));
          lamp.position.y = 3.5;
          lamp.name = 'lamp';
          post.add(lamp);
          const o = side * (smp.w / 2 + 1.5);
          post.position.set(smp.x + smp.rx * o, smp.y, smp.z + smp.rz * o);
          this.group.add(post);
          this.lamps.push({ lamp, h });
        }
      }
      this.items.push({ h, obj, warn, base: new THREE.Vector3(smp.x, smp.y, smp.z), heading: Math.atan2(smp.tz, smp.tx) });
    }
  }

  update(clock: number): void {
    for (const it of this.items) {
      const { h, obj, warn } = it;
      const st = hazardState(h, clock);
      const smp = this.track.at(h.s);
      const px = smp.x + smp.rx * st.d;
      const pz = smp.z + smp.rz * st.d;
      if (h.kind === 'roller') {
        obj.position.set(px, smp.y + HAZARD_SIZES.ROLL_R, pz);
        // Roll in the direction of travel.
        obj.rotation.set(0, -it.heading, -st.t * 40 * h.d);
        obj.visible = Math.abs(st.d) < h.half + 4;
        warn.visible = false;
      } else if (h.kind === 'burst') {
        obj.position.set(px, smp.y, pz);
        warn.position.set(px, smp.y + 0.12, pz);
        (warn.material as THREE.MeshBasicMaterial).opacity = st.warn ? 0.35 + 0.5 * Math.abs(Math.sin(st.t * 14)) : 0;
        obj.visible = st.active;
        if (st.active) {
          const k = Math.sin(Math.min(1, st.t * 1.6) * Math.PI * 0.5);
          obj.scale.set(1, Math.max(0.05, h.look === 'pan' || h.look === 'boulder' ? 1 : k), 1);
          const faller = obj.getObjectByName('faller');
          if (faller) faller.position.y = Math.max(0.4, 14 * (1 - st.t * 2.2));
        }
      } else {
        obj.position.set(px, smp.y, pz);
        obj.rotation.y = -it.heading;
        obj.visible = st.active;
        warn.position.set(smp.x, smp.y + 0.12, smp.z);
        warn.rotation.y = -it.heading;
        (warn.material as THREE.MeshBasicMaterial).opacity = st.warn ? 0.3 + 0.4 * Math.abs(Math.sin(st.t * 10)) : st.active ? 0.2 : 0;
      }
    }
    for (const { lamp, h } of this.lamps) {
      const st = hazardState(h, clock);
      const on = (st.warn || st.active) && Math.sin(clock * 12) > 0;
      (lamp.material as THREE.MeshBasicMaterial).color.set(on ? '#ff3a2a' : '#552222');
    }
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}
