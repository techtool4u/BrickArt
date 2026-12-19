import { describe, expect, it } from 'vitest';
import { SPIN_PRIZES, SPIN_RULES, pickPrize, spin, spinAngle, spinsLeft } from '../src/meta/spin';
import type { SaveData } from '../src/meta/save';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1, 12);
const save = () => ({ coins: 0, stats: {}, boosters: { magnet: 0, shuffle: 0, slot: 0, paint: 0 } }) as unknown as SaveData;

describe('lucky spin', () => {
  it('lands on every segment in proportion to its weight', () => {
    const counts = SPIN_PRIZES.map(() => 0);
    const N = 10_000;
    for (let k = 0; k < N; k++) counts[pickPrize((k + 0.5) / N)]++;
    const total = SPIN_PRIZES.reduce((a, p) => a + p.weight, 0);
    counts.forEach((c, i) => expect(Math.abs(c / N - SPIN_PRIZES[i].weight / total)).toBeLessThan(0.002));
    expect(pickPrize(0)).toBe(0);
    expect(pickPrize(0.999999)).toBe(SPIN_PRIZES.length - 1);
  });
  it('makes the jackpot rare and small prizes common', () => {
    const total = SPIN_PRIZES.reduce((a, p) => a + p.weight, 0);
    const jackpot = SPIN_PRIZES.find((p) => p.coins === 500)!;
    expect(jackpot.weight / total).toBeLessThanOrEqual(0.03);
    const avg = SPIN_PRIZES.reduce((a, p) => a + p.coins * p.weight, 0) / total;
    expect(avg).toBeGreaterThan(40);
    expect(avg).toBeLessThan(120);
  });
  it('gives one free spin and three video spins a day, then resets tomorrow', () => {
    const s = save();
    expect(spinsLeft(s, T0)).toEqual({ free: SPIN_RULES.freePerDay, ads: SPIN_RULES.adSpinsPerDay });
    expect(spin(s, 'free', 0.1, T0)).not.toBeNull();
    expect(spin(s, 'free', 0.1, T0)).toBeNull();
    for (let k = 0; k < SPIN_RULES.adSpinsPerDay; k++) expect(spin(s, 'ads', 0.1, T0)).not.toBeNull();
    expect(spin(s, 'ads', 0.1, T0)).toBeNull();
    expect(spinsLeft(s, T0 + DAY)).toEqual({ free: 1, ads: 3 });
  });
  it('pays the prize it lands on', () => {
    const s = save();
    const i = spin(s, 'free', 0, T0)!;
    expect(s.coins).toBe(SPIN_PRIZES[i].coins);
    const b = save();
    const shuffleAt = SPIN_PRIZES.findIndex((p) => p.booster === 'shuffle');
    const before = SPIN_PRIZES.slice(0, shuffleAt).reduce((a, p) => a + p.weight, 0);
    const total = SPIN_PRIZES.reduce((a, p) => a + p.weight, 0);
    expect(spin(b, 'free', (before + 0.5) / total, T0)).toBe(shuffleAt);
    expect(b.boosters.shuffle).toBe(1);
  });
  it('stops the wheel with the chosen segment under the pointer', () => {
    const n = SPIN_PRIZES.length;
    for (let i = 0; i < n; i++) {
      const rest = spinAngle(i) % 360;
      // the segment centre (i + 0.5) * seg, turned by `rest`, ends up at 0 (top)
      expect(((i + 0.5) * (360 / n) + rest) % 360).toBeCloseTo(0, 6);
    }
  });
});
