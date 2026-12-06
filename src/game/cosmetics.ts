import { CHARACTER_BY_ID, SPECIES_IDS, speciesKey, type Species } from './characters';
import { isRude } from './clean';
/**
 * Everything a player can customise: the capybara (appearance, accessories, clothing,
 * personality) and the kart loadout (model, paint, parts). Data only; rendering reads it,
 * the simulation reads only the kart model (for its stats).
 *
 * Every option has a stable id. Prices are in Capy Coins; 0 means owned from the start.
 * `sanitizeLook` turns anything (saved data, network input) into a valid look.
 */

export type Personality = 'chill' | 'sleepy' | 'overconfident' | 'competitive' | 'goofy' | 'fancy' | 'chaotic';

export interface CapyLook {
  /** Which friend: the capybara or an unlocked character. */
  species: Species;
  fur: string;
  pattern: 'none' | 'socks' | 'mask' | 'spots' | 'stripe';
  /** Body size, 0.9–1.15. */
  size: number;
  /** Chubbiness, 0–1. */
  chub: number;
  eyes: 'relaxed' | 'round' | 'sparkly' | 'sleepy';
  mouth: 'content' | 'grin' | 'serene' | 'smug' | 'o';
  nose: string;
  ears: 'round' | 'pointy' | 'floppy' | 'tiny';
  hat: (typeof CAPY_OPTIONS.hat)[number]['id'];
  hatColor: string;
  glasses: (typeof CAPY_OPTIONS.glasses)[number]['id'];
  neck: (typeof CAPY_OPTIONS.neck)[number]['id'];
  face: (typeof CAPY_OPTIONS.face)[number]['id'];
  back: (typeof CAPY_OPTIONS.back)[number]['id'];
  /** Fur skin: natural, or a pattern (camo, tiger, galaxy…). */
  skin: (typeof CAPY_OPTIONS.skin)[number]['id'];
  headphones: boolean;
  outfit: 'tee' | 'hawaiian' | 'racing' | 'tuxedo' | 'pajamas' | 'pirate' | 'superhero' | 'dino' | 'holiday';
  outfitColor: string;
  personality: Personality;
}

export type KartId =
  | 'chillmobile' | 'coconut' | 'hottub' | 'banana' | 'duck'
  | 'camper' | 'bigchill' | 'tater' | 'bamboo' | 'golden';

export interface KartLoadout {
  kart: KartId;
  paint: string;
  trim: string;
  livery: 'none' | 'stripe' | 'flames' | 'checker' | 'dots';
  /** Full-body wrap over the paint (camo, carbon, galaxy…). */
  wrap: (typeof KART_OPTIONS.wrap)[number]['id'];
  wheels: 'classic' | 'chunky' | 'racing' | 'wooden' | 'golden';
  spoiler: 'none' | 'wing' | 'big' | 'surfboard';
  exhaust: 'twin' | 'quad' | 'none';
  /** Underglow colour, or 'none'. */
  glow: string;
  trail: 'classic' | 'blue' | 'pink' | 'leaves' | 'bubbles' | 'rainbow';
  horn: 'beep' | 'toot' | 'quack' | 'squeak' | 'fanfare';
  plate: string;
}

/** How a racer looks. Rendering reads this; the simulation only reads `kart.kart`. */
export interface RacerLook {
  capy: CapyLook;
  kart: KartLoadout;
}

// --- Palettes (colours must come from these, so saved/remote data can't inject anything) ---
export const FUR_COLORS = ['#a8693d', '#9c6238', '#b8794a', '#8d5a33', '#c48a55', '#7a4a2a', '#b07a4a', '#d2a06a', '#6b4a35', '#a59a90'];
export const NOSE_COLORS = ['#3a2418', '#5a3424', '#2a1a12', '#8a5a44', '#c47a6a'];
export const PAINT_COLORS = [
  '#e8473c', '#ff9a1f', '#ffd23f', '#4cbf4a', '#2fc4b2', '#2a8ff0', '#7a4be0', '#ff7eb6',
  '#ffffff', '#2b2633', '#8a5a32', '#c0c6cf', '#ff5f7e', '#9be15d', '#59c8ff', '#1d1240',
];
export const GLOW_COLORS = ['none', '#59c8ff', '#ff4fd8', '#7ee06a', '#ffd23f', '#b98bff'];

export interface Option<T extends string = string> {
  id: T;
  label: string;
  price: number;
}

/**
 * Every shop price is written at its launch value and scaled here (Dec 2026 rebalance: prices ×2
 * and race pay about ⅔, so the full shop takes about three times as long; see DECISIONS).
 */
export const PRICE_SCALE = 2;
const o = <T extends string>(id: T, label: string, price = 0): Option<T> => ({ id, label, price: price * PRICE_SCALE });

export const CAPY_OPTIONS = {
  pattern: [o('none', 'Plain'), o('socks', 'Socks'), o('mask', 'Mask'), o('spots', 'Spots'), o('stripe', 'Stripe')],
  eyes: [o('relaxed', 'Relaxed'), o('round', 'Round'), o('sparkly', 'Sparkly'), o('sleepy', 'Sleepy')],
  mouth: [o('content', 'Content'), o('grin', 'Grin'), o('serene', 'Serene'), o('smug', 'Smug'), o('o', 'Ooh')],
  ears: [o('round', 'Round'), o('pointy', 'Pointy'), o('floppy', 'Floppy'), o('tiny', 'Tiny')],
  hat: [
    o('none', 'No hat'), o('cap', 'Baseball cap'), o('helmet', 'Racing helmet', 100), o('cowboy', 'Cowboy hat', 150),
    o('viking', 'Viking helmet', 200), o('straw', 'Straw hat', 80), o('flowers', 'Flower crown', 120), o('crown', 'Crown', 500), o('tophat', 'Top hat', 250),
    o('orange', 'Yuzu on head', 120), o('duckling', 'Duckling buddy', 250), o('party', 'Party hat', 60), o('propeller', 'Propeller beanie', 150),
    o('chef', 'Chef hat', 120), o('wizard', 'Wizard hat', 300), o('tricorn', 'Pirate hat', 200), o('bunny', 'Bunny ears', 150),
    o('frog', 'Frog hat', 220), o('cone', 'Traffic cone', 90), o('beanie', 'Pom-pom beanie', 80), o('halo', 'Halo', 400),
    o('unicorn', 'Unicorn horn', 350), o('antlers', 'Antlers', 200), o('mushroom', 'Mushroom cap', 180), o('grad', 'Graduation cap', 150),
    o('santa', 'Santa hat', 150), o('astronaut', 'Space helmet', 500), o('bucket', 'Bucket hat', 70), o('nest', 'Bird nest', 220),
    o('banana', 'Banana peel', 100), o('toast', 'Slice of toast', 90), o('fish', 'Fish hat', 160),
  ],
  glasses: [
    o('none', 'None'), o('shades', 'Sunglasses'), o('hearts', 'Heart glasses', 120), o('goggles', 'Goggles', 100),
    o('monocle', 'Monocle', 150), o('nerd', 'Big round glasses', 80), o('star', 'Star glasses', 140), o('threed', '3D glasses', 100),
    o('pixel', 'Pixel shades', 250), o('eyepatch', 'Eye patch', 90), o('visor', 'Cyber visor', 300),
  ],
  neck: [
    o('none', 'None'), o('chain', 'Gold chain', 300), o('bowtie', 'Bow tie', 120), o('scarf', 'Scarf', 100),
    o('lei', 'Flower lei', 120), o('medal', 'Gold medal', 250), o('bandana', 'Bandana', 80), o('pearls', 'Pearls', 300), o('bell', 'Bell collar', 150),
  ],
  face: [
    o('none', 'None'), o('mustache', 'Mustache', 100), o('curly', 'Curly mustache', 150), o('beard', 'Wizard beard', 200),
    o('clown', 'Clown nose', 80), o('blush', 'Rosy cheeks', 50), o('bubble', 'Bubble gum', 120), o('tongue', 'Silly tongue', 60), o('whiskers', 'Cat whiskers', 70),
  ],
  back: [
    o('none', 'None'), o('backpack', 'Backpack', 100), o('wings', 'Angel wings', 350), o('batwings', 'Bat wings', 300), o('butterfly', 'Butterfly wings', 280),
    o('jetpack', 'Jetpack', 450), o('shell', 'Turtle shell', 250), o('guitar', 'Guitar', 200), o('balloon', 'Balloon', 80), o('surf', 'Surfboard', 150), o('teddy', 'Teddy bear', 180),
  ],
  skin: [
    o('natural', 'Natural'), o('camo', 'Jungle camo', 200), o('desert', 'Desert camo', 200), o('snowcamo', 'Snow camo', 200),
    o('tiger', 'Tiger', 300), o('zebra', 'Zebra', 300), o('leopard', 'Leopard', 300), o('candy', 'Candy stripe', 300),
    o('pixel', 'Pixel', 250), o('rainbow', 'Rainbow', 400), o('lava', 'Lava', 450), o('galaxy', 'Galaxy', 500), o('golden', 'Solid gold', 1000),
  ],
  headphones: [o('off', 'No headphones'), o('on', 'Headphones', 150)],
  outfit: [
    o('tee', 'T-shirt'), o('hawaiian', 'Hawaiian shirt'), o('racing', 'Racing suit', 200), o('tuxedo', 'Tuxedo', 300), o('pajamas', 'Pajamas', 150),
    o('pirate', 'Pirate outfit', 250), o('superhero', 'Superhero cape', 350), o('dino', 'Dinosaur costume', 400), o('holiday', 'Holiday sweater', 200),
  ],
  personality: [
    o('chill', 'Extremely Chill'), o('sleepy', 'Sleepy'), o('overconfident', 'Overconfident'), o('competitive', 'Competitive'),
    o('goofy', 'Goofy'), o('fancy', 'Fancy'), o('chaotic', 'Chaotic'),
  ],
} as const;

export const KART_OPTIONS = {
  wrap: [
    o('none', 'Paint only'), o('camo', 'Jungle camo', 150), o('desert', 'Desert camo', 150), o('snowcamo', 'Snow camo', 150),
    o('tiger', 'Tiger', 250), o('zebra', 'Zebra', 250), o('leopard', 'Leopard', 250), o('candy', 'Candy stripe', 250),
    o('carbon', 'Carbon fibre', 200), o('pixel', 'Pixel', 200), o('rainbow', 'Rainbow', 300), o('lava', 'Lava', 350), o('galaxy', 'Galaxy', 400),
  ],
  livery: [o('none', 'Plain'), o('stripe', 'Racing stripe', 60), o('flames', 'Flames', 150), o('checker', 'Checker', 100), o('dots', 'Polka dots', 80)],
  wheels: [o('classic', 'Classic'), o('chunky', 'Chunky', 80), o('racing', 'Racing', 120), o('wooden', 'Wooden', 100), o('golden', 'Golden', 400)],
  spoiler: [o('none', 'None'), o('wing', 'Wing'), o('big', 'Big wing', 150), o('surfboard', 'Surfboard', 120)],
  exhaust: [o('twin', 'Twin'), o('quad', 'Quad', 90), o('none', 'Silent')],
  trail: [o('classic', 'Classic flame'), o('blue', 'Blue flame', 60), o('pink', 'Pink flame', 60), o('leaves', 'Leaves', 150), o('bubbles', 'Bubbles', 200), o('rainbow', 'Rainbow', 250)],
  horn: [o('beep', 'Beep'), o('toot', 'Toot', 80), o('quack', 'Quack', 100), o('squeak', 'Capy squeak', 120), o('fanfare', 'Fanfare', 200)],
} as const;

/** Underglow is one purchase; after that every colour is free. */
export const GLOW_PRICE = 150 * PRICE_SCALE;

/** Key used in Profile.owned for a priced option. */
export const ownKey = (slot: string, id: string) => `${slot}:${id}`;

export const DEFAULT_CAPY: CapyLook = {
  species: 'capybara', fur: '#a8693d', pattern: 'none', size: 1, chub: 0.4, eyes: 'relaxed', mouth: 'content', nose: '#3a2418', ears: 'round',
  hat: 'cap', hatColor: '#e8473c', glasses: 'shades', neck: 'none', face: 'none', back: 'none', skin: 'natural', headphones: false, outfit: 'hawaiian', outfitColor: '#e8473c', personality: 'chill',
};

export const DEFAULT_KART: KartLoadout = {
  kart: 'chillmobile', paint: '#e8473c', trim: '#ffffff', livery: 'none', wheels: 'classic', spoiler: 'wing', exhaust: 'twin',
  glow: 'none', trail: 'classic', horn: 'beep', plate: 'CAPY 1', wrap: 'none',
};

export const DEFAULT_LOOK: RacerLook = { capy: DEFAULT_CAPY, kart: DEFAULT_KART };

const pick = <T extends string>(v: unknown, opts: readonly { id: T }[], d: T): T => (opts.some((x) => x.id === v) ? (v as T) : d);
const color = (v: unknown, palette: string[], d: string): string => (typeof v === 'string' && palette.includes(v.toLowerCase()) ? v.toLowerCase() : d);
const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

export const KART_IDS: KartId[] = ['chillmobile', 'coconut', 'hottub', 'banana', 'duck', 'camper', 'bigchill', 'tater', 'bamboo', 'golden'];

export function cleanPlate(v: unknown): string {
  const p = String(v ?? '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 7).trim();
  return p && !isRude(p) ? p : 'CAPY';
}

/** Make any input into a valid look (unknown values fall back to defaults). */
export function sanitizeLook(v: unknown): RacerLook {
  const x = (v && typeof v === 'object' ? v : {}) as { capy?: Record<string, unknown>; kart?: Record<string, unknown> };
  const c = x.capy ?? {};
  const k = x.kart ?? {};
  const C = CAPY_OPTIONS;
  const K = KART_OPTIONS;
  const D = DEFAULT_CAPY;
  const DK = DEFAULT_KART;
  return {
    capy: {
      species: SPECIES_IDS.includes(c.species as Species) ? (c.species as Species) : 'capybara',
      // Each species has its own fur colours.
      fur: color(c.fur, CHARACTER_BY_ID[SPECIES_IDS.includes(c.species as Species) ? (c.species as Species) : 'capybara'].fur, CHARACTER_BY_ID[SPECIES_IDS.includes(c.species as Species) ? (c.species as Species) : 'capybara'].fur[0]),
      pattern: pick(c.pattern, C.pattern, D.pattern),
      size: Math.round(num(c.size, 0.9, 1.15, D.size) * 100) / 100,
      chub: Math.round(num(c.chub, 0, 1, D.chub) * 100) / 100,
      eyes: pick(c.eyes, C.eyes, D.eyes),
      mouth: pick(c.mouth, C.mouth, D.mouth),
      nose: color(c.nose, NOSE_COLORS, D.nose),
      ears: pick(c.ears, C.ears, D.ears),
      hat: pick(c.hat, C.hat, D.hat),
      hatColor: color(c.hatColor, PAINT_COLORS, D.hatColor),
      glasses: pick(c.glasses, C.glasses, D.glasses),
      neck: pick(c.neck, C.neck, D.neck),
      face: pick(c.face, C.face, D.face),
      back: pick(c.back, C.back, D.back),
      skin: pick(c.skin, C.skin, D.skin),
      headphones: c.headphones === true,
      outfit: pick(c.outfit, C.outfit, D.outfit),
      outfitColor: color(c.outfitColor, PAINT_COLORS, D.outfitColor),
      personality: pick(c.personality, C.personality, D.personality),
    },
    kart: {
      kart: KART_IDS.includes(k.kart as KartId) ? (k.kart as KartId) : DK.kart,
      paint: color(k.paint, PAINT_COLORS, DK.paint),
      trim: color(k.trim, PAINT_COLORS, DK.trim),
      livery: pick(k.livery, K.livery, DK.livery),
      wrap: pick(k.wrap, K.wrap, DK.wrap),
      wheels: pick(k.wheels, K.wheels, DK.wheels),
      spoiler: pick(k.spoiler, K.spoiler, DK.spoiler),
      exhaust: pick(k.exhaust, K.exhaust, DK.exhaust),
      glow: color(k.glow, GLOW_COLORS, DK.glow),
      trail: pick(k.trail, K.trail, DK.trail),
      horn: pick(k.horn, K.horn, DK.horn),
      plate: cleanPlate(k.plate ?? DK.plate),
    },
  };
}

/** What a look would cost that isn't owned yet (for the shop and for validating saves). */
export function unownedParts(look: RacerLook, owned: Set<string>, kartPrice: (k: KartId) => number): { key: string; price: number; label: string }[] {
  const out: { key: string; price: number; label: string }[] = [];
  const check = (slot: string, opts: readonly Option[], id: string) => {
    const opt = opts.find((x) => x.id === id);
    if (opt && opt.price > 0 && !owned.has(ownKey(slot, id))) out.push({ key: ownKey(slot, id), price: opt.price, label: opt.label });
  };
  const c = look.capy;
  if (c.species !== 'capybara' && !owned.has(speciesKey(c.species))) out.push({ key: speciesKey(c.species), price: CHARACTER_BY_ID[c.species].price, label: CHARACTER_BY_ID[c.species].label });
  check('hat', CAPY_OPTIONS.hat, c.hat);
  check('glasses', CAPY_OPTIONS.glasses, c.glasses);
  check('neck', CAPY_OPTIONS.neck, c.neck);
  check('face', CAPY_OPTIONS.face, c.face);
  check('back', CAPY_OPTIONS.back, c.back);
  check('skin', CAPY_OPTIONS.skin, c.skin);
  if (c.headphones) check('headphones', CAPY_OPTIONS.headphones, 'on');
  check('outfit', CAPY_OPTIONS.outfit, c.outfit);
  const k = look.kart;
  if (kartPrice(k.kart) > 0 && !owned.has(ownKey('kart', k.kart))) out.push({ key: ownKey('kart', k.kart), price: kartPrice(k.kart), label: 'Kart' });
  check('livery', KART_OPTIONS.livery, k.livery);
  check('wrap', KART_OPTIONS.wrap, k.wrap);
  check('wheels', KART_OPTIONS.wheels, k.wheels);
  check('spoiler', KART_OPTIONS.spoiler, k.spoiler);
  check('exhaust', KART_OPTIONS.exhaust, k.exhaust);
  check('trail', KART_OPTIONS.trail, k.trail);
  check('horn', KART_OPTIONS.horn, k.horn);
  if (k.glow !== 'none' && !owned.has('glow')) out.push({ key: 'glow', price: GLOW_PRICE, label: 'Underglow' });
  return out;
}
