/**
 * The practice lap (tutorial): a gentle two-lap race on Coconut Coast at 50cc with a coach
 * bubble that teaches one thing at a time and moves on once you've done it.
 */

export type Controls = 'touch' | 'keys' | 'pad';

export interface TutorStep {
  id: string;
  title: string;
  text: Record<Controls, string>;
  /** Touch button to make pulse. */
  btn?: 'gas' | 'drift' | 'item';
}

export const TUTOR_STEPS: TutorStep[] = [
  {
    id: 'go',
    title: 'Let’s drive!',
    text: { touch: 'Hold GAS to go (or turn on auto-gas in Options).', keys: 'Hold ↑ or W to go.', pad: 'Hold A to go.' },
    btn: 'gas',
  },
  {
    id: 'steer',
    title: 'Steering',
    text: { touch: 'Use the arrows on the left to steer.', keys: 'Steer with ← → or A / D.', pad: 'Steer with the left stick.' },
  },
  {
    id: 'drift',
    title: 'Drifting',
    text: { touch: 'In a corner, hold DRIFT and steer to slide round it.', keys: 'In a corner, hold Space and steer to slide round it.', pad: 'In a corner, hold RB and steer to slide round it.' },
    btn: 'drift',
  },
  {
    id: 'turbo',
    title: 'Mini-turbo',
    text: { touch: 'Keep drifting until sparks fly, then let go of DRIFT for a boost!', keys: 'Keep drifting until sparks fly, then let go of Space for a boost!', pad: 'Keep drifting until sparks fly, then let go of RB for a boost!' },
    btn: 'drift',
  },
  {
    id: 'box',
    title: 'Item boxes',
    text: { touch: 'Drive through a glowing ? box to grab an item.', keys: 'Drive through a glowing ? box to grab an item.', pad: 'Drive through a glowing ? box to grab an item.' },
  },
  {
    id: 'item',
    title: 'Use it!',
    text: { touch: 'Tap ITEM to use it. Hold BRAKE as you tap to throw it behind you!', keys: 'Press E to use it. Hold ↓ as you press to throw it behind you!', pad: 'Press LB or X to use it. Hold the stick down to throw it behind you!' },
    btn: 'item',
  },
  {
    id: 'finish',
    title: 'You’ve got it!',
    text: {
      touch: 'Now finish the race. Fall off the track and a pelican will fly you back.',
      keys: 'Now finish the race. Fall off the track and a pelican will fly you back.',
      pad: 'Now finish the race. Fall off the track and a pelican will fly you back.',
    },
  },
];

/** What the coach watches each frame. */
export interface TutorInput {
  speed: number;
  steer: number;
  drifting: boolean;
  /** A mini-turbo fired this frame. */
  boosted: boolean;
  /** Got an item this frame. */
  gotItem: boolean;
  /** Holding an item now. */
  hasItem: boolean;
  /** Items used so far this race. */
  used: number;
}

export class Tutor {
  i = 0;
  private hold = 0;
  private usedAt = 0;
  /** Seconds on the current step (the coach waits a moment before ticking a step off). */
  t = 0;

  get step(): TutorStep {
    return TUTOR_STEPS[this.i];
  }
  get done(): boolean {
    return this.i >= TUTOR_STEPS.length - 1;
  }

  /** Returns true when the step changed. */
  update(dt: number, s: TutorInput): boolean {
    if (this.done) return false;
    this.t += dt;
    let ok = false;
    switch (this.step.id) {
      case 'go':
        ok = s.speed > 10;
        break;
      case 'steer':
        this.hold += Math.abs(s.steer) > 0.35 ? dt : 0;
        ok = this.hold > 1;
        break;
      case 'drift':
        this.hold += s.drifting ? dt : 0;
        ok = this.hold > 0.7;
        break;
      case 'turbo':
        ok = s.boosted;
        break;
      case 'box':
        // Items might already be in hand from earlier: that counts too.
        ok = s.gotItem || s.hasItem;
        if (ok) this.usedAt = s.used;
        break;
      case 'item':
        ok = s.used > this.usedAt;
        break;
    }
    if (!ok || this.t < 1.2) return false;
    this.i++;
    this.t = 0;
    this.hold = 0;
    return true;
  }
}

/** One-off reward for finishing the practice lap. */
export const TUTORIAL_COINS = 150;
