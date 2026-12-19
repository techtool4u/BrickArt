import { describe, expect, it } from 'vitest';
import { REVIEW_RULES, askForReview, shouldAskForReview } from '../src/meta/review';
import type { SaveData } from '../src/meta/save';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;
const save = (wins: number, review?: { asks: number; lastAt: number }) => ({ stats: { levelsWon: wins }, review }) as unknown as SaveData;

describe('review prompt', () => {
  it('waits until the player has won enough levels', () => {
    expect(shouldAskForReview(save(REVIEW_RULES.minWins - 1), 3, false, NOW)).toBe(false);
    expect(shouldAskForReview(save(REVIEW_RULES.minWins), 3, false, NOW)).toBe(true);
  });
  it('only asks after a 3-star win', () => {
    expect(shouldAskForReview(save(20), 2, false, NOW)).toBe(false);
    expect(shouldAskForReview(save(20), 3, false, NOW)).toBe(true);
  });
  it('never asks right after a full-screen ad', () => {
    expect(shouldAskForReview(save(20), 3, true, NOW)).toBe(false);
  });
  it('leaves three weeks between asks', () => {
    expect(shouldAskForReview(save(20, { asks: 1, lastAt: NOW - 20 * DAY }), 3, false, NOW)).toBe(false);
    expect(shouldAskForReview(save(20, { asks: 1, lastAt: NOW - 21 * DAY }), 3, false, NOW)).toBe(true);
  });
  it('stops for good after three asks', () => {
    expect(shouldAskForReview(save(90, { asks: 3, lastAt: 0 }), 3, false, NOW)).toBe(false);
  });
  it('records each ask', async () => {
    const s = save(20, { asks: 1, lastAt: 0 });
    await askForReview(s, NOW);
    expect(s.review).toEqual({ asks: 2, lastAt: NOW });
    expect(shouldAskForReview(s, 3, false, NOW + DAY)).toBe(false);
  });
});
