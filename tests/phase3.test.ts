import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, KART_IDS, sanitizeLook, unownedParts } from '../src/game/cosmetics';
import { KARTS, kartPrice, kartStats, RATING_BUDGET } from '../src/game/karts';
import { CPU_LOOKS } from '../src/game/looks';
import { applyRace, buy, licenseOf, newProfile, sanitizeProfile, wearable, type RaceSummary } from '../src/game/profile';
import { MemoryStore, ProfileService } from '../server/profiles';

const race = (o: Partial<RaceSummary> = {}): RaceSummary => ({ track: 'coconut-coast', place: 3, field: 5, online: false, clean: false, bestLap: 40, tier3: 0, tricks: 0, chills: 0, items: 0, hitsLanded: 0, ...o });

describe('karts', () => {
  it('ten karts, all on the same stat budget, the starter matching Phase 1 physics', () => {
    expect(KARTS.map((k) => k.id)).toEqual(KART_IDS);
    for (const k of KARTS) expect(Object.values(k.ratings).reduce((a, b) => a + b, 0)).toBe(RATING_BUDGET);
    const s = kartStats('chillmobile');
    expect(s.maxSpeed).toBeCloseTo(27.1, 1);
    expect(s.accel).toBe(17);
    expect(s.turn).toBeCloseTo(2.05);
    // The prestige kart is not faster than every other kart.
    expect(kartStats('golden').maxSpeed).toBeLessThanOrEqual(Math.max(...KARTS.map((k) => kartStats(k.id).maxSpeed)));
  });
});

describe('looks', () => {
  it('sanitizes anything into a valid look', () => {
    const bad = sanitizeLook({ capy: { fur: 'red; background:url(x)', hat: 'sombrero', size: 9, headphones: 'yes' }, kart: { kart: 'tank', plate: '<script>abc', glow: '#123456' } });
    expect(bad.capy.fur).toBe(DEFAULT_LOOK.capy.fur);
    expect(bad.capy.hat).toBe(DEFAULT_LOOK.capy.hat);
    expect(bad.capy.size).toBe(1.15);
    expect(bad.capy.headphones).toBe(false);
    expect(bad.kart.kart).toBe('chillmobile');
    expect(bad.kart.plate).toBe('SCRIPTA');
    expect(bad.kart.glow).toBe('none');
    for (const l of Object.values(CPU_LOOKS)) expect(sanitizeLook(l)).toEqual(l);
  });

  it('the default look costs nothing', () => {
    expect(unownedParts(DEFAULT_LOOK, new Set(), kartPrice)).toEqual([]);
  });

  it('unbought items are not worn', () => {
    const p = newProfile();
    p.look.capy.hat = 'crown';
    p.look.kart.kart = 'banana';
    p.look.kart.glow = '#59c8ff';
    const w = wearable(p);
    expect(w.capy.hat).toBe(DEFAULT_LOOK.capy.hat);
    expect(w.kart.kart).toBe('chillmobile');
    expect(w.kart.glow).toBe('none');
    p.coins = 2000;
    expect(buy(p, 'hat:crown', 500)).toBe(true);
    expect(buy(p, 'kart:banana', 500)).toBe(true);
    expect(buy(p, 'glow', 150)).toBe(true);
    expect(p.coins).toBe(850);
    const w2 = wearable(p);
    expect(w2.capy.hat).toBe('crown');
    expect(w2.kart.kart).toBe('banana');
    expect(buy(p, 'outfit:dino', 4000)).toBe(false);
  });
});

describe('career', () => {
  it('pays coins, counts stats, unlocks achievements and licenses', () => {
    const p = newProfile();
    const r1 = applyRace(p, race({ place: 1, clean: true, tier3: 4 }));
    expect(r1.total).toBe(20 + 100 + 25 + 8 + 50 + 100 + 100); // finished, 1st, clean, sparks, Made It, Top Capy, Smooth Operator
    expect(p.achievements).toEqual(expect.arrayContaining(['first-finish', 'first-win', 'clean']));
    expect(p.stats.wins).toBe(1);
    for (let i = 0; i < 3; i++) applyRace(p, race({ place: 1 }));
    expect(p.achievements).toContain('hat-trick');
    expect(licenseOf(p.stats.points).name).toBe('Bronze');
    const best = applyRace(p, race({ bestLap: 35 }));
    expect(best.newBestLap).toBe(true);
    expect(p.stats.bestLaps['coconut-coast']).toBe(35);
  });

  it('repairs a tampered or old profile', () => {
    const p = sanitizeProfile({ name: '<b>Ana</b>!!', coins: -50, owned: ['hat:crown', 5, 'x'.repeat(99)], stats: { wins: 'lots', races: 3.7 }, achievements: ['first-win', 'made-up'] });
    expect(p.name).toBe('bAnab');
    expect(p.coins).toBe(0);
    expect(p.owned).toEqual(['hat:crown']);
    expect(p.stats.wins).toBe(0);
    expect(p.stats.races).toBe(3);
    expect(p.achievements).toEqual(['first-win']);
  });
});

describe('cloud profiles', () => {
  it('registers with a name and PIN, signs in elsewhere, saves, and rejects wrong PINs', async () => {
    let now = 0;
    const svc = new ProfileService(new MemoryStore(), () => now);
    const p = newProfile('Ana');
    p.coins = 120;
    const reg = await svc.register('Ana', '1234', p);
    expect('token' in reg).toBe(true);
    expect(await svc.register('ana', '9999', p)).toEqual({ error: 'name-taken' });
    expect(await svc.register('A', '1234', p)).toEqual({ error: 'bad-name' });
    expect(await svc.register('Ben', '12a4', p)).toEqual({ error: 'bad-pin' });
    expect(await svc.login('ANA', '0000')).toEqual({ error: 'wrong-pin' });
    const login = await svc.login('ana', '1234');
    if (!('token' in login)) throw new Error('login failed');
    expect(login.profile.coins).toBe(120);
    // The first device's token was replaced by the new sign-in.
    if ('token' in reg) expect(await svc.save(reg.token, p)).toEqual({ error: 'signed-out' });
    login.profile.coins = 300;
    expect(await svc.save(login.token, login.profile)).toEqual({ ok: true });
    const again = await svc.login('Ana', '1234');
    expect('profile' in again && again.profile.coins).toBe(300);
  });

  it('locks a name after five wrong PINs for five minutes', async () => {
    let now = 0;
    const svc = new ProfileService(new MemoryStore(), () => now);
    await svc.register('Carl', '4321', newProfile());
    for (let i = 0; i < 5; i++) await svc.login('Carl', '0000', '1.2.3.4');
    expect(await svc.login('Carl', '4321', '5.6.7.8')).toEqual({ error: 'locked' });
    now += 5 * 60_000 + 1;
    expect('token' in (await svc.login('Carl', '4321', '5.6.7.8'))).toBe(true);
  });
});
