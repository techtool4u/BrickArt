import { describe, expect, it } from 'vitest';
import { AdPolicy, defaultAdState } from '../src/ads/policy';

const RULES = {
  interstitial: { minLevel: 10, minSecondsSinceInstall: 180, minLevelsBetween: 2, cooldownSec: 90, graceAfterRewardedSec: 60 },
  rewarded: { freeCoinsPerDay: 5, continuesPerLevel: 1 },
  banner: { homeOnly: true },
};
const T0 = Date.UTC(2026, 0, 1);
const min = 60_000;

function ready() {
  const p = new AdPolicy(defaultAdState(T0), RULES);
  p.onLevelCompleted();
  p.onLevelCompleted();
  return p;
}

describe('AdPolicy interstitials', () => {
  it('never before level 10', () => {
    expect(ready().canShowInterstitial(9, T0 + 10 * min)).toBe(false);
    expect(ready().canShowInterstitial(10, T0 + 10 * min)).toBe(true);
  });
  it('not in the first 3 minutes after install', () => {
    expect(ready().canShowInterstitial(12, T0 + 2 * min)).toBe(false);
  });
  it('at most one every 2 levels and 90 s', () => {
    const p = ready();
    const t = T0 + 10 * min;
    p.onInterstitialShown(t);
    p.onLevelCompleted();
    expect(p.canShowInterstitial(12, t + 5 * min)).toBe(false); // only 1 level since
    p.onLevelCompleted();
    expect(p.canShowInterstitial(13, t + 60_000)).toBe(false); // cooldown
    expect(p.canShowInterstitial(13, t + 91_000)).toBe(true);
  });
  it('not right after a rewarded ad or purchase', () => {
    const p = ready();
    const t = T0 + 10 * min;
    p.onRewardedShown(t);
    expect(p.canShowInterstitial(12, t + 30_000)).toBe(false);
    expect(p.canShowInterstitial(12, t + 61_000)).toBe(true);
  });
  it('never for No Ads owners; banner hidden too', () => {
    const p = ready();
    p.onPurchase(T0, true);
    expect(p.canShowInterstitial(20, T0 + 60 * min)).toBe(false);
    expect(p.showBanner('home')).toBe(false);
  });
  it('other purchases (coins, rescue pack) keep ads, after the short grace period', () => {
    const p = ready();
    p.onPurchase(T0, false);
    expect(p.canShowInterstitial(20, T0 + 30_000)).toBe(false);
    expect(p.canShowInterstitial(20, T0 + 60 * min)).toBe(true);
    expect(p.showBanner('home')).toBe(true);
  });
});

describe('AdPolicy rewarded & banner', () => {
  it('caps free-coin videos per day and resets the next day', () => {
    const p = new AdPolicy(defaultAdState(T0), RULES);
    for (let i = 0; i < 5; i++) p.useFreeCoins(T0);
    expect(p.freeCoinsLeft(T0)).toBe(0);
    expect(p.freeCoinsLeft(T0 + 24 * 60 * min)).toBe(5);
  });
  it('banner only on the home screen', () => {
    const p = new AdPolicy(defaultAdState(T0), RULES);
    expect(p.showBanner('home')).toBe(true);
    expect(p.showBanner('game')).toBe(false);
  });
});
