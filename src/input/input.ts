import type { KartInput } from '../game/kart';

export type Act = 'left' | 'right' | 'drift' | 'brake' | 'gas' | 'item' | 'chill';
export type SteerMode = 'buttons' | 'wheel' | 'tilt';

/** Tilt dead zone and full-lock angle, in degrees either side of centre. */
export const TILT_DEAD = 2.5;
export const TILT_FULL = 22;

/**
 * How far the screen is rolled, like a steering wheel, in degrees (right = positive), from the
 * orientation sensor's beta/gamma and the screen's rotation (0, 90, 180, 270 / -90).
 *
 * It's the angle between gravity and the screen's own up-down axis, measured across the screen,
 * so it works whether the phone is held upright like a wheel or flat in the lap, and it doesn't
 * jump when the phone passes vertical. (Raw beta does: there the sensor's angles flip by 180°,
 * which made tilt steering lurch or reverse when the phone was held upright in landscape.)
 */
export function tiltAngle(beta: number, gamma: number, screenAngle: number): number {
  const b = (beta * Math.PI) / 180;
  const g = (gamma * Math.PI) / 180;
  const t = (((screenAngle % 360) + 360) % 360) * (Math.PI / 180);
  // Gravity in the device's own axes (x right, y up, z out of the screen; portrait).
  const dx = Math.cos(b) * Math.sin(g);
  const dy = -Math.sin(b);
  // The screen's right-hand direction in device axes, once the picture is rotated.
  const across = dx * Math.cos(t) - dy * Math.sin(t);
  return (Math.asin(Math.max(-1, Math.min(1, across))) * 180) / Math.PI;
}

/** Steering (-1..1) for a tilt angle away from centre. */
export function tiltSteer(deg: number): number {
  const a = Math.abs(deg);
  if (a < TILT_DEAD) return 0;
  return Math.sign(deg) * Math.min(1, (a - TILT_DEAD) / (TILT_FULL - TILT_DEAD));
}

/** Keyboard, multi-touch buttons and gamepads, merged into one KartInput. */
export class Input {
  private keys = new Set<string>();
  private pointers = new Map<number, Act>();
  autoAccel = false;
  usingTouch = false;
  steerMode: SteerMode = 'buttons';
  private wheel = 0;
  private tilt = 0;
  private tiltRaw = 0;
  private tiltCenter = 0;
  private tiltOn = false;
  /** Short taps are held for a moment so the 30 Hz network sampling never misses them. */
  private itemUntil = 0;
  private chillUntil = 0;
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

  /** Drag-to-steer wheel: horizontal distance from where the thumb landed sets the lock. */
  bindWheel(zone: HTMLElement, wheel: HTMLElement): void {
    let id = -1;
    let x0 = 0;
    const set = (v: number) => {
      this.wheel = v;
      wheel.style.transform = `rotate(${v * 100}deg)`;
    };
    zone.addEventListener('pointerdown', (e) => {
      if (id !== -1) return;
      e.preventDefault();
      id = e.pointerId;
      x0 = e.clientX;
      zone.setPointerCapture?.(e.pointerId);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const range = Math.max(50, zone.clientWidth * 0.32);
      const dx = (e.clientX - x0) / range;
      set(Math.max(-1, Math.min(1, Math.abs(dx) < 0.06 ? 0 : dx)));
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      set(0);
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }

  /**
   * Tilt steering from the device's orientation sensor. iOS only allows it after the player
   * agrees, from inside a tap, so call this from a click handler. Resolves false if unavailable.
   */
  async enableTilt(): Promise<boolean> {
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    if (!DOE) return false;
    try {
      if (typeof DOE.requestPermission === 'function' && (await DOE.requestPermission()) !== 'granted') return false;
    } catch {
      return false;
    }
    if (!this.tiltOn) {
      this.tiltOn = true;
      addEventListener('deviceorientation', (e) => {
        if (e.beta == null || e.gamma == null) return;
        const angle = Number(screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0);
        const raw = tiltAngle(e.beta, e.gamma, angle);
        this.tiltRaw = raw;
      });
    }
    return true;
  }

  /** Treat the way the phone is held right now as straight ahead. */
  centerTilt(): void {
    // Held at an odd angle when the race starts (still tapping, say)? Then just use level.
    this.tiltCenter = Math.abs(this.tiltRaw) < 15 ? this.tiltRaw : 0;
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
      const map: [number, string][] = [[0, 'PadA'], [1, 'PadB'], [9, 'PadStart'], [12, 'PadUp'], [13, 'PadDown'], [8, 'PadSelect']];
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
    if (this.steerMode === 'wheel') steer += this.wheel;
    if (this.steerMode === 'tilt') {
      // Smoothed once a frame (not per sensor event, which some phones only send on change),
      // so the jitter goes but the wheel always settles where the phone is held.
      this.tilt += (tiltSteer(this.tiltRaw - this.tiltCenter) - this.tilt) * 0.4;
      steer += this.tilt;
    }
    let throttle = k.has('ArrowUp') || k.has('KeyW') || t.has('gas') ? 1 : 0;
    let brake = k.has('ArrowDown') || k.has('KeyS') || t.has('brake') ? 1 : 0;
    let drift = k.has('Space') || k.has('ShiftLeft') || k.has('ShiftRight') || t.has('drift');
    let item = k.has('KeyE') || k.has('KeyX') || t.has('item');
    let chill = k.has('KeyQ') || k.has('KeyC') || t.has('chill');
    let back = brake > 0.5;
    const p = this.pad();
    if (p) {
      const ax = p.axes[0] ?? 0;
      if (Math.abs(ax) > 0.15) steer += (ax - Math.sign(ax) * 0.15) / 0.85;
      if (p.buttons[14]?.pressed) steer -= 1;
      if (p.buttons[15]?.pressed) steer += 1;
      throttle = Math.max(throttle, p.buttons[0]?.pressed ? 1 : 0, p.buttons[7]?.value ?? 0);
      brake = Math.max(brake, p.buttons[1]?.pressed ? 1 : 0, p.buttons[6]?.value ?? 0);
      drift = drift || !!p.buttons[5]?.pressed;
      item = item || !!(p.buttons[4]?.pressed || p.buttons[2]?.pressed);
      chill = chill || !!p.buttons[3]?.pressed;
      // Stick or d-pad down aims items backwards without braking.
      back = back || brake > 0.5 || (p.axes[1] ?? 0) > 0.6 || !!p.buttons[13]?.pressed;
    }
    const now = performance.now();
    if (item) this.itemUntil = now + 120;
    if (chill) this.chillUntil = now + 120;
    item = now < this.itemUntil;
    chill = now < this.chillUntil;
    if (this.autoAccel && brake < 0.5) throttle = 1;
    return { steer: Math.max(-1, Math.min(1, steer)), throttle, brake, drift, item, chill, back };
  }
}
