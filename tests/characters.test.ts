import { describe, expect, it } from 'vitest';
import { CHARACTERS, goalReached, rivalFor, speciesKey } from '../src/game/characters';
import { DEFAULT_LOOK, sanitizeLook, unownedParts } from '../src/game/cosmetics';
import { cpuLook } from '../src/game/looks';
import { newProfile, wearable } from '../src/game/profile';
import { kartPrice } from '../src/game/karts';

describe('characters', () => {
  it('each species keeps its own fur colours, and unknown ones fall back to the capybara', () => {
    const frog = sanitizeLook({ capy: { ...DEFAULT_LOOK.capy, species: 'frog', fur: '#5fbf4a' } });
    expect(frog.capy.species).toBe('frog');
    expect(frog.capy.fur).toBe('#5fbf4a');
    // A capybara colour on a frog becomes the frog's own green.
    expect(sanitizeLook({ capy: { ...DEFAULT_LOOK.capy, species: 'frog', fur: '#a8693d' } }).capy.fur).toBe('#5fbf4a');
    expect(sanitizeLook({ capy: { species: 'dragon' } }).capy.species).toBe('capybara');
    expect(sanitizeLook({}).capy.species).toBe('capybara');
  });

  it('a locked friend must be unlocked or bought before it can be worn', () => {
    const p = newProfile();
    p.look = sanitizeLook({ capy: { ...DEFAULT_LOOK.capy, species: 'otter', fur: '#7a5236' }, kart: DEFAULT_LOOK.kart });
    expect(unownedParts(p.look, new Set(p.owned), kartPrice).some((m) => m.key === 'species:otter')).toBe(true);
    expect(wearable(p).capy.species).toBe('capybara');
    expect(wearable(p).capy.fur).toBe(DEFAULT_LOOK.capy.fur);
    p.owned.push(speciesKey('otter'));
    expect(wearable(p).capy.species).toBe('otter');
  });

  it('goals: win a cup at any speed, a Mirror Grand Prix, or 15 dailies', () => {
    const otter = CHARACTERS.find((c) => c.id === 'otter')!;
    expect(goalReached(otter, { cups: { 'Tropical Cup@50': 2 }, dailies: 0 })).toBe(false);
    expect(goalReached(otter, { cups: { 'Tropical Cup@50': 1 }, dailies: 0 })).toBe(true);
    const pip = CHARACTERS.find((c) => c.id === 'penguin')!;
    expect(goalReached(pip, { cups: { 'Neon Cup@150': 1 }, dailies: 0 })).toBe(false);
    expect(goalReached(pip, { cups: { 'Neon Cup@200': 1 }, dailies: 0 })).toBe(true);
    const duck = CHARACTERS.find((c) => c.id === 'duck')!;
    expect(goalReached(duck, { cups: {}, dailies: 14 })).toBe(false);
    expect(goalReached(duck, { cups: {}, dailies: 15 })).toBe(true);
  });

  it('every cup has a rival friend with their own look', () => {
    for (const cup of ['Tropical Cup', 'Chill Cup', 'Neon Cup', 'Chaos Cup', 'Mana Cup']) {
      const r = rivalFor(cup)!;
      expect(r).toBeTruthy();
      expect(cpuLook(r.name).capy.species).toBe(r.id);
    }
    for (const c of CHARACTERS.filter((x) => x.id !== 'capybara')) expect(cpuLook(c.name).capy.species, c.name).toBe(c.id);
  });
});
