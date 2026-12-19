import { Capacitor } from '@capacitor/core';
import type { AdSafety } from '../meta/age';
import { persist, type SaveData } from '../meta/save';
import { AdPolicy } from './policy';
import type { AdProvider, RewardedPlacement } from './types';
import { WebAdProvider } from './web';

/**
 * One entry point for the game: decides (policy) and shows (provider) ads on any platform.
 */
export class AdManager {
  policy: AdPolicy;
  private provider!: AdProvider;
  private busy = false;

  constructor(private save: SaveData) {
    this.policy = new AdPolicy(save.ads);
  }

  /** safety: what the age screen allows (child-safe ads for younger players). */
  async init(safety: AdSafety) {
    if (Capacitor.isNativePlatform()) {
      const { AdMobProvider } = await import('./native');
      this.provider = new AdMobProvider();
    } else {
      this.provider = new WebAdProvider();
    }
    try {
      await this.provider.init(safety);
    } catch (e) {
      console.warn('[ads] init failed, falling back to simulated ads', e);
      this.provider = new WebAdProvider();
    }
  }

  get providerName() {
    return this.provider?.name ?? 'none';
  }

  /** Show a "Privacy choices" button in Settings (required for players under GDPR). */
  get privacyOptionsRequired(): boolean {
    return !!this.provider?.privacyOptionsRequired && !!this.provider.showPrivacyOptions;
  }

  async showPrivacyOptions() {
    await this.provider?.showPrivacyOptions?.();
  }

  /** Rewarded: always opt-in. Returns true if the reward should be granted. */
  async rewarded(placement: RewardedPlacement): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    try {
      const ok = await this.provider.showRewarded(placement);
      if (ok) {
        this.policy.onRewardedShown(Date.now());
        this.save.stats.rewardedViews++;
        persist(this.save);
      }
      return ok;
    } finally {
      this.busy = false;
    }
  }

  /** Call after each completed level, before starting the next one. True when an ad was shown. */
  async maybeInterstitial(levelNumber: number): Promise<boolean> {
    this.policy.onLevelCompleted();
    const now = Date.now();
    let shown = false;
    if (!this.busy && this.policy.canShowInterstitial(levelNumber, now)) {
      this.busy = true;
      try {
        if (await this.provider.showInterstitial('level_end')) {
          this.policy.onInterstitialShown(Date.now());
          this.save.stats.interstitials++;
          shown = true;
        }
      } finally {
        this.busy = false;
      }
    }
    persist(this.save);
    return shown;
  }

  async screen(name: string) {
    if (!this.provider) return;
    if (this.policy.showBanner(name)) await this.provider.showBanner();
    else await this.provider.hideBanner();
  }

  onPurchase(removesAds: boolean) {
    this.policy.onPurchase(Date.now(), removesAds);
    persist(this.save);
    void this.provider.hideBanner();
  }
}
