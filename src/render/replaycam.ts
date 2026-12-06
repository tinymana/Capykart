import * as THREE from 'three';
import type { KartState } from '../game/kart';
import type { Track } from '../game/track';
import { ChaseCamera } from './camera';

export type ReplayShot = 'auto' | 'chase' | 'tv' | 'heli';
export const REPLAY_SHOTS: { id: ReplayShot; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'chase', label: 'Chase' },
  { id: 'tv', label: 'TV' },
  { id: 'heli', label: 'Heli' },
];

/**
 * The replay director: cuts between a chase camera, trackside "TV" cameras the kart drives
 * past, a helicopter shot and a head-on shot. Pick one shot to hold it, or Auto to cut.
 */
export class ReplayCamera {
  mode: ReplayShot = 'auto';
  private readonly chase: ChaseCamera;
  private kind: Exclude<ReplayShot, 'auto'> | 'front' = 'chase';
  private t = 0;
  private spot = new THREE.Vector3();
  private look = new THREE.Vector3();
  private n = 0;

  constructor(private readonly cam: THREE.PerspectiveCamera) {
    this.chase = new ChaseCamera(cam);
  }

  reset(): void {
    this.t = 0;
    this.n = 0;
    this.kind = 'chase';
    this.chase.reset();
  }

  private cut(k: KartState, track: Track): void {
    const order = ['chase', 'tv', 'heli', 'tv', 'front', 'tv'] as const;
    this.kind = this.mode === 'auto' ? order[this.n++ % order.length] : this.mode;
    this.t = this.kind === 'chase' ? 5 : this.kind === 'heli' ? 4.5 : this.kind === 'front' ? 3 : 7;
    this.chase.reset();
    if (this.kind === 'tv') {
      // Plant a camera beside the road ahead; the kart drives past it.
      const ahead = 30 + Math.max(0, k.speed) * 1.1;
      const smp = track.at(k.s + ahead);
      const side = this.n % 2 ? 1 : -1;
      const off = smp.w / 2 + track.def.shoulder + 3;
      this.spot.set(smp.x + smp.rx * side * off, smp.y + 2.6, smp.z + smp.rz * side * off);
    }
  }

  update(k: KartState, track: Track, dt: number): void {
    const cam = this.cam;
    this.t -= dt;
    const passed = this.kind === 'tv' && Math.hypot(k.x - this.spot.x, k.z - this.spot.z) > 70 && this.t < 5;
    if (this.t <= 0 || passed || (this.mode !== 'auto' && this.mode !== this.kind)) this.cut(k, track);
    if (this.kind === 'chase') {
      this.chase.update(k, track, dt, 7.5, 3.1);
      return;
    }
    const fx = Math.cos(k.h);
    const fz = Math.sin(k.h);
    let fov = 50;
    if (this.kind === 'tv') {
      cam.position.copy(this.spot);
      // Zoom in as the kart gets further away, like a TV camera operator.
      const d = Math.hypot(k.x - this.spot.x, k.z - this.spot.z);
      fov = Math.max(18, Math.min(55, 900 / Math.max(10, d)));
    } else if (this.kind === 'heli') {
      cam.position.set(k.x - fx * 16, k.y + 15, k.z - fz * 16);
      fov = 52;
    } else {
      cam.position.set(k.x + fx * 7, k.y + 1.6, k.z + fz * 7);
      fov = 58;
    }
    const want = new THREE.Vector3(k.x, k.y + 1, k.z);
    if (this.t > (this.kind === 'tv' ? 6.9 : 4.4)) this.look.copy(want);
    this.look.lerp(want, Math.min(1, dt * 8));
    cam.lookAt(this.look);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 5);
    cam.updateProjectionMatrix();
  }
}

/** Photo mode: orbit the kart (drag), zoom (pinch / wheel), tilt up and down. */
export class OrbitCamera {
  yaw = 0;
  pitch = 0.35;
  dist = 7;
  private target = new THREE.Vector3();
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;

  constructor(private readonly cam: THREE.PerspectiveCamera) {}

  /** Start from behind the kart. */
  reset(k: KartState): void {
    this.yaw = k.h + Math.PI + 0.5;
    this.pitch = 0.3;
    this.dist = 7;
  }

  bind(el: HTMLElement): void {
    el.addEventListener('pointerdown', (e) => {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture?.(e.pointerId);
      this.pinch = 0;
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      if (this.pointers.size === 1) {
        this.yaw -= (e.clientX - p.x) * 0.008;
        this.pitch = Math.max(-0.05, Math.min(1.35, this.pitch + (e.clientY - p.y) * 0.006));
      }
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.zoom(this.pinch / d);
        this.pinch = d;
      }
    });
    const up = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      this.pinch = 0;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(Math.exp(e.deltaY * 0.0015));
    }, { passive: false });
  }

  zoom(f: number): void {
    this.dist = Math.max(2.6, Math.min(28, this.dist * f));
  }

  update(k: KartState, track: Track): void {
    this.target.set(k.x, k.y + 1.1, k.z);
    const cp = Math.cos(this.pitch);
    const x = k.x + Math.cos(this.yaw) * cp * this.dist;
    const z = k.z + Math.sin(this.yaw) * cp * this.dist;
    const ground = track.project(x, z, -1).y;
    this.cam.position.set(x, Math.max(ground + 0.4, k.y + 1.1 + Math.sin(this.pitch) * this.dist), z);
    this.cam.lookAt(this.target);
    this.cam.fov = 50;
    this.cam.updateProjectionMatrix();
  }
}
