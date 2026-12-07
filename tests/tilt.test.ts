import { describe, expect, it } from 'vitest';
import { tiltAngle, tiltSteer, TILT_FULL } from '../src/input/input';

type V = [number, number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];

/**
 * What a browser reports (beta, gamma) for a phone held a certain way, using the W3C
 * convention (beta in [-180, 180), gamma in [-90, 90)) — including the 180° flip near vertical.
 * Earth axes: x east, y north, z up; the player faces north.
 * recline: degrees the screen leans back from vertical (negative = leaning forward).
 * roll: steering-wheel turn, clockwise as the player sees it (right turn) is positive.
 */
function sensor(screenAngle: number, recline: number, roll: number): { beta: number; gamma: number } {
  const p = rad(recline);
  const q = rad(roll);
  let up: V = [0, Math.sin(p), Math.cos(p)];
  let right: V = [1, 0, 0];
  const normal: V = [0, -Math.cos(p), Math.sin(p)];
  [right, up] = [add(mul(right, Math.cos(q)), up, -Math.sin(q)), add(mul(up, Math.cos(q)), right, Math.sin(q))];
  // Device axes (portrait-natural) from the screen axes for this screen rotation.
  const t = rad(screenAngle);
  // screen right = x cos t - y sin t ; screen up = x sin t + y cos t  (device x, y)
  const x = add(mul(right, Math.cos(t)), up, Math.sin(t));
  const y = add(mul(right, -Math.sin(t)), up, Math.cos(t));
  const z = normal;
  // R = [x y z] (columns); third row = z components.
  const R20 = x[2], R21 = y[2], R22 = z[2];
  const cb = (R22 < 0 ? -1 : 1) * Math.hypot(R20, R22);
  return { beta: deg(Math.atan2(R21, cb)), gamma: deg(Math.atan2(-R20 / cb, R22 / cb)) };
}

describe('tilt steering', () => {
  for (const screen of [90, 270, -90, 0]) {
    it(`screen at ${screen}°: turning right steers right, at any recline, through the vertical flip`, () => {
      for (const recline of [-25, -8, -1, 0.5, 1, 8, 30, 55]) {
        for (const roll of [-20, -6, 0, 6, 20]) {
          const s = sensor(screen, recline, roll);
          const want = deg(Math.asin(Math.sin(rad(roll)) * Math.cos(rad(recline))));
          expect(tiltAngle(s.beta, s.gamma, screen), `recline ${recline} roll ${roll} (beta ${s.beta.toFixed(1)}, gamma ${s.gamma.toFixed(1)})`).toBeCloseTo(want, 3);
        }
      }
    });
  }

  it('the sensor really does flip near vertical (what broke the old raw-beta steering)', () => {
    const a = sensor(90, -2, 10);
    const b = sensor(90, 2, 10);
    expect(Math.abs(a.beta - b.beta)).toBeGreaterThan(150);
    expect(tiltAngle(a.beta, a.gamma, 90)).toBeCloseTo(tiltAngle(b.beta, b.gamma, 90), 0);
  });

  it('has a small dead zone, then ramps to full lock', () => {
    expect(tiltSteer(1)).toBe(0);
    expect(tiltSteer(-1)).toBe(0);
    expect(tiltSteer(10)).toBeGreaterThan(0.3);
    expect(tiltSteer(-10)).toBeLessThan(-0.3);
    expect(tiltSteer(TILT_FULL)).toBe(1);
    expect(tiltSteer(-60)).toBe(-1);
  });
});
