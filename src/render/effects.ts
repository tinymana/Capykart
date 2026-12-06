import * as THREE from 'three';

/** Pooled point particles: drift sparks (additive) and dust/smoke puffs. */
class Pool {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private base: Float32Array;
  private next = 0;
  private readonly n: number;
  private readonly gravity: number;
  private readonly fade: boolean;

  constructor(n: number, size: number, additive: boolean, gravity: number, fade: boolean) {
    this.n = n;
    this.gravity = gravity;
    this.fade = fade;
    this.pos = new Float32Array(n * 3).fill(-9999);
    this.col = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const m = new THREE.PointsMaterial({
      size,
      vertexColors: true,
      transparent: true,
      opacity: additive ? 1 : 0.7,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      map: dot(),
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
  }

  emit(p: THREE.Vector3, color: THREE.Color, vx: number, vy: number, vz: number, spread: number, life: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.pos[i * 3] = p.x;
    this.pos[i * 3 + 1] = p.y;
    this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = vx + (Math.random() * 2 - 1) * spread;
    this.vel[i * 3 + 1] = vy + Math.random() * spread;
    this.vel[i * 3 + 2] = vz + (Math.random() * 2 - 1) * spread;
    this.base[i * 3] = color.r;
    this.base[i * 3 + 1] = color.g;
    this.base[i * 3 + 2] = color.b;
    this.life[i] = life;
    this.max[i] = life;
  }

  update(dt: number): void {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -9999;
        continue;
      }
      this.vel[i * 3 + 1] -= this.gravity * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = this.fade ? this.life[i] / this.max[i] : 1;
      this.col[i * 3] = this.base[i * 3] * f;
      this.col[i * 3 + 1] = this.base[i * 3 + 1] * f;
      this.col[i * 3 + 2] = this.base[i * 3 + 2] * f;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.points.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}

let dotTex: THREE.Texture | null = null;
function dot(): THREE.Texture {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.5, 'rgba(255,255,255,.8)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  dotTex = new THREE.CanvasTexture(c);
  return dotTex;
}

export const TIER_COLORS = [new THREE.Color('#ffffff'), new THREE.Color('#4fc3ff'), new THREE.Color('#ffa41c'), new THREE.Color('#ff4fd8')];
const SAND = new THREE.Color('#e9cf94');
const SMOKE = new THREE.Color('#f4f1ea');
const CITRUS = new THREE.Color('#ffa41c');
const LEAF = new THREE.Color('#7ee06a');
const MIST = new THREE.Color('#ffe0a0');
const STAR = new THREE.Color('#fff36a');
const GOLD = new THREE.Color('#ffd23f');
const CONFETTI = ['#ffd23f', '#ff4f6d', '#4fc3ff', '#7ee06a', '#b98bff'].map((c) => new THREE.Color(c));

export class Effects {
  readonly sparks = new Pool(700, 0.32, true, 9, true);
  readonly dust = new Pool(500, 1.3, false, -0.6, true);
  readonly confetti = new Pool(400, 0.4, false, 4, false);

  constructor(scene: THREE.Scene) {
    scene.add(this.sparks.points, this.dust.points, this.confetti.points);
  }

  driftSparks(p: THREE.Vector3, tier: number, side: number, fx: number, fz: number): void {
    const c = TIER_COLORS[tier];
    const n = tier === 0 ? 1 : 3;
    for (let i = 0; i < n; i++) {
      if (tier === 0) this.dust.emit(p, SMOKE, -fx * 2 - fz * side, 0.8, -fz * 2 + fx * side, 0.8, 0.5);
      else this.sparks.emit(p, c, -fx * 4 + -fz * side * 2, 2.5, -fz * 4 + fx * side * 2, 2.2, 0.35);
    }
  }

  sandKick(p: THREE.Vector3, speed: number): void {
    if (Math.random() < Math.min(0.9, speed / 25)) this.dust.emit(p, SAND, 0, 1.2, 0, 1.4, 0.7);
  }

  burst(p: THREE.Vector3, tier: number): void {
    for (let i = 0; i < 26; i++) this.sparks.emit(p, TIER_COLORS[Math.max(1, tier)], 0, 3, 0, 5, 0.5);
  }

  landingPuff(p: THREE.Vector3): void {
    for (let i = 0; i < 14; i++) this.dust.emit(p, SAND, 0, 0.6, 0, 3, 0.8);
  }

  celebrate(p: THREE.Vector3): void {
    for (let i = 0; i < 160; i++) {
      const c = CONFETTI[i % CONFETTI.length];
      const q = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, 6 + Math.random() * 4, (Math.random() - 0.5) * 10));
      this.confetti.emit(q, c, 0, 2, 0, 3, 3.5);
    }
  }

  /** Orange Bomb burst: a puff of citrus. */
  citrus(p: THREE.Vector3): void {
    for (let i = 0; i < 40; i++) this.sparks.emit(p, i % 3 ? CITRUS : LEAF, 0, 4, 0, 7, 0.6);
    for (let i = 0; i < 10; i++) this.dust.emit(p, MIST, 0, 1.5, 0, 3, 0.9);
  }

  poof(p: THREE.Vector3): void {
    for (let i = 0; i < 12; i++) this.dust.emit(p, SMOKE, 0, 1.5, 0, 2.5, 0.6);
  }

  /** Stars when a kart is hit. */
  stars(p: THREE.Vector3): void {
    for (let i = 0; i < 18; i++) this.sparks.emit(p, STAR, 0, 5, 0, 4, 0.7);
  }

  sparkle(p: THREE.Vector3): void {
    this.sparks.emit(p, GOLD, 0, 1.5, 0, 0.6, 0.6);
  }

  update(dt: number): void {
    this.sparks.update(dt);
    this.dust.update(dt);
    this.confetti.update(dt);
  }
}
