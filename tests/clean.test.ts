import { expect, it } from 'vitest';
import { isRude } from '../src/game/clean';
import { cleanPlate } from '../src/game/cosmetics';
it('filters rude names and plates but not normal ones', () => {
  for (const bad of ['F U C K', 'sh1t', 'B1TCH', 'a55hole', 'Nazi99', 'ass hat', 'kys', 'fuckface', 'SH!T KID', 'big dick']) expect([bad, isRude(bad)]).toEqual([bad, true]);
  for (const ok of ['CapyRacer', 'Captain Capy', 'Sir Chillsworth', 'Scunthorpe', 'Classic', 'Cocktail Kid', 'Hancock', 'Peacock', 'Sussex Sam', 'Dickens', 'Grape', 'CAPY 1', 'Big Boy', 'Pebbles']) expect([ok, isRude(ok)]).toEqual([ok, false]);
  expect(cleanPlate('sh1t')).toBe('CAPY');
  expect(cleanPlate('zoom 7')).toBe('ZOOM 7');
});
