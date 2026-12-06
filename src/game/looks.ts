import type { RacerLook } from './race';

/**
 * Capybara presets. Online players pick one of these by index (the server only accepts an index,
 * never a free-form look). Phase 3's capybara creator replaces this with full customization.
 */
export interface LookPreset {
  id: number;
  label: string;
  look: RacerLook;
}

export const LOOK_PRESETS: LookPreset[] = [
  { id: 0, label: 'Aloha', look: { kart: '#e8473c', trim: '#ffffff', fur: '#a8693d', hat: 'cap', hatColor: '#e8473c', glasses: 'shades', shirt: 'hawaiian' } },
  { id: 1, label: 'Ace', look: { kart: '#2a8ff0', trim: '#ffd23f', fur: '#9c6238', hat: 'helmet', hatColor: '#2a6fd0', glasses: 'goggles', shirt: '#2a6fd0' } },
  { id: 2, label: 'Fancy', look: { kart: '#7a4be0', trim: '#ffd23f', fur: '#b07a4a', hat: 'tophat', hatColor: '#222222', glasses: 'none', shirt: '#333344' } },
  { id: 3, label: 'Viking', look: { kart: '#4cbf4a', trim: '#ffffff', fur: '#8d5a33', hat: 'viking', hatColor: '#9aa3ad', glasses: 'none', shirt: '#4c8a3a' } },
  { id: 4, label: 'Blossom', look: { kart: '#ff7eb6', trim: '#ffffff', fur: '#b8794a', hat: 'flowers', hatColor: '#ffffff', glasses: 'hearts', shirt: '#ff9ac6' } },
  { id: 5, label: 'Zoom', look: { kart: '#ff9a1f', trim: '#1d1240', fur: '#a26a3c', hat: 'helmet', hatColor: '#ff6a2a', glasses: 'shades', shirt: '#ff6a2a' } },
  { id: 6, label: 'Mellow', look: { kart: '#2fc4b2', trim: '#ffffff', fur: '#a8693d', hat: 'none', hatColor: '#ffffff', glasses: 'shades', shirt: '#2fc4b2' } },
  { id: 7, label: 'Sunny', look: { kart: '#ffd23f', trim: '#e8473c', fur: '#b8794a', hat: 'cap', hatColor: '#ffd23f', glasses: 'none', shirt: 'hawaiian' } },
];

/** CPU racers wear the look that matches their personality. */
export const CPU_LOOK: Record<string, number> = {
  'Captain Capy': 1,
  'Sir Chillsworth': 2,
  'Coconut Carl': 3,
  'Princess Pebbles': 4,
  'Turbo Tina': 5,
  'Sleepy Steve': 6,
  'Big Boy': 7,
};

export function presetLook(i: number): RacerLook {
  return (LOOK_PRESETS[i] ?? LOOK_PRESETS[0]).look;
}
