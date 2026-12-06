import { DEFAULT_LOOK, sanitizeLook, type CapyLook, type KartLoadout, type RacerLook } from './cosmetics';

/** Ready-made racers: the CPU rivals' signature looks (and starting points in the creator). */
const L = (capy: Partial<CapyLook>, kart: Partial<KartLoadout>): RacerLook =>
  sanitizeLook({ capy: { ...DEFAULT_LOOK.capy, ...capy }, kart: { ...DEFAULT_LOOK.kart, ...kart } });

export const CPU_LOOKS: Record<string, RacerLook> = {
  'Captain Capy': L({ fur: '#9c6238', hat: 'helmet', hatColor: '#2a8ff0', glasses: 'goggles', outfit: 'racing', outfitColor: '#2a8ff0', personality: 'competitive' },
    { kart: 'chillmobile', paint: '#2a8ff0', trim: '#ffd23f', livery: 'stripe', plate: 'CAPTAIN' }),
  'Sir Chillsworth': L({ fur: '#b07a4a', hat: 'tophat', hatColor: '#2b2633', glasses: 'none', neck: 'bowtie', outfit: 'tuxedo', outfitColor: '#2b2633', personality: 'fancy', mouth: 'smug' },
    { kart: 'bigchill', paint: '#7a4be0', trim: '#ffd23f', wheels: 'racing', plate: 'SIR C' }),
  'Coconut Carl': L({ fur: '#8d5a33', hat: 'viking', hatColor: '#c0c6cf', glasses: 'none', outfit: 'tee', outfitColor: '#4cbf4a', personality: 'chaotic', mouth: 'grin', eyes: 'round' },
    { kart: 'coconut', paint: '#4cbf4a', trim: '#ffffff', wheels: 'chunky', spoiler: 'none', plate: 'CARL' }),
  'Princess Pebbles': L({ fur: '#b8794a', hat: 'flowers', glasses: 'hearts', outfit: 'tee', outfitColor: '#ff7eb6', personality: 'chill', eyes: 'sparkly', pattern: 'socks' },
    { kart: 'duck', paint: '#ff7eb6', trim: '#ffffff', livery: 'dots', glow: '#ff4fd8', plate: 'PEBBLES' }),
  'Turbo Tina': L({ fur: '#c48a55', hat: 'helmet', hatColor: '#ff9a1f', glasses: 'shades', outfit: 'racing', outfitColor: '#ff9a1f', personality: 'overconfident' },
    { kart: 'banana', paint: '#ffd23f', trim: '#2b2633', livery: 'flames', spoiler: 'big', plate: 'TINA' }),
  'Sleepy Steve': L({ fur: '#a8693d', hat: 'none', glasses: 'none', headphones: true, outfit: 'pajamas', outfitColor: '#59c8ff', personality: 'sleepy', eyes: 'sleepy', mouth: 'serene' },
    { kart: 'hottub', paint: '#8a5a32', trim: '#2fc4b2', spoiler: 'none', plate: 'ZZZ' }),
  'Big Boy': L({ fur: '#7a4a2a', size: 1.15, chub: 1, hat: 'cowboy', hatColor: '#8a5a32', glasses: 'shades', neck: 'chain', outfit: 'tee', outfitColor: '#2b2633', personality: 'overconfident', mouth: 'smug' },
    { kart: 'camper', paint: '#ff9a1f', trim: '#ffffff', wheels: 'chunky', plate: 'BIG BOY' }),
};

export function cpuLook(name: string): RacerLook {
  return CPU_LOOKS[name] ?? DEFAULT_LOOK;
}
