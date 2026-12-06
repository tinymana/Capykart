import { describe, expect, it } from 'vitest';
import { checkDaily, dailyChallenges, DAILY_BONUS, type DailyRace } from '../src/game/daily';
import { Tutor, TUTOR_STEPS } from '../src/game/tutorial';
import { sanitizeProfile } from '../src/game/profile';

const base: DailyRace = { course: 'coconut-coast', cup: 'Tropical Cup', cc: 100, weather: 'day', place: 4, field: 5, online: false, battle: false, timeTrial: false, clean: false, coins: 0, tier3: 0, tricks: 0, chills: 0, hitsLanded: 0, items: 0 };

describe('daily challenges', () => {
  it('three a day, easy to hard, the same on every device, and different across days', () => {
    const a = dailyChallenges('2026-12-06');
    expect(a.map((c) => c.tier)).toEqual([0, 1, 2]);
    expect(dailyChallenges('2026-12-06').map((c) => c.id)).toEqual(a.map((c) => c.id));
    const days = new Set(Array.from({ length: 30 }, (_, i) => dailyChallenges(`2026-12-${String(i + 1).padStart(2, '0')}`).map((c) => c.id).join()));
    expect(days.size).toBeGreaterThan(20);
  });

  it('pays each challenge once, pays the bonus for all three, and resets the next day', () => {
    // Find a day whose challenges a single "perfect" race completes.
    const perfect: DailyRace = { ...base, place: 1, clean: true, coins: 30, tier3: 12, tricks: 5, chills: 3, hitsLanded: 4, items: 6, cc: 150, weather: 'night' };
    let day = '';
    for (let d = 1; d <= 28 && !day; d++) {
      const k = `2027-01-${String(d).padStart(2, '0')}`;
      const cs = dailyChallenges(k);
      const course = cs.map((c) => c.id.split(':')[1]).find((x) => x && x.includes('-'));
      if (cs.every((c) => c.test({ ...perfect, course: course ?? perfect.course, cup: c.id.startsWith('cupwin:') ? c.id.slice(7) : perfect.cup }))) day = k;
    }
    expect(day).not.toBe('');
    const state = { day: '', done: [] as string[] };
    const cs = dailyChallenges(day);
    const course = cs.map((c) => c.id.split(':')[1]).find((x) => x && x.includes('-')) ?? perfect.course;
    const cup = cs.find((c) => c.id.startsWith('cupwin:'))?.id.slice(7) ?? perfect.cup;
    const r1 = checkDaily(state, { ...perfect, course, cup }, day);
    expect(r1.completed).toHaveLength(3);
    expect(r1.bonus).toBe(true);
    expect(r1.coins).toBe(60 + 100 + 160 + DAILY_BONUS);
    expect(checkDaily(state, { ...perfect, course, cup }, day).coins).toBe(0);
    checkDaily(state, base, '2027-02-01');
    expect(state.day).toBe('2027-02-01');
    expect(state.done.length).toBeLessThanOrEqual(1);
  });

  it('daily progress and the practice flag survive saving', () => {
    const p = sanitizeProfile({ daily: { day: '2026-12-06', done: ['top5', 5] }, tutorial: true });
    expect(p.daily).toEqual({ day: '2026-12-06', done: ['top5'] });
    expect(p.tutorial).toBe(true);
    expect(sanitizeProfile({ daily: { day: 'nope', done: [] } }).daily).toBeUndefined();
  });
});

describe('practice lap', () => {
  it('walks through the steps as each thing is done', () => {
    const t = new Tutor();
    const s = { speed: 0, steer: 0, drifting: false, boosted: false, gotItem: false, hasItem: false, used: 0 };
    const run = (x: Partial<typeof s>, secs = 1.5) => {
      for (let i = 0; i < secs * 60; i++) t.update(1 / 60, { ...s, ...x });
    };
    run({});
    expect(t.step.id).toBe('go');
    run({ speed: 15 });
    expect(t.step.id).toBe('steer');
    run({ steer: 1 });
    expect(t.step.id).toBe('drift');
    run({ drifting: true });
    expect(t.step.id).toBe('turbo');
    run({ boosted: true });
    expect(t.step.id).toBe('box');
    run({ hasItem: true, used: 2 });
    expect(t.step.id).toBe('item');
    run({ used: 2 });
    expect(t.step.id).toBe('item');
    run({ used: 3 });
    expect(t.step.id).toBe('finish');
    expect(t.done).toBe(true);
    expect(TUTOR_STEPS.at(-1)!.id).toBe('finish');
  });
});
