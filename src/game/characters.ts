/**
 * Characters: the capybara's friends. Each is a species the player can race as (every hat,
 * outfit and kart still fits), unlocked by beating them in their Grand Prix, by Mirror mode or
 * by daily challenges, or bought for a big pile of Capy Coins. They're cosmetic: no stat changes.
 */

export type Species = 'capybara' | 'otter' | 'redpanda' | 'axolotl' | 'koala' | 'frog' | 'penguin' | 'duck';

export interface Character {
  id: Species;
  /** The friend's name, as their CPU rival races. */
  name: string;
  /** The species, for the picker. */
  label: string;
  icon: string;
  /** Fur colours for this species (the first is the signature one). */
  fur: string[];
  /** How to unlock (shown on the lock). */
  how: string;
  /** Grand Prix where this friend races as a rival (beat the cup to unlock them). */
  cup?: string;
  /** Or buy outright. */
  price: number;
}

export const CHARACTER_PRICE = 6000;

export const CHARACTERS: Character[] = [
  { id: 'capybara', name: 'Capybara', label: 'Capybara', icon: '🐹', fur: ['#a8693d', '#9c6238', '#b8794a', '#8d5a33', '#c48a55', '#7a4a2a', '#b07a4a', '#d2a06a', '#6b4a35', '#a59a90'], how: '', price: 0 },
  { id: 'otter', name: 'Ollie the Otter', label: 'Otter', icon: '🦦', fur: ['#7a5236', '#5e3f2a', '#9a6a46', '#4a3324'], how: 'Win the Tropical Cup', cup: 'Tropical Cup', price: CHARACTER_PRICE },
  { id: 'redpanda', name: 'Maple the Red Panda', label: 'Red Panda', icon: '🍁', fur: ['#c8552a', '#a8401c', '#d8703a', '#8a3418'], how: 'Win the Chill Cup', cup: 'Chill Cup', price: CHARACTER_PRICE },
  { id: 'axolotl', name: 'Lottie the Axolotl', label: 'Axolotl', icon: '🦎', fur: ['#ffb3c9', '#ff8fb0', '#c9b3ff', '#fff0c9', '#9be8d8'], how: 'Win the Neon Cup', cup: 'Neon Cup', price: CHARACTER_PRICE },
  { id: 'koala', name: 'Kobi the Koala', label: 'Koala', icon: '🐨', fur: ['#9aa0a8', '#7d848e', '#b8bec6', '#8a7f78'], how: 'Win the Chaos Cup', cup: 'Chaos Cup', price: CHARACTER_PRICE },
  { id: 'frog', name: 'Ribbit the Frog', label: 'Frog', icon: '🐸', fur: ['#5fbf4a', '#3fa040', '#9be15d', '#2fc4b2', '#e8c840'], how: 'Win the Mana Cup', cup: 'Mana Cup', price: CHARACTER_PRICE },
  { id: 'penguin', name: 'Pip the Penguin', label: 'Penguin', icon: '🐧', fur: ['#2b2d42', '#3a4a6a', '#5a5f6e'], how: 'Win any Grand Prix in Mirror mode', price: CHARACTER_PRICE },
  { id: 'duck', name: 'Puddles the Duck', label: 'Duck', icon: '🦆', fur: ['#ffd23f', '#ffffff', '#c89a5a', '#6a8a5a'], how: 'Complete 15 daily challenges', price: CHARACTER_PRICE },
];

export const CHARACTER_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c])) as Record<Species, Character>;
export const SPECIES_IDS = CHARACTERS.map((c) => c.id);
/** Every fur colour any species allows (for checking saved looks). */
export const ALL_FURS = [...new Set(CHARACTERS.flatMap((c) => c.fur))];

/** What unlocking looks at: Grand Prix results (`cup@cc` → best place) and daily challenges done. */
export interface UnlockStats {
  cups: Record<string, number>;
  dailies: number;
}

/** True when the goal for this character has been reached (buying is separate). */
export function goalReached(c: Character, s: UnlockStats): boolean {
  if (c.id === 'capybara') return true;
  if (c.cup) return Object.entries(s.cups).some(([k, place]) => k.startsWith(`${c.cup}@`) && place === 1);
  if (c.id === 'penguin') return Object.entries(s.cups).some(([k, place]) => k.endsWith('@200') && place === 1);
  if (c.id === 'duck') return s.dailies >= 15;
  return false;
}

/** Key in Profile.owned. */
export const speciesKey = (id: Species) => `species:${id}`;

/** The rival who races in a cup's Grand Prix (beat the cup to unlock them). */
export const rivalFor = (cup: string) => CHARACTERS.find((c) => c.cup === cup);
