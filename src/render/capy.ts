import * as THREE from 'three';
import type { CapyLook } from '../game/cosmetics';
import { mat } from './materials';

/**
 * The modular capybara. Body, head and every cosmetic slot are built from the look, so new
 * cosmetics are new cases here, never changes to the base model. PLACEHOLDER procedural art.
 *
 * Local space: +x forward (the snout), +y up, +z right.
 */

export interface CapyParts {
  group: THREE.Group;
  head: THREE.Group;
  torso: THREE.Mesh;
  /** Things that sway on their own (cape, scarf tail). */
  flappy: THREE.Object3D[];
}

const texCache = new Map<string, THREE.Texture>();
function outfitTex(key: string, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  draw(c.getContext('2d')!);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

function outfitMaterial(look: CapyLook): THREE.Material {
  const col = look.outfitColor;
  const plain = (c: string) => mat(c, { roughness: 0.8 });
  const textured = (key: string, draw: (g: CanvasRenderingContext2D) => void) =>
    new THREE.MeshStandardMaterial({ map: outfitTex(key, draw), flatShading: true, roughness: 0.85 });
  if (typeof document === 'undefined') return plain(col);
  switch (look.outfit) {
    case 'hawaiian':
      return textured(`haw${col}`, (g) => {
        g.fillStyle = col;
        g.fillRect(0, 0, 128, 128);
        const flower = (x: number, y: number, r: number) => {
          g.fillStyle = '#ffffff';
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2;
            g.beginPath();
            g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.75, 0, Math.PI * 2);
            g.fill();
          }
          g.fillStyle = '#ffd23f';
          g.beginPath();
          g.arc(x, y, r * 0.45, 0, Math.PI * 2);
          g.fill();
        };
        flower(30, 30, 9);
        flower(92, 58, 11);
        flower(40, 100, 8);
        flower(110, 118, 7);
      });
    case 'racing':
      return textured(`race${col}`, (g) => {
        g.fillStyle = col;
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#ffffff';
        g.fillRect(52, 0, 10, 128);
        g.fillRect(70, 0, 10, 128);
        g.fillStyle = '#1d1240';
        g.fillRect(0, 0, 128, 10);
      });
    case 'tuxedo':
      return textured('tux', (g) => {
        g.fillStyle = '#22202a';
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.moveTo(40, 0);
        g.lineTo(64, 90);
        g.lineTo(88, 0);
        g.fill();
        g.fillStyle = '#22202a';
        for (const y of [40, 60, 80]) g.fillRect(62, y, 4, 4);
      });
    case 'pajamas':
      return textured(`pj${col}`, (g) => {
        g.fillStyle = '#eef3ff';
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = col;
        for (let y = 0; y < 128; y += 22) for (let x = (y / 22) % 2 ? 11 : 0; x < 128; x += 22) {
          g.beginPath();
          g.arc(x + 6, y + 6, 5, 0, Math.PI * 2);
          g.fill();
        }
      });
    case 'pirate':
      return textured('pirate', (g) => {
        for (let y = 0; y < 128; y += 16) {
          g.fillStyle = (y / 16) % 2 ? '#ffffff' : '#c0392b';
          g.fillRect(0, y, 128, 16);
        }
      });
    case 'superhero':
      return textured(`hero${col}`, (g) => {
        g.fillStyle = col;
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#ffd23f';
        g.beginPath();
        g.arc(64, 54, 24, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = col;
        g.font = 'bold 34px sans-serif';
        g.textAlign = 'center';
        g.fillText('C', 64, 66);
      });
    case 'dino':
      return textured('dino', (g) => {
        g.fillStyle = '#5fb84a';
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#3f9a3a';
        for (let i = 0; i < 9; i++) {
          g.beginPath();
          g.arc((i * 41) % 128, (i * 67) % 128, 9, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#d8f0a0';
        g.fillRect(44, 60, 40, 68);
      });
    case 'holiday':
      return textured('holiday', (g) => {
        g.fillStyle = '#c0392b';
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#ffffff';
        for (let x = 0; x < 128; x += 16) {
          g.beginPath();
          g.moveTo(x, 40);
          g.lineTo(x + 8, 30);
          g.lineTo(x + 16, 40);
          g.fill();
        }
        g.fillStyle = '#2e8b57';
        g.fillRect(0, 44, 128, 10);
        g.fillStyle = '#ffffff';
        for (let x = 8; x < 128; x += 32) g.fillRect(x, 80, 8, 8), g.fillRect(x + 12, 92, 8, 8);
      });
    default:
      return plain(col);
  }
}

function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}
/**
 * A strip of cloth (scarf end, cape) made of hinged segments. `flutter` bends it: hanging down
 * when parked, streaming back and rippling in the wind at speed.
 */
function streamer(len: number, width: number, thick: number, m: THREE.Material, segs: number, hang: number): THREE.Group {
  const root = new THREE.Group();
  const pivots: THREE.Group[] = [];
  const seg = len / segs;
  let parent: THREE.Object3D = root;
  for (let i = 0; i < segs; i++) {
    const p = new THREE.Group();
    if (i > 0) p.position.x = -seg;
    const piece = new THREE.Mesh(new THREE.BoxGeometry(seg * 1.04, thick, width * (1 - i * 0.04)), m);
    piece.position.x = -seg / 2;
    piece.castShadow = true;
    p.add(piece);
    parent.add(p);
    pivots.push(p);
    parent = p;
  }
  root.userData.chain = pivots;
  root.userData.hang = hang;
  return root;
}

/**
 * Wind on cloth: `speed` in m/s, `turn` = steering (-1..1). Chains stream back and ripple;
 * anything else just sways.
 */
export function flutter(flappy: THREE.Object3D[], t: number, speed: number, turn = 0): void {
  const v = Math.min(1, Math.abs(speed) / 22);
  for (const f of flappy) {
    const chain = f.userData.chain as THREE.Group[] | undefined;
    if (!chain) {
      f.rotation.x = Math.sin(t * 9 + f.id) * 0.25 * (0.3 + v);
      continue;
    }
    const hang = f.userData.hang as number;
    // Root angle: hanging (negative = droop) blending to nearly level at speed.
    const lift = hang * (1 - v) - 0.08 * v;
    const freq = 4 + v * 12;
    const amp = 0.08 + v * 0.22;
    chain.forEach((p, i) => {
      const wave = Math.sin(t * freq - i * 0.9 + f.id) * amp * (0.4 + i * 0.25);
      p.rotation.z = (i === 0 ? lift : 0) + wave * 0.6 + (i === 0 ? 0 : (hang * (1 - v)) / chain.length);
      p.rotation.y = turn * 0.12 * i * v + Math.sin(t * freq * 0.7 - i * 1.3) * amp * 0.35;
    });
  }
}

function sphere(r: number, m: THREE.Material, x = 0, y = 0, z = 0, detail = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}
function cyl(rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 10): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

export function buildCapybara(look: CapyLook, sitting = true): CapyParts {
  const g = new THREE.Group();
  const flappy: THREE.Object3D[] = [];
  const furC = new THREE.Color(look.fur);
  const fur = mat(look.fur);
  const furDark = mat(furC.clone().multiplyScalar(0.72).getStyle());
  const furLight = mat(furC.clone().lerp(new THREE.Color('#f3dcc0'), 0.45).getStyle());
  const ink = mat('#2a1a12');
  const chubW = 1 + look.chub * 0.35;
  const y0 = sitting ? 0 : 0.08;

  // --- Body ---
  const torso = box(0.78, 0.78, 0.86 * chubW, outfitMaterial(look), -0.05, y0 + 0.42, 0);
  g.add(torso);
  g.add(box(0.5 + look.chub * 0.12, 0.5, 0.88 * chubW, look.outfit === 'dino' ? mat('#d8f0a0') : fur, 0.2, y0 + 0.32, 0)); // belly
  const pawMat = look.pattern === 'socks' ? furLight : furDark;
  if (sitting) {
    for (const z of [-0.36, 0.36]) {
      const arm = box(0.52, 0.2, 0.2, look.outfit === 'tee' || look.outfit === 'hawaiian' ? fur : outfitMaterial(look), 0.32, 0.55, z * chubW);
      arm.rotation.z = -0.35;
      g.add(arm);
      g.add(sphere(0.12, pawMat, 0.58, 0.46, z * 0.8 * chubW));
    }
  } else {
    for (const [x, z] of [[0.3, -0.3], [0.3, 0.3], [-0.3, -0.3], [-0.3, 0.3]]) g.add(box(0.2, 0.3, 0.2, pawMat, x, 0.12, z * chubW));
  }
  if (look.pattern === 'spots') {
    for (const [x, y, z] of [[-0.2, 0.62, 0.42], [-0.35, 0.4, -0.42], [0.0, 0.7, -0.4]]) {
      const s = sphere(0.1, furLight, x, y0 + y, z * chubW, 0);
      s.scale.set(1, 1, 0.3);
      g.add(s);
    }
  }
  if (look.outfit === 'superhero') {
    const cape = streamer(0.95, 0.9, 0.03, mat(look.outfitColor === '#e8473c' ? '#c0392b' : '#e8473c'), 5, -1.35);
    cape.position.set(-0.42, y0 + 0.75, 0);
    g.add(cape);
    flappy.push(cape);
  }
  if (look.outfit === 'pirate') {
    const sash = box(0.8, 0.12, 0.9 * chubW, mat('#2b2633'), -0.04, y0 + 0.2, 0);
    g.add(sash);
  }

  // --- Head ---
  const head = new THREE.Group();
  head.position.set(0.12, (sitting ? 0.98 : 0.95) + (look.size - 1) * 0.2, 0);
  const skull = box(0.7, 0.6, 0.64, look.outfit === 'dino' ? mat('#5fb84a') : fur, 0.1, 0, 0);
  head.add(skull);
  head.add(box(0.42, 0.46, 0.58, fur, 0.52, -0.05, 0)); // long muzzle
  head.add(box(0.2, 0.36, 0.5, mat(look.nose), 0.76, -0.07, 0)); // blunt nose
  head.add(box(0.04, 0.05, 0.08, ink, 0.87, 0.04, -0.12)); // nostrils
  head.add(box(0.04, 0.05, 0.08, ink, 0.87, 0.04, 0.12));
  if (look.pattern === 'mask') head.add(box(0.3, 0.2, 0.66, furDark, 0.35, 0.1, 0));
  if (look.pattern === 'stripe') head.add(box(0.72, 0.06, 0.16, furLight, 0.12, 0.31, 0));

  // Mouth
  if (look.mouth === 'content') head.add(box(0.04, 0.03, 0.22, ink, 0.86, -0.17, 0));
  else if (look.mouth === 'serene') head.add(box(0.04, 0.025, 0.12, ink, 0.86, -0.17, 0));
  else if (look.mouth === 'o') head.add(box(0.04, 0.08, 0.08, ink, 0.86, -0.17, 0));
  else if (look.mouth === 'smug') {
    const m = box(0.04, 0.03, 0.22, ink, 0.86, -0.16, 0.02);
    m.rotation.x = 0.35;
    head.add(m);
  } else {
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 4, 10, Math.PI), ink);
    grin.position.set(0.865, -0.13, 0);
    grin.rotation.set(0, Math.PI / 2, Math.PI);
    head.add(grin);
  }

  // Eyes and ears
  for (const z of [-0.26, 0.26]) {
    const ez = z * 1.18;
    if (look.eyes === 'relaxed') head.add(box(0.03, 0.035, 0.12, ink, 0.32, 0.12, ez));
    else if (look.eyes === 'sleepy') {
      const e = box(0.03, 0.03, 0.13, ink, 0.32, 0.09, ez);
      e.rotation.x = z > 0 ? -0.25 : 0.25;
      head.add(e);
    } else {
      const big = look.eyes === 'sparkly' ? 0.075 : 0.06;
      head.add(sphere(big, ink, 0.32, 0.12, ez, 1));
      head.add(sphere(big * 0.38, mat('#ffffff'), 0.37, 0.15, ez + 0.02, 0));
      if (look.eyes === 'sparkly') head.add(sphere(big * 0.22, mat('#ffffff'), 0.37, 0.09, ez - 0.02, 0));
    }
    let ear: THREE.Mesh;
    if (look.ears === 'pointy') {
      ear = cyl(0, 0.1, 0.24, furDark, -0.14, 0.4, z * 1.05, 5);
    } else if (look.ears === 'floppy') {
      ear = sphere(0.14, furDark, -0.12, 0.26, z * 1.25, 0);
      ear.scale.set(0.7, 0.45, 1);
      ear.rotation.x = z > 0 ? 0.6 : -0.6;
    } else {
      const r = look.ears === 'tiny' ? 0.08 : 0.13;
      ear = sphere(r, furDark, -0.14, 0.34, z * 1.05, 0);
      ear.scale.set(0.7, 1, 0.75);
    }
    head.add(ear);
  }

  // Hats
  const hc = look.hatColor;
  switch (look.hat) {
    case 'cap': {
      const crown = sphere(0.36, mat(hc), 0.08, 0.27, 0, 1);
      crown.scale.set(1.05, 0.55, 1);
      head.add(crown, box(0.36, 0.05, 0.56, mat(hc), 0.42, 0.28, 0), sphere(0.1, mat('#ffffff'), 0.32, 0.4, 0, 0));
      break;
    }
    case 'helmet':
    case 'viking': {
      const shell = sphere(0.44, mat(look.hat === 'viking' ? '#9aa3ad' : hc, { roughness: 0.35 }), 0.06, 0.16, 0, 1);
      shell.scale.set(1, 0.8, 0.95);
      head.add(shell);
      if (look.hat === 'viking') {
        for (const z of [-1, 1]) {
          const horn = cyl(0, 0.09, 0.42, mat('#fff3d6'), 0, 0.42, z * 0.38, 6);
          horn.rotation.x = z * 0.7;
          head.add(horn);
        }
      } else head.add(box(0.06, 0.12, 0.6, mat('#ffffff'), 0.46, 0.22, 0));
      break;
    }
    case 'cowboy':
      head.add(cyl(0.55, 0.55, 0.04, mat(hc), 0.06, 0.3, 0, 14), cyl(0.24, 0.28, 0.3, mat(hc), 0.06, 0.46, 0, 10), cyl(0.285, 0.285, 0.07, mat('#2b2633'), 0.06, 0.36, 0, 10));
      break;
    case 'straw':
      head.add(cyl(0.6, 0.6, 0.03, mat('#e8cf7a'), 0.06, 0.3, 0, 14), cyl(0.26, 0.28, 0.18, mat('#e8cf7a'), 0.06, 0.4, 0, 10), cyl(0.285, 0.285, 0.06, mat('#e8473c'), 0.06, 0.34, 0, 10));
      break;
    case 'flowers': {
      const cols = ['#ff6fae', '#ffd23f', '#ffffff', '#ff9a2e'];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        head.add(sphere(0.09, mat(cols[i % 4]), 0.08 + Math.cos(a) * 0.3, 0.33, Math.sin(a) * 0.3, 0));
      }
      break;
    }
    case 'crown': {
      const gold = mat('#ffd23f', { roughness: 0.3, metalness: 0.4 });
      head.add(cyl(0.26, 0.26, 0.16, gold, 0.06, 0.38, 0, 8));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        head.add(cyl(0, 0.06, 0.14, gold, 0.06 + Math.cos(a) * 0.24, 0.52, Math.sin(a) * 0.24, 4));
      }
      head.add(sphere(0.05, mat('#ff4f6d'), 0.31, 0.38, 0, 0));
      break;
    }
    case 'tophat':
      head.add(cyl(0.22, 0.22, 0.44, mat(hc), 0.06, 0.52, 0), cyl(0.36, 0.36, 0.04, mat(hc), 0.06, 0.31, 0, 12), box(0.46, 0.08, 0.46, mat('#c0392b'), 0.06, 0.36, 0));
      break;
  }
  if (look.outfit === 'dino') {
    for (let i = 0; i < 4; i++) head.add(cyl(0, 0.08, 0.18, mat('#ff9a1f'), -0.05 - i * 0.12, 0.33 - i * 0.05, 0, 4));
    for (let i = 0; i < 3; i++) g.add(cyl(0, 0.09, 0.2, mat('#ff9a1f'), -0.42, y0 + 0.75 - i * 0.2, 0, 4));
  }
  if (look.outfit === 'pirate' && look.hat === 'none') head.add(box(0.5, 0.1, 0.68, mat('#c0392b'), 0.06, 0.28, 0));

  // Glasses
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
      const lens = cyl(0.11, 0.11, 0.08, mat('#8fe3ff', { roughness: 0.1 }), 0.42, 0.2, z);
      lens.rotation.z = Math.PI / 2;
      head.add(lens);
    }
  }

  // Headphones
  if (look.headphones) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 4, 14, Math.PI), mat('#2b2633'));
    band.position.set(0.0, look.hat === 'none' || look.hat === 'flowers' ? 0.08 : 0.2, 0);
    head.add(band);
    for (const z of [-0.4, 0.4]) {
      const cup = cyl(0.12, 0.12, 0.08, mat('#ff4f6d'), 0.0, 0.05, z);
      cup.rotation.x = Math.PI / 2;
      head.add(cup);
    }
  }

  // Neckwear
  const neckY = y0 + 0.82;
  if (look.neck === 'chain') {
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.36 * chubW, 0.035, 4, 16), mat('#ffd23f', { roughness: 0.3, metalness: 0.5 }));
    chain.rotation.set(Math.PI / 2, 0, 0.3);
    chain.position.set(0.05, neckY, 0);
    g.add(chain, sphere(0.09, mat('#ffd23f', { metalness: 0.5, roughness: 0.3 }), 0.37, neckY - 0.17, 0, 0));
  } else if (look.neck === 'bowtie') {
    for (const z of [-0.1, 0.1]) {
      const wing = cyl(0, 0.09, 0.16, mat('#e8473c'), 0.36, neckY, z, 4);
      wing.rotation.x = z > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(wing);
    }
    g.add(sphere(0.045, mat('#c0392b'), 0.37, neckY, 0, 0));
  } else if (look.neck === 'scarf') {
    const scarfC = look.outfitColor === '#ffd23f' ? '#2a8ff0' : '#ffd23f';
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34 * chubW, 0.08, 6, 14), mat(scarfC));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.02, neckY, 0);
    // Two scarf ends: a long one that streams out behind and a short one.
    const tail = streamer(0.95, 0.16, 0.05, mat(scarfC), 7, -1.1);
    tail.position.set(-0.3, neckY - 0.02, 0.16);
    const tail2 = streamer(0.5, 0.14, 0.05, mat(scarfC), 4, -1.3);
    tail2.position.set(-0.3, neckY - 0.06, -0.12);
    g.add(ring, tail, tail2);
    flappy.push(tail2);
    flappy.push(tail);
  }

  head.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  g.add(head);
  g.scale.setScalar(look.size);
  return { group: g, head, torso, flappy };
}
