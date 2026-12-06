import type { KartInput } from '../game/kart';

export type Act = 'left' | 'right' | 'drift' | 'brake' | 'gas';

/** Keyboard, multi-touch buttons and gamepads, merged into one KartInput. */
export class Input {
  private keys = new Set<string>();
  private pointers = new Map<number, Act>();
  autoAccel = false;
  usingTouch = false;
  /** Edge-triggered menu/system presses from any device. */
  private pressed: string[] = [];
  private padPrev: boolean[] = [];

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return; // typing a name or room code
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.push(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.keys.clear();
      this.pointers.clear();
    });
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') this.usingTouch = true;
    }, { capture: true });
  }

  /** Wire up the on-screen buttons (elements with data-act inside root). */
  bindTouch(root: HTMLElement): void {
    const actAt = (x: number, y: number): Act | null => {
      const el = document.elementFromPoint(x, y) as HTMLElement | null;
      const btn = el?.closest('[data-act]') as HTMLElement | null;
      return btn && root.contains(btn) ? (btn.dataset.act as Act) : null;
    };
    const paint = () => {
      const on = new Set(this.pointers.values());
      root.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => b.classList.toggle('on', on.has(b.dataset.act as Act)));
    };
    root.addEventListener('pointerdown', (e) => {
      const a = actAt(e.clientX, e.clientY);
      if (!a) return;
      e.preventDefault();
      root.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, a);
      paint();
    });
    root.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const a = actAt(e.clientX, e.clientY);
      const cur = this.pointers.get(e.pointerId);
      // Slide between the two steering buttons without lifting.
      if (a && a !== cur && (a === 'left' || a === 'right') && (cur === 'left' || cur === 'right')) {
        this.pointers.set(e.pointerId, a);
        paint();
      }
    });
    const end = (e: PointerEvent) => {
      if (this.pointers.delete(e.pointerId)) paint();
    };
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private pad(): Gamepad | null {
    const pads = navigator.getGamepads?.() ?? [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  /** Call once per frame: returns system presses since last call (keys and pad buttons). */
  takePresses(): string[] {
    const p = this.pad();
    if (p) {
      const map: [number, string][] = [[0, 'PadA'], [1, 'PadB'], [9, 'PadStart'], [12, 'PadUp'], [13, 'PadDown'], [3, 'PadY']];
      for (const [i, name] of map) {
        const down = !!p.buttons[i]?.pressed;
        if (down && !this.padPrev[i]) this.pressed.push(name);
        this.padPrev[i] = down;
      }
      const ay = p.axes[1] ?? 0;
      const up = ay < -0.6;
      const dn = ay > 0.6;
      if (up && !this.padPrev[100]) this.pressed.push('PadUp');
      if (dn && !this.padPrev[101]) this.pressed.push('PadDown');
      this.padPrev[100] = up;
      this.padPrev[101] = dn;
    }
    const out = this.pressed;
    this.pressed = [];
    return out;
  }

  read(): KartInput {
    const k = this.keys;
    const t = new Set(this.pointers.values());
    let steer = 0;
    if (k.has('ArrowLeft') || k.has('KeyA') || t.has('left')) steer -= 1;
    if (k.has('ArrowRight') || k.has('KeyD') || t.has('right')) steer += 1;
    let throttle = k.has('ArrowUp') || k.has('KeyW') || t.has('gas') ? 1 : 0;
    let brake = k.has('ArrowDown') || k.has('KeyS') || t.has('brake') ? 1 : 0;
    let drift = k.has('Space') || k.has('ShiftLeft') || k.has('ShiftRight') || t.has('drift');
    const p = this.pad();
    if (p) {
      const ax = p.axes[0] ?? 0;
      if (Math.abs(ax) > 0.15) steer += (ax - Math.sign(ax) * 0.15) / 0.85;
      if (p.buttons[14]?.pressed) steer -= 1;
      if (p.buttons[15]?.pressed) steer += 1;
      throttle = Math.max(throttle, p.buttons[0]?.pressed ? 1 : 0, p.buttons[7]?.value ?? 0);
      brake = Math.max(brake, p.buttons[1]?.pressed ? 1 : 0, p.buttons[6]?.value ?? 0);
      drift = drift || !!(p.buttons[5]?.pressed || p.buttons[4]?.pressed || p.buttons[2]?.pressed);
    }
    if (this.autoAccel && brake < 0.5) throttle = 1;
    return { steer: Math.max(-1, Math.min(1, steer)), throttle, brake, drift };
  }
}
