import * as THREE from 'three';
import type { Track } from '../game/track';
import type { Effects } from './effects';
import { mat } from './materials';
import { celebrate, type RacerModel } from './models';

/**
 * Grand Prix trophy ceremony: the top three on a gold, silver and bronze podium just past the
 * start line, celebrating in their own style, with confetti and a slow orbiting camera.
 */

function numberTex(n: number, bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 128, 128);
  g.font = '900 92px "Lilita One", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 10;
  g.strokeStyle = '#1d1240';
  g.strokeText(String(n), 64, 70);
  g.fillStyle = '#ffffff';
  g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const STEPS = [
  { place: 1, x: 0, h: 3.2, color: '#ffd23f' },
  { place: 2, x: -4.6, h: 2.2, color: '#c8d0dc' },
  { place: 3, x: 4.6, h: 1.4, color: '#e0915a' },
];

export class Podium {
  readonly group = new THREE.Group();
  readonly center = new THREE.Vector3();
  private t = 0;
  private confettiT = 0;
  private readonly heading: number;
  private readonly owned: THREE.Material[] = [];

  constructor(private readonly scene: THREE.Scene, track: Track, private readonly top: (RacerModel | undefined)[]) {
    const s = track.at(28);
    this.heading = Math.atan2(s.tz, s.tx);
    this.center.set(s.x, s.y, s.z);
    for (const st of STEPS) {
      const face = new THREE.MeshStandardMaterial({ map: numberTex(st.place, st.color), roughness: 0.5 });
      const side = mat(st.color, { roughness: 0.4, metalness: 0.2 });
      this.owned.push(face);
      // Box faces: +x, -x, +y, -y, +z (front, towards the camera), -z.
      const box = new THREE.Mesh(new THREE.BoxGeometry(4.2, st.h, 3.6), [side, side, side, side, face, side]);
      box.position.set(st.x, st.h / 2, 0);
      box.castShadow = box.receiveShadow = true;
      this.group.add(box);
    }
    // A red carpet in front.
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), mat('#c0392b'));
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, 0.02, 6);
    carpet.receiveShadow = true;
    this.group.add(carpet);
    this.group.position.set(s.x, s.y + 0.1, s.z);
    // Face back down the road, towards the camera.
    this.group.rotation.y = -this.heading - Math.PI / 2;
    scene.add(this.group);
    top.forEach((m, i) => {
      if (!m) return;
      const st = STEPS[i];
      m.root.visible = true;
      m.root.position.copy(this.local(st.x, st.h + 0.12, 0));
      m.root.rotation.set(0, -this.heading + Math.PI, 0);
      m.root.scale.setScalar(1);
    });
  }

  private local(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.group.matrixWorld.copy(new THREE.Matrix4().compose(this.group.position, this.group.quaternion, this.group.scale)));
  }

  update(dt: number, camera: THREE.PerspectiveCamera, effects: Effects): void {
    this.t += dt;
    this.top.forEach((m, i) => {
      if (!m) return;
      // The winner celebrates hardest; everyone gets a moment.
      celebrate(m, this.t * (i === 0 ? 1.2 : 0.9) + i);
    });
    // Slow orbit around the front of the podium.
    const a = Math.sin(this.t * 0.25) * 0.7;
    const dist = 15 - Math.min(4, this.t * 0.8);
    const front = this.local(Math.sin(a) * dist, 4.5 + Math.sin(this.t * 0.4) * 0.6, Math.cos(a) * dist);
    camera.position.lerp(front, this.t < 0.05 ? 1 : Math.min(1, dt * 2.5));
    camera.lookAt(this.local(0, 3.6, 0));
    this.confettiT -= dt;
    if (this.confettiT <= 0) {
      this.confettiT = 0.35;
      effects.celebrate(this.local((Math.random() - 0.5) * 10, 7, (Math.random() - 0.5) * 3));
    }
  }

  dispose(): void {
    this.scene.remove(this.group);
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.owned) {
      (m as THREE.MeshStandardMaterial).map?.dispose();
      m.dispose();
    }
  }
}
