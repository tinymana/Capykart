import type { Weather } from '../game/weather';
/**
 * How each course looks: sky and light, ground and water, road dressing, the tree set and the
 * landmarks. Pure data; world.ts builds it. PLACEHOLDER procedural art in a consistent palette.
 */

export type TreeKind = 'palm' | 'jungle' | 'pine' | 'snowpine' | 'bamboo' | 'cherry' | 'cactus' | 'lollipop' | 'crystal' | 'lamp' | 'cloud' | 'mushroom' | 'none';

export interface Theme {
  /** Sky gradient top → horizon. */
  sky: [string, string, string];
  fog: [string, number, number];
  night: boolean;
  hemi: [string, string, number];
  sun: [string, number];
  /** Outer ground (beach, snow, sand…) and inner ground (grass, tiles…). */
  ground: [string, string];
  /** Water around the land (coast) or none. */
  water: string | null;
  road: string;
  /** Edge line colour; on night courses it glows. */
  line: string;
  kerb: [string, string];
  shoulder: string;
  wall: string;
  fence: string;
  trees: TreeKind;
  treeDensity: number;
  landmarks: string[];
}

const T = (t: Theme) => t;

export const THEMES: Record<string, Theme> = {
  coconut: T({ sky: ['#3fa9f5', '#8fd3ff', '#e6f8ff'], fog: ['#d4f1ff', 240, 1100], night: false, hemi: ['#cdeeff', '#e8d3a0', 1.25], sun: ['#fff1d6', 2.4], ground: ['#f2d89a', '#74c95a'], water: '#14b3d6', road: '#ffffff', line: '#fff8e6', kerb: ['#ff4b3e', '#fff8ec'], shoulder: '#f6e1ad', wall: '#b98a5a', fence: '#e0b56a', trees: 'palm', treeDensity: 1, landmarks: ['coconut'] }),
  jungle: T({ sky: ['#4aa3d8', '#a6dcc8', '#e8f7e0'], fog: ['#cfe8d4', 140, 700], night: false, hemi: ['#d8f0d0', '#4a7a3a', 1.2], sun: ['#fff0c8', 2.0], ground: ['#5e8f3a', '#4c7a2e'], water: null, road: '#d8c8a8', line: '#fff1c8', kerb: ['#e0a040', '#fff3d6'], shoulder: '#8a6a3e', wall: '#6b4a2a', fence: '#8a6a3e', trees: 'jungle', treeDensity: 1.6, landmarks: ['temple', 'river'] }),
  harbor: T({ sky: ['#3fa9f5', '#9fdcff', '#f0fbff'], fog: ['#d8f2ff', 260, 1200], night: false, hemi: ['#d0eeff', '#e8d3a0', 1.25], sun: ['#fff4dc', 2.3], ground: ['#efd69a', '#86cf63'], water: '#1aa7d0', road: '#ffffff', line: '#fff8e6', kerb: ['#2a8ff0', '#ffffff'], shoulder: '#f2dcaa', wall: '#c49a6a', fence: '#e8c27a', trees: 'palm', treeDensity: 0.8, landmarks: ['lighthouse', 'boats'] }),
  watermelon: T({ sky: ['#57b8f0', '#b4e6ff', '#fff0f4'], fog: ['#ffe8ee', 220, 1000], night: false, hemi: ['#ffe8f0', '#7ed06a', 1.25], sun: ['#fff0e0', 2.3], ground: ['#f4d7a0', '#7ed06a'], water: '#2fc4d6', road: '#ffffff', line: '#ffffff', kerb: ['#ff5f7e', '#7ed06a'], shoulder: '#ffd0da', wall: '#3f9a3a', fence: '#ff8fa6', trees: 'palm', treeDensity: 0.8, landmarks: ['melons', 'falls'] }),
  onsen: T({ sky: ['#8ab8e8', '#e8d4e8', '#fff0e6'], fog: ['#f2e6ea', 160, 800], night: false, hemi: ['#ffeef4', '#8a9a7a', 1.2], sun: ['#ffe8d0', 2.0], ground: ['#b8c4a0', '#86b46a'], water: null, road: '#e8e0e8', line: '#ffffff', kerb: ['#e8473c', '#ffffff'], shoulder: '#c8bca0', wall: '#7a6a5a', fence: '#c0392b', trees: 'cherry', treeDensity: 1, landmarks: ['onsen', 'torii', 'steam'] }),
  snow: T({ sky: ['#8ab8e8', '#cfe4f8', '#f4f8ff'], fog: ['#eef4fc', 140, 700], night: false, hemi: ['#ffffff', '#c8d8e8', 1.4], sun: ['#ffffff', 1.9], ground: ['#f4f8ff', '#e8f0fa'], water: null, road: '#c8ccd8', line: '#ffffff', kerb: ['#e8473c', '#ffffff'], shoulder: '#ffffff', wall: '#a08068', fence: '#8a5a32', trees: 'snowpine', treeDensity: 1.4, landmarks: ['chalets', 'snowmen', 'snowfall'] }),
  bamboo: T({ sky: ['#6ab8e0', '#c8ead8', '#f4fbf0'], fog: ['#e0f0e4', 140, 700], night: false, hemi: ['#e8f8e8', '#5a8a4a', 1.2], sun: ['#fff4d8', 2.0], ground: ['#a8c88a', '#7cb85a'], water: null, road: '#d8d4c8', line: '#fff6e0', kerb: ['#2b2633', '#e8e0c8'], shoulder: '#c8b890', wall: '#6b5a3a', fence: '#9fcf6a', trees: 'bamboo', treeDensity: 1.2, landmarks: ['pagoda', 'pond'] }),
  river: T({ sky: ['#3fa9f5', '#9fdcff', '#eefbff'], fog: ['#dff3ff', 220, 1100], night: false, hemi: ['#d8f2ff', '#6a9a4a', 1.25], sun: ['#fff2d8', 2.3], ground: ['#9acf72', '#7ec45a'], water: null, road: '#ffffff', line: '#fff8e6', kerb: ['#ff9a1f', '#ffffff'], shoulder: '#d8c89a', wall: '#8a6a4a', fence: '#c49a5a', trees: 'jungle', treeDensity: 0.9, landmarks: ['river', 'tubes'] }),
  tokyo: T({ sky: ['#0b0a2a', '#2a1a5a', '#6a2a7a'], fog: ['#2a1a4a', 120, 700], night: true, hemi: ['#6a6aff', '#2a1a3a', 0.7], sun: ['#b0a0ff', 0.8], ground: ['#2a2a38', '#34344a'], water: null, road: '#7a7a90', line: '#ff4fd8', kerb: ['#59c8ff', '#1d1240'], shoulder: '#3a3a4a', wall: '#2a2a3a', fence: '#59c8ff', trees: 'lamp', treeDensity: 0.7, landmarks: ['towers', 'neon'] }),
  city: T({ sky: ['#4aa8f0', '#a8d8ff', '#f0f8ff'], fog: ['#e0eefa', 200, 1000], night: false, hemi: ['#e0f0ff', '#8a8a8a', 1.3], sun: ['#fff4e0', 2.2], ground: ['#a0a4aa', '#7cc45a'], water: null, road: '#ffffff', line: '#ffd23f', kerb: ['#ffd23f', '#2b2633'], shoulder: '#b8bcc4', wall: '#8a8e96', fence: '#c0c6cf', trees: 'jungle', treeDensity: 0.6, landmarks: ['towers', 'billboards'] }),
  disco: T({ sky: ['#120a28', '#3a0a4a', '#7a1a6a'], fog: ['#2a0a3a', 110, 650], night: true, hemi: ['#ff6ad8', '#2a0a3a', 0.7], sun: ['#ffa0ff', 0.8], ground: ['#1d1240', '#2c1a6a'], water: null, road: '#6a5a8a', line: '#59c8ff', kerb: ['#ff4fd8', '#ffd23f'], shoulder: '#2c1a5a', wall: '#1d1240', fence: '#ff4fd8', trees: 'lamp', treeDensity: 0.6, landmarks: ['discoball', 'dancefloor', 'beams'] }),
  market: T({ sky: ['#0e1430', '#2a2a5a', '#5a3a6a'], fog: ['#2a2440', 100, 600], night: true, hemi: ['#ffb070', '#2a1a2a', 0.8], sun: ['#ffc890', 0.8], ground: ['#3a3040', '#4a3a3a'], water: null, road: '#8a7a80', line: '#ffb347', kerb: ['#e8473c', '#ffd23f'], shoulder: '#4a3a3a', wall: '#3a2a2a', fence: '#c0392b', trees: 'lamp', treeDensity: 0.9, landmarks: ['stalls', 'lanterns'] }),
  volcano: T({ sky: ['#3a1a1a', '#a83a1a', '#ffb070'], fog: ['#8a4a3a', 140, 700], night: false, hemi: ['#ffb090', '#3a1a1a', 1.0], sun: ['#ffb080', 2.0], ground: ['#3a2a2a', '#4a3030'], water: null, road: '#6a5a5a', line: '#ffb347', kerb: ['#ff6a2a', '#2b2633'], shoulder: '#5a3a30', wall: '#2a1a1a', fence: '#ff6a2a', trees: 'none', treeDensity: 0, landmarks: ['bigvolcano', 'lava', 'rocks'] }),
  carnival: T({ sky: ['#ff9ad0', '#ffd8a8', '#fff4dc'], fog: ['#ffe8e0', 200, 1000], night: false, hemi: ['#fff0f4', '#ffb0c8', 1.3], sun: ['#fff0e0', 2.2], ground: ['#ffe0b0', '#8ad86a'], water: null, road: '#ffffff', line: '#ffffff', kerb: ['#ff4f6d', '#ffffff'], shoulder: '#ffd0a0', wall: '#c06a8a', fence: '#ffd23f', trees: 'lollipop', treeDensity: 1, landmarks: ['ferris', 'bigtop', 'balloons'] }),
  kitchen: T({ sky: ['#fff4e0', '#ffe8c8', '#fff8f0'], fog: ['#fff2e0', 180, 800], night: false, hemi: ['#fffaf0', '#c8a88a', 1.4], sun: ['#fff8e8', 1.8], ground: ['#f0e0c8', '#e8d4b8'], water: null, road: '#b8c8d8', line: '#ffffff', kerb: ['#2a8ff0', '#ffffff'], shoulder: '#e8d0b0', wall: '#c8a07a', fence: '#ff6a2a', trees: 'none', treeDensity: 0, landmarks: ['floortiles', 'giantprops'] }),
  rainbow: T({ sky: ['#4a3ab0', '#b08ae8', '#ffd0f0'], fog: ['#e8d8ff', 200, 1100], night: false, hemi: ['#f0e8ff', '#7ac8e8', 1.3], sun: ['#fff0ff', 2.0], ground: ['#a8e0f0', '#9ae0a0'], water: '#4ac8f0', road: '#ffffff', line: '#ffffff', kerb: ['#ff4f6d', '#59c8ff'], shoulder: '#e8f0ff', wall: '#8a7ad0', fence: '#ffd23f', trees: 'cloud', treeDensity: 0.7, landmarks: ['rainbows', 'river'] }),
  crystal: T({ sky: ['#0a0618', '#1d1240', '#3a1a6a'], fog: ['#1d1240', 90, 520], night: true, hemi: ['#b98bff', '#120a28', 0.9], sun: ['#c8a8ff', 0.9], ground: ['#2a1a4a', '#3a2a5a'], water: null, road: '#7a6a9a', line: '#7fe9ff', kerb: ['#b98bff', '#1d1240'], shoulder: '#3a2a5a', wall: '#2a1a4a', fence: '#7fe9ff', trees: 'crystal', treeDensity: 1.2, landmarks: ['bigcrystal', 'cave'] }),
  desert: T({ sky: ['#4a90d8', '#ffc890', '#fff0d0'], fog: ['#ffe4c0', 220, 1100], night: false, hemi: ['#fff0d8', '#e0b070', 1.3], sun: ['#fff0c8', 2.5], ground: ['#e8c080', '#dcb070'], water: null, road: '#ffffff', line: '#fff0d0', kerb: ['#e8473c', '#fff0d0'], shoulder: '#e0b878', wall: '#b08050', fence: '#c08a4a', trees: 'cactus', treeDensity: 0.7, landmarks: ['pyramids', 'mesas'] }),
  clouds: T({ sky: ['#5aa8f8', '#b8e0ff', '#ffffff'], fog: ['#ffffff', 180, 900], night: false, hemi: ['#ffffff', '#c8e0ff', 1.5], sun: ['#fff8e8', 2.0], ground: ['#ffffff', '#f4f8ff'], water: null, road: '#ffd8f0', line: '#ffffff', kerb: ['#59c8ff', '#ffffff'], shoulder: '#ffffff', wall: '#e0e8ff', fence: '#ffd23f', trees: 'cloud', treeDensity: 1.2, landmarks: ['islands', 'airballoons'] }),
  castle: T({ sky: ['#4aa0e8', '#a8d8ff', '#f0f8ff'], fog: ['#e0f0ff', 220, 1100], night: false, hemi: ['#e8f4ff', '#6aa04a', 1.25], sun: ['#fff4dc', 2.3], ground: ['#86c860', '#78bc54'], water: null, road: '#d8d0c0', line: '#ffffff', kerb: ['#7a4be0', '#ffd23f'], shoulder: '#b8a888', wall: '#8a8478', fence: '#7a4be0', trees: 'pine', treeDensity: 1, landmarks: ['castle', 'moat', 'flags'] }),
};

export function themeOf(id: string): Theme {
  return THEMES[id] ?? THEMES.coconut;
}

/** A theme re-lit for the weather (see src/game/weather.ts). Ground and scenery colours stay. */
export function weatherTheme(t: Theme, wx: Weather | 'snow'): Theme {
  const near = (k: number) => Math.round(t.fog[1] * k);
  const far = (k: number) => Math.round(t.fog[2] * k);
  switch (wx) {
    case 'sunset':
      return { ...t, sky: ['#3a2f7a', '#ff7a5a', '#ffd38a'], fog: ['#f2a07c', near(0.9), far(0.9)], hemi: ['#ffd0b0', t.hemi[1], t.hemi[2] * 0.85], sun: ['#ffae6a', t.sun[1] * 0.9] };
    case 'night':
      return { ...t, night: true, sky: ['#04061a', '#0c1840', '#24306a'], fog: ['#0e1530', near(0.6), far(0.7)], hemi: ['#8aa0f0', '#1a1a30', 0.8], sun: ['#a8baff', 0.75], line: t.line === '#ffffff' || t.line === '#fff8e6' ? '#ffe28a' : t.line };
    case 'rain':
      return t.night
        ? { ...t, fog: [t.fog[0], near(0.6), far(0.6)] }
        : { ...t, sky: ['#4c5866', '#7d8a98', '#aab4be'], fog: ['#8e9aa6', near(0.5), far(0.55)], hemi: ['#c8d2dc', '#4a5050', t.hemi[2] * 0.85], sun: ['#dfe6ee', t.sun[1] * 0.45] };
    case 'snow':
      return { ...t, sky: ['#9aa8b8', '#c8d2dc', '#e8eef4'], fog: ['#dde4ec', near(0.5), far(0.55)], sun: ['#ffffff', t.sun[1] * 0.6] };
    default:
      return t;
  }
}
