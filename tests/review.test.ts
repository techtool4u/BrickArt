import { describe, expect, it } from 'vitest';
import { shouldAskForReview } from '../src/meta/review';
import type { SaveData } from '../src/meta/save';

const save = (wins: number, askedAt?: number) => ({ stats: { levelsWon: wins }, reviewAskedAt: askedAt }) as unknown as SaveData;

describe('review prompt', () => {
  it('asks after every 3 levels won', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 9].map((w) => shouldAskForReview(save(w)))).toEqual([false, false, true, false, false, true, false, true]);
  });
  it('asks only once per milestone', () => {
    expect(shouldAskForReview(save(6, 6))).toBe(false);
    expect(shouldAskForReview(save(9, 6))).toBe(true);
  });
  it('never asks before the first win', () => {
    expect(shouldAskForReview(save(0))).toBe(false);
  });
});
