import * as THREE from 'three';

/** Small procedural textures, drawn once on a canvas. Placeholders until final art lands. */

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, cols: string[], size = 2): void {
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[i % cols.length];
    g.fillRect(r() * w, r() * h, size, size);
  }
}

export function asphalt(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#6d6873';
    g.fillRect(0, 0, 256, 256);
    speckle(g, 256, 256, 1800, ['#625d68', '#78737e', '#5a5560', '#827d88']);
    // Edge lines
    g.fillStyle = '#fff8e6';
    g.fillRect(6, 0, 7, 256);
    g.fillRect(243, 0, 7, 256);
    // Centre dashes
    g.fillStyle = 'rgba(255,248,230,.85)';
    g.fillRect(124, 0, 8, 120);
  });
}

export function kerb(): THREE.CanvasTexture {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#ff4b3e';
    g.fillRect(0, 0, 64, 32);
    g.fillStyle = '#fff8ec';
    g.fillRect(0, 32, 64, 32);
  });
}

export function planks(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = ['#b07a46', '#a46f3d', '#bb8550', '#9c6837'][i % 4];
      g.fillRect(0, i * 32, 256, 30);
      g.fillStyle = '#6b4424';
      g.fillRect(0, i * 32 + 30, 256, 2);
      g.fillStyle = '#5a3a1e';
      g.fillRect(20 + ((i * 53) % 200), i * 32 + 13, 4, 4);
    }
  });
}

export function rampStripes(): THREE.CanvasTexture {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = '#ffd23f';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#ff6a2a';
    for (let i = -1; i < 3; i++) {
      g.beginPath();
      g.moveTo(0, i * 64 + 64);
      g.lineTo(64, i * 64 + 16);
      g.lineTo(128, i * 64 + 64);
      g.lineTo(128, i * 64 + 96);
      g.lineTo(64, i * 64 + 48);
      g.lineTo(0, i * 64 + 96);
      g.fill();
    }
  });
}

export function checker(): THREE.CanvasTexture {
  return canvasTex(128, 32, (g) => {
    for (let x = 0; x < 16; x++)
      for (let y = 0; y < 4; y++) {
        g.fillStyle = (x + y) % 2 ? '#1d1240' : '#ffffff';
        g.fillRect(x * 8, y * 8, 8, 8);
      }
  });
}

export function chevron(): THREE.CanvasTexture {
  return canvasTex(256, 128, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#ff3b30';
    for (let i = 0; i < 3; i++) {
      const x = 30 + i * 72;
      g.beginPath();
      g.moveTo(x, 14);
      g.lineTo(x + 40, 64);
      g.lineTo(x, 114);
      g.lineTo(x + 26, 114);
      g.lineTo(x + 66, 64);
      g.lineTo(x + 26, 14);
      g.fill();
    }
  }, false);
}

export function sand(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#f2d89a';
    g.fillRect(0, 0, 256, 256);
    speckle(g, 256, 256, 1400, ['#e8cc8a', '#f8e4b0', '#e2c27d'], 3);
  });
}

export function grass(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#74c95a';
    g.fillRect(0, 0, 256, 256);
    speckle(g, 256, 256, 1600, ['#68bd4f', '#82d466', '#5fb248', '#8edb6f'], 3);
  });
}

export function waterfall(): THREE.CanvasTexture {
  return canvasTex(64, 256, (g) => {
    g.fillStyle = '#7fe4f0';
    g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = i % 3 ? 'rgba(255,255,255,.55)' : 'rgba(200,250,255,.8)';
      g.fillRect((i * 37) % 64, (i * 71) % 256, 3, 30 + (i % 5) * 10);
    }
  });
}

export function hawaiian(base: string): THREE.CanvasTexture {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = base;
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
    g.fillStyle = '#2e8b57';
    g.fillRect(60, 14, 14, 6);
    g.fillRect(10, 70, 12, 5);
  });
}

export function skyGradient(): THREE.CanvasTexture {
  return canvasTex(4, 256, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#3fa9f5');
    gr.addColorStop(0.55, '#8fd3ff');
    gr.addColorStop(1, '#e6f8ff');
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 256);
  }, false);
}

export function fence(): THREE.CanvasTexture {
  return canvasTex(128, 64, (g) => {
    g.fillStyle = '#e0b56a';
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = '#c4934a';
    g.fillRect(0, 10, 128, 8);
    g.fillRect(0, 40, 128, 8);
    g.fillStyle = '#9a6a32';
    g.fillRect(0, 0, 10, 64);
    g.fillRect(64, 0, 10, 64);
    g.fillStyle = '#ff6f59';
    g.fillRect(0, 0, 128, 4);
  });
}
