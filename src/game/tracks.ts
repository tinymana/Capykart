/**
 * Data-driven track definitions. A track is a closed loop of control points; the road is a
 * centripetal Catmull-Rom spline through them. Everything else (checkpoints, AI line, collision
 * edges, scenery placement) is derived from the spline, so editing a track means editing this data.
 *
 * Coordinates are metres. +x is east, +z is south (three.js convention), y is up.
 * Control-point indices are used to tag features (bridge spans, the jump ramp, scenery anchors).
 */

export interface ControlPoint {
  x: number;
  z: number;
  /** Road height. */
  y: number;
  /** Road width (kerb to kerb). */
  w: number;
}

export interface TrackDef {
  id: string;
  name: string;
  cup: string;
  /** Look and scenery set (see src/render/themes.ts). */
  theme: string;
  /** One line for the course picker. */
  blurb: string;
  laps: number;
  points: ControlPoint[];
  /** Control-index ranges [from, to] where the road is a wooden bridge with railings. */
  bridges: [number, number][];
  /** Control index of each jump-ramp crest (for signage and tests). */
  ramps: number[];
  /** Width of the drivable sand shoulder outside each kerb before the barrier. */
  shoulder: number;
  /** Coconut Coast's hand-placed scenery; generated courses place theirs from the theme. */
  scenery?: {
    /** Lagoon under the bridge, fed by the waterfall. */
    lagoon: { x: number; z: number; r: number };
    waterfall: { x: number; z: number; top: number; width: number };
    /** Beach huts on stilts. */
    huts: { x: number; z: number; rot: number }[];
    /** The ocean begins south of this z. */
    oceanZ: number;
  };
  /** A Balloon Battle arena (wide ring, no laps). */
  arena?: boolean;
  /** Mirror mode: this is a left-right flipped copy. */
  mirror?: boolean;
}

export const COCONUT_COAST: TrackDef = {
  id: 'coconut-coast',
  name: 'Coconut Coast',
  cup: 'Tropical Cup',
  theme: 'coconut',
  blurb: 'Beach straight, waterfall bridge and a big jump',
  laps: 3,
  points: [
    { x: 0, z: -50, y: 0, w: 16 }, // 0 start / finish, beach straight heading east
    { x: 87.5, z: -57.5, y: 0, w: 16 },
    { x: 175, z: -52.5, y: 0, w: 15 },
    { x: 240, z: -22.5, y: 0.5, w: 14 },
    { x: 265, z: 35, y: 1.5, w: 14 },
    { x: 247.5, z: 92.5, y: 3.5, w: 14 },
    { x: 200, z: 130, y: 6, w: 13 },
    { x: 140, z: 142.5, y: 8, w: 13 },
    { x: 80, z: 132.5, y: 8.5, w: 12 }, // 8 bridge over the lagoon
    { x: 17.5, z: 125, y: 8.5, w: 12 }, // 9
    { x: -45, z: 135, y: 7.5, w: 13 },
    { x: -107.5, z: 120, y: 5.5, w: 14 },
    { x: -147.5, z: 77.5, y: 3, w: 15 },
    { x: -140, z: 30, y: 1.5, w: 15 },
    { x: -112.5, z: 7.5, y: 5, w: 15 }, // 14 jump ramp crest
    { x: -85, z: -10, y: 0, w: 15 },
    { x: -47.5, z: -37.5, y: 0, w: 16 },
  ],
  bridges: [[7.75, 9.35]],
  ramps: [14],
  shoulder: 6,
  scenery: {
    lagoon: { x: 49, z: 150, r: 36 },
    waterfall: { x: 50, z: 188, top: 22, width: 16 },
    huts: [
      { x: 37.5, z: -97.5, rot: 0.1 },
      { x: 77.5, z: -102.5, rot: -0.15 },
      { x: 120, z: -100, rot: 0.05 },
      { x: 187.5, z: -92.5, rot: -0.3 },
    ],
    oceanZ: -80,
  },
};

