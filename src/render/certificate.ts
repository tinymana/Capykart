/**
 * Brag certificates: a cute, shareable card for a world record, a personal best or a Grand Prix
 * trophy, with the player's own capybara in a gold medallion. Drawn on a 2D canvas (portrait,
 * phone-friendly 1080 × 1350) so it can go straight to the share sheet.
 */

export type CertKind = 'wr' | 'pb' | 'trophy';

export interface CertInfo {
  kind: CertKind;
  name: string;
  /** e.g. "Fastest lap", "3-lap race", "Time Trial", "Grand Prix champion". */
  what: string;
  course: string;
  /** Formatted time, or '' (trophies). */
  time: string;
  /** e.g. "150cc", "Mirror". */
  cls: string;
  /** 1 = gold, 2 = silver, 3 = bronze (trophies). */
  place?: number;
  date: Date;
}

const W = 1080;
const H = 1350;
const OL = '#1d1240';

function img(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}
let logos: Promise<[HTMLImageElement | null, HTMLImageElement | null]> | null = null;
/** Start loading the logos early (the certificate itself must draw synchronously). */
export function preloadCertArt(): void {
  logos ??= Promise.all([img('assets/logo.webp'), img('assets/tinymana.webp')]);
}
let ready: [HTMLImageElement | null, HTMLImageElement | null] = [null, null];
preloadCertArt();
void logos!.then((l) => (ready = l));

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = OL;
  g.stroke();
}

function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, font = 'Lilita One', stroke = 0, maxW = W - 160): void {
  g.font = `${font === 'Nunito' ? '900 ' : ''}${size}px "${font}", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let sz = size;
  while (g.measureText(s).width > maxW && sz > 20) {
    sz -= 2;
    g.font = `${font === 'Nunito' ? '900 ' : ''}${sz}px "${font}", sans-serif`;
  }
  if (stroke) {
    g.lineJoin = 'round';
    g.lineWidth = stroke;
    g.strokeStyle = OL;
    g.strokeText(s, x, y);
  }
  g.fillStyle = color;
  g.fillText(s, x, y);
}

/** Draw a certificate. `portrait` is a square picture of the player's capybara (may be null). */
export function drawCertificate(info: CertInfo, portrait: HTMLCanvasElement | null): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const gold = '#ffc928';
  const accent = info.kind === 'wr' ? '#ff4fa3' : info.kind === 'pb' ? '#2fc4b2' : ['#ffc928', '#ffc928', '#c8d0dc', '#e09a5a'][info.place ?? 1];

  // Sky backdrop with confetti.
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#5a3db0');
  sky.addColorStop(0.55, '#3fa9f5');
  sky.addColorStop(1, '#8fd3ff');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const cols = ['#ff4fa3', '#ffd23f', '#2fc4b2', '#ffffff', '#ff8a3d', '#9b7bff'];
  for (let i = 0; i < 140; i++) {
    const x = (i * 397) % W;
    const y = (i * 263 + (i % 7) * 91) % H;
    g.save();
    g.translate(x, y);
    g.rotate(i);
    g.fillStyle = cols[i % cols.length];
    g.fillRect(-9, -4, 18, 8);
    g.restore();
  }

  // The paper: cream card, thick outline, gold inner border with corner stars.
  const px = 60, py = 150, pw = W - 120, ph = H - 210;
  g.fillStyle = OL;
  g.beginPath();
  g.roundRect(px, py + 14, pw, ph, 46);
  g.fill();
  g.fillStyle = '#fff6e2';
  g.beginPath();
  g.roundRect(px, py, pw, ph, 46);
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = OL;
  g.stroke();
  g.lineWidth = 6;
  g.strokeStyle = gold;
  g.setLineDash([22, 12]);
  g.beginPath();
  g.roundRect(px + 26, py + 26, pw - 52, ph - 52, 30);
  g.stroke();
  g.setLineDash([]);
  for (const [x, y] of [[px + 26, py + 26], [px + pw - 26, py + 26], [px + 26, py + ph - 26], [px + pw - 26, py + ph - 26]]) star(g, x, y, 26, gold);

  // Game logo at the top, over the paper's edge.
  const [logo, tm] = ready;
  if (logo) {
    const lw = 560;
    const lh = (logo.height / logo.width) * lw;
    g.drawImage(logo, (W - lw) / 2, 20, lw, lh);
  } else text(g, 'CAPY KART', W / 2, 110, 110, gold, 'Lilita One', 14);

  // Ribbon banner with the title.
  const title = info.kind === 'wr' ? 'WORLD RECORD' : info.kind === 'pb' ? 'PERSONAL BEST' : info.place === 1 ? 'CHAMPION' : 'TROPHY WINNER';
  const by = 360;
  g.fillStyle = accent;
  g.strokeStyle = OL;
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(150, by - 58);
  g.lineTo(W - 150, by - 58);
  g.lineTo(W - 110, by);
  g.lineTo(W - 150, by + 58);
  g.lineTo(150, by + 58);
  g.lineTo(110, by);
  g.closePath();
  g.fill();
  g.stroke();
  text(g, title, W / 2, by + 4, 78, '#ffffff', 'Lilita One', 12, W - 340);
  text(g, 'This certifies that', W / 2, 460, 34, '#6b4ad0', 'Nunito');

  // The capybara in a gold medallion.
  const mx = W / 2, my = 690, mr = 190;
  g.fillStyle = OL;
  g.beginPath();
  g.arc(mx, my + 10, mr + 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = gold;
  g.beginPath();
  g.arc(mx, my, mr + 26, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = OL;
  g.stroke();
  g.save();
  g.beginPath();
  g.arc(mx, my, mr, 0, Math.PI * 2);
  g.clip();
  const inner = g.createLinearGradient(0, my - mr, 0, my + mr);
  inner.addColorStop(0, '#9b7bff');
  inner.addColorStop(1, '#8fd3ff');
  g.fillStyle = inner;
  g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  if (portrait) g.drawImage(portrait, mx - mr, my - mr, mr * 2, mr * 2);
  else text(g, '🐹', mx, my, 200, '#ffffff');
  g.restore();
  g.lineWidth = 8;
  g.strokeStyle = OL;
  g.beginPath();
  g.arc(mx, my, mr, 0, Math.PI * 2);
  g.stroke();
  // A rosette with a star on the medallion.
  star(g, mx + mr * 0.78, my + mr * 0.78, 58, accent);

  // Name and achievement.
  text(g, info.name, W / 2, 960, 96, '#ffd23f', 'Lilita One', 16);
  const line = info.kind === 'trophy' ? `won the ${info.course}` : `set a ${info.kind === 'wr' ? 'world record' : 'personal best'} on ${info.course}`;
  text(g, line, W / 2, 1040, 40, OL, 'Nunito');
  if (info.time) text(g, info.time, W / 2, 1120, 104, accent, 'Lilita One', 14);
  else text(g, ['', '🥇', '🥈', '🥉'][info.place ?? 1] ?? '🏆', W / 2, 1120, 110, OL);
  const day = info.date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  text(g, `${info.what} · ${info.cls} · ${day}`, W / 2, 1196, 30, '#6b4ad0', 'Nunito');

  // Studio mark at the bottom.
  if (tm) {
    const tw = 220;
    const th = (tm.height / tm.width) * tw;
    g.globalAlpha = 0.9;
    g.drawImage(tm, (W - tw) / 2, H - 52 - th / 2, tw, th);
    g.globalAlpha = 1;
  }
  text(g, 'capykart.com', W - 170, H - 34, 28, '#ffffff', 'Nunito', 6);
  return c;
}
