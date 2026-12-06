import * as THREE from 'three';
import type { KartState } from '../game/kart';
import type { Race } from '../game/race';
import type { Track } from '../game/track';

const wrapAngle = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

/** Third-person chase camera: smoothed heading, speed-sensitive FOV, never under the road. */
export class ChaseCamera {
  readonly cam: THREE.PerspectiveCamera;
  private heading = 0;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private ready = false;
  shake = 0;
  baseFov = 66;

  constructor(cam: THREE.PerspectiveCamera) {
    this.cam = cam;
  }

  reset(): void {
    this.ready = false;
  }

  update(k: KartState, track: Track, dt: number, distance = 7.2, height = 3.1): void {
    const target = k.h + (k.drifting ? k.driftDir * 0.18 : 0);
    if (!this.ready) this.heading = target;
    this.heading += wrapAngle(target - this.heading) * Math.min(1, dt * (k.drifting ? 3.2 : 5));
    const fx = Math.cos(this.heading);
    const fz = Math.sin(this.heading);
    const boostPull = k.boost > 0 ? 1.2 : 0;
    const want = new THREE.Vector3(k.x - fx * (distance + boostPull), k.y + height, k.z - fz * (distance + boostPull));
    const ground = track.project(want.x, want.z, k.si).y;
    want.y = Math.max(want.y, ground + 1.6);
    const lookAt = new THREE.Vector3(k.x + fx * 5, k.y + 1.3, k.z + fz * 5);
    if (!this.ready) {
      this.pos.copy(want);
      this.look.copy(lookAt);
      this.ready = true;
    }
    this.pos.lerp(want, Math.min(1, dt * 9));
    this.look.lerp(lookAt, Math.min(1, dt * 14));
    this.cam.position.copy(this.pos);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      this.cam.position.x += (Math.random() - 0.5) * this.shake * 0.6;
      this.cam.position.y += (Math.random() - 0.5) * this.shake * 0.6;
    }
    this.cam.lookAt(this.look);
    const fov = this.baseFov + Math.min(1, Math.max(0, k.speed) / 27) * 6 + (k.boost > 0 ? 8 : 0);
    this.cam.fov += (fov - this.cam.fov) * Math.min(1, dt * 4);
    this.cam.updateProjectionMatrix();
  }
}

/** Attract-mode director: cuts between chase, trackside and orbit shots of the CPU race. */
export class AttractCamera {
  private readonly chase: ChaseCamera;
  private shot = 0;
  private t = 0;
  private subject = 0;
  private spot = new THREE.Vector3();

  constructor(cam: THREE.PerspectiveCamera) {
    this.chase = new ChaseCamera(cam);
  }

  update(race: Race, dt: number): void {
    const cam = this.chase.cam;
    this.t -= dt;
    const leader = race.standings()[0];
    if (this.t <= 0) {
      this.shot = (this.shot + 1) % 3;
      this.t = this.shot === 1 ? 5.5 : 7;
      this.subject = race.racers[Math.floor(Math.random() * race.racers.length)].id;
      this.chase.reset();
      if (this.shot === 1) {
        // Trackside: plant the camera ahead of the leader beside the road.
        const smp = race.track.at(leader.kart.s + 55);
        const side = Math.random() < 0.5 ? -1 : 1;
        this.spot.set(smp.x + smp.rx * side * (smp.w / 2 + 7), smp.y + 2.2, smp.z + smp.rz * side * (smp.w / 2 + 7));
      }
    }
    const k = race.racers[this.subject]?.kart ?? leader.kart;
    if (this.shot === 0) {
      this.chase.update(k, race.track, dt, 8.5, 3.4);
    } else if (this.shot === 1) {
      cam.position.copy(this.spot);
      cam.lookAt(leader.kart.x, leader.kart.y + 1, leader.kart.z);
      cam.fov = 50;
      cam.updateProjectionMatrix();
    } else {
      const a = performance.now() / 1000 * 0.35;
      cam.position.set(k.x + Math.cos(a) * 9, k.y + 3.2, k.z + Math.sin(a) * 9);
      cam.lookAt(k.x, k.y + 1, k.z);
      cam.fov = 58;
      cam.updateProjectionMatrix();
    }
  }
}
