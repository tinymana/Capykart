import * as THREE from 'three';
import type { RacerLook } from '../game/cosmetics';
import { mergeStatic } from './batch';
import { mat } from './materials';
import { flutter } from './capy';
import { buildRacer, celebrate, type RacerModel } from './models';

/**
 * The Customize screen's turntable: the player's racer on a slowly spinning pedestal under
 * soft studio light. Drag to spin it. The model sits to one side so the options panel fits.
 */
export class Studio {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  private readonly turntable = new THREE.Group();
  private model: RacerModel | null = null;
  private angle = -0.6;
  private spin = 0.35;
  private dragging = false;
  private lastX = 0;
  private celebrateT = -1;
  private key = '';

  constructor() {
    const bg = document.createElement('canvas');
    bg.width = 4;
    bg.height = 256;
    const g = bg.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#5a3db0');
    gr.addColorStop(0.6, '#3fa9f5');
    gr.addColorStop(1, '#8fd3ff');
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(bg);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = tex;

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#6b4ad0', 1.4));
    const key = new THREE.DirectionalLight('#fff1d6', 2.2);
    key.position.set(4, 7, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const c = key.shadow.camera;
    c.left = c.bottom = -4;
    c.right = c.top = 4;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight('#9fe8ff', 1.2);
    rim.position.set(-5, 3, -4);
    this.scene.add(rim);

    const ped = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.7, 0.3, 40), mat('#fff6e2', { roughness: 0.5 }));
    top.position.y = -0.15;
    top.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.72, 2.8, 0.18, 40), mat('#ffd23f', { roughness: 0.4 }));
    ring.position.y = -0.32;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.1, 0.3, 40), mat('#4a2c9a'));
    base.position.y = -0.55;
    ped.add(top, ring, base);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 10), mat(i % 2 ? '#ff7eb6' : '#2fc4b2'));
      dot.position.set(Math.cos(a) * 2.2, 0.01, Math.sin(a) * 2.2);
      ped.add(dot);
    }
    mergeStatic(ped);
    this.turntable.add(ped);
    this.scene.add(this.turntable);
  }

  /** Rebuild the racer if the look changed. */
  show(look: RacerLook): void {
    const key = JSON.stringify(look);
    if (key === this.key) return;
    this.key = key;
    if (this.model) this.turntable.remove(this.model.root);
    this.model = buildRacer(look);
    this.model.shadow.visible = false;
    this.model.root.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    this.turntable.add(this.model.root);
  }

  /**
   * A square picture of a racer for certificates: rendered off screen (the game keeps running
   * on the main canvas) and returned as a 2D canvas with a transparent background.
   */
  portrait(renderer: THREE.WebGLRenderer, look: RacerLook, size = 512, angle = -0.55): HTMLCanvasElement {
    this.show(look);
    const bg = this.scene.background;
    this.scene.background = null;
    const ped = this.turntable.children[0];
    ped.visible = false;
    this.turntable.rotation.y = angle;
    const m = this.model;
    if (m) {
      m.body.rotation.set(0, 0, 0);
      m.head.rotation.set(0.05, 0.25, 0);
    }
    const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    cam.position.set(0, 2.4, 9.2);
    cam.lookAt(0, 1.05, 0);
    const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const prev = renderer.getRenderTarget();
    const clear = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(this.scene, cam);
    const px = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
    renderer.setRenderTarget(prev);
    renderer.setClearAlpha(clear);
    rt.dispose();
    this.scene.background = bg;
    ped.visible = true;
    // WebGL rows run bottom-up.
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    const im = g.createImageData(size, size);
    for (let y = 0; y < size; y++) im.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    g.putImageData(im, 0, 0);
    return c;
  }

  playCelebration(): void {
    this.celebrateT = 0;
  }

  bindDrag(el: HTMLElement): void {
    el.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.angle += dx * 0.012;
      this.spin = dx * 0.6;
    });
    const end = () => (this.dragging = false);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  update(dt: number, t: number, w: number, h: number): void {
    if (!this.dragging) {
      this.spin += (0.35 - this.spin) * Math.min(1, dt * 1.5);
      this.angle += this.spin * dt;
    }
    this.turntable.rotation.y = this.angle;
    const m = this.model;
    if (m) {
      m.body.rotation.set(0, 0, 0);
      m.body.position.y = 0;
      m.capy.rotation.z = 0;
      for (const wheel of m.wheels) wheel.rotation.y = 0;
      if (this.celebrateT >= 0) {
        this.celebrateT += dt;
        celebrate(m, this.celebrateT);
        if (this.celebrateT > 3.5) this.celebrateT = -1;
      } else {
        m.head.rotation.x = Math.sin(t * 1.3) * 0.06;
        m.head.rotation.z = Math.sin(t * 0.8) * 0.05;
      }
      // A gentle breeze in the garage so scarves and capes show off.
      flutter(m.flappy, t, 9 + Math.sin(t * 0.7) * 4);
    }
    // Landscape: model on the left of the options panel. Portrait: model above it.
    const cam = this.camera;
    cam.aspect = w / h;
    const landscape = w > h;
    cam.fov = landscape ? 30 : 42;
    cam.position.set(0, 2.6, 8.4);
    cam.lookAt(0, 0.8, 0);
    if (landscape) cam.setViewOffset(w, h, w * 0.23, 0, w, h);
    else cam.setViewOffset(w, h, 0, h * 0.22, w, h);
    cam.updateProjectionMatrix();
  }
}
