import { AD_RULES } from '../config';

export interface AdPolicyState {
  installedAt: number;
  noAds: boolean;
  isPayer: boolean;
  lastInterstitialAt: number;
  levelsSinceInterstitial: number;
  lastRewardedAt: number;
  lastPurchaseAt: number;
  rewardedDay: string;
  freeCoinsToday: number;
}

export function defaultAdState(now: number): AdPolicyState {
  return {
    installedAt: now,
    noAds: false,
    isPayer: false,
    lastInterstitialAt: 0,
    levelsSinceInterstitial: 0,
    lastRewardedAt: 0,
    lastPurchaseAt: 0,
    rewardedDay: '',
    freeCoinsToday: 0,
  };
}

export function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/**
 * Pure decision logic for when ads may be shown, kept separate from the SDKs so it is unit
 * tested and identical on web, Android and iOS.
 */
export class AdPolicy {
  constructor(public s: AdPolicyState, private rules = AD_RULES) {}

  /** Should an interstitial play after finishing `levelNumber` (1-based)? */
  canShowInterstitial(levelNumber: number, now: number): boolean {
    const r = this.rules.interstitial;
    // only No Ads (or the Starter Pack) removes ads; other purchases keep them
    if (this.s.noAds) return false;
    if (levelNumber < r.minLevel) return false;
    if ((now - this.s.installedAt) / 1000 < r.minSecondsSinceInstall) return false;
    if (this.s.levelsSinceInterstitial < r.minLevelsBetween) return false;
    if (this.s.lastInterstitialAt && (now - this.s.lastInterstitialAt) / 1000 < r.cooldownSec) return false;
    const lastGrace = Math.max(this.s.lastRewardedAt, this.s.lastPurchaseAt);
    if (lastGrace && (now - lastGrace) / 1000 < r.graceAfterRewardedSec) return false;
    return true;
  }

  onLevelCompleted() {
    this.s.levelsSinceInterstitial++;
  }

  onInterstitialShown(now: number) {
    this.s.lastInterstitialAt = now;
    this.s.levelsSinceInterstitial = 0;
  }

  onRewardedShown(now: number) {
    this.s.lastRewardedAt = now;
  }

  onPurchase(now: number, removesAds = false) {
    this.s.lastPurchaseAt = now;
    this.s.isPayer = true;
    if (removesAds) this.s.noAds = true;
  }

  showBanner(screen: string): boolean {
    if (this.s.noAds) return false;
    return !this.rules.banner.homeOnly || screen === 'home';
  }

  freeCoinsLeft(now: number): number {
    if (this.s.rewardedDay !== dayKey(now)) return this.rules.rewarded.freeCoinsPerDay;
    return Math.max(0, this.rules.rewarded.freeCoinsPerDay - this.s.freeCoinsToday);
  }

  useFreeCoins(now: number) {
    const d = dayKey(now);
    if (this.s.rewardedDay !== d) {
      this.s.rewardedDay = d;
      this.s.freeCoinsToday = 0;
    }
    this.s.freeCoinsToday++;
  }
}
