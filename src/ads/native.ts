import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  type MaxAdContentRating,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';
import { Capacitor } from '@capacitor/core';
import { ADMOB } from '../config';
import type { AdSafety } from '../meta/age';
import type { AdProvider, InterstitialPlacement, RewardedPlacement } from './types';

/** Height of the bottom system bar (Android navigation bar / iPhone home indicator) in CSS px. */
function bottomInset(): number {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;bottom:0;height:0;padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden';
  document.body.appendChild(probe);
  const px = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
  probe.remove();
  return Math.round(px);
}

/** Tell the page how much room the banner takes, so the home screen never sits under it. */
export function setBannerSpace(px: number) {
  document.documentElement.style.setProperty('--banner-h', `${Math.max(0, Math.round(px))}px`);
}

/** Android + iOS ads through Google AdMob (add mediation adapters later, e.g. AppLovin MAX). */
export class AdMobProvider implements AdProvider {
  readonly name = 'admob';
  private ids = Capacitor.getPlatform() === 'ios' ? ADMOB.ios : ADMOB.android;
  private bannerVisible = false;
  /** bottom system-bar height; the plugin already lifts the banner above it */
  private inset = 0;
  private listening = false;
  privacyOptionsRequired = false;
  private underAge = true;

  /** Keep the reserved space equal to the banner's real (adaptive) height. */
  private async listen() {
    if (this.listening) return;
    this.listening = true;
    await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => {
      if (this.bannerVisible) setBannerSpace(size.height > 0 ? size.height + this.inset : 0);
    });
    await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, () => setBannerSpace(0));
  }

  async init(safety: AdSafety) {
    this.underAge = safety.underAgeOfConsent;
    // iOS App Tracking Transparency prompt (required before personalized ads on iOS 14.5+)
    if (Capacitor.getPlatform() === 'ios') {
      const t = await AdMob.trackingAuthorizationStatus();
      if (t.status === 'notDetermined') await AdMob.requestTrackingAuthorization();
    }
    // Families policy: child-safe settings for players the age screen marks as younger
    await AdMob.initialize({
      initializeForTesting: ADMOB.isTesting,
      tagForChildDirectedTreatment: safety.childDirected,
      tagForUnderAgeOfConsent: safety.underAgeOfConsent,
      maxAdContentRating: safety.maxRating as MaxAdContentRating,
    });
    // GDPR / US-state consent through Google's UMP SDK
    try {
      const info = await AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: safety.underAgeOfConsent });
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
        await AdMob.showConsentForm();
      }
      await this.refreshPrivacyOptions();
    } catch (e) {
      console.warn('[ads] consent flow failed', e);
    }
  }

  /** Ask UMP whether this player needs a "Privacy choices" entry point in Settings. */
  private async refreshPrivacyOptions() {
    const info = await AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: this.underAge });
    this.privacyOptionsRequired = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
  }

  async showPrivacyOptions() {
    try {
      await AdMob.showPrivacyOptionsForm();
      await this.refreshPrivacyOptions();
    } catch (e) {
      console.warn('[ads] privacy options form failed', e);
    }
  }

  async showInterstitial(_p: InterstitialPlacement) {
    try {
      await AdMob.prepareInterstitial({ adId: this.ids.interstitial, isTesting: ADMOB.isTesting });
      await AdMob.showInterstitial();
      return true;
    } catch (e) {
      console.warn('[ads] interstitial failed', e);
      return false;
    }
  }

  async showRewarded(_p: RewardedPlacement) {
    let rewarded = false;
    const sub = await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
      rewarded = true;
    });
    try {
      await AdMob.prepareRewardVideoAd({ adId: this.ids.rewarded, isTesting: ADMOB.isTesting });
      const item = await AdMob.showRewardVideoAd();
      return rewarded || (!!item && item.amount > 0);
    } catch (e) {
      console.warn('[ads] rewarded failed', e);
      return false;
    } finally {
      await sub.remove();
    }
  }

  async showBanner() {
    if (this.bannerVisible) return;
    try {
      await this.listen();
      // The plugin places the banner above the navigation bar / home indicator itself
      // (Android: system-bar insets, iOS: safe area), so no extra margin is passed. The page
      // reserves banner height + that bar so the home screen ends exactly above the banner.
      this.inset = bottomInset();
      this.bannerVisible = true;
      // reserve a standard height until the SDK reports the real adaptive size
      setBannerSpace(60 + this.inset);
      await AdMob.showBanner({
        adId: this.ids.banner,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: ADMOB.isTesting,
      });
    } catch (e) {
      this.bannerVisible = false;
      setBannerSpace(0);
      console.warn('[ads] banner failed', e);
    }
  }

  async hideBanner() {
    if (!this.bannerVisible) return;
    this.bannerVisible = false;
    setBannerSpace(0);
    await AdMob.removeBanner().catch(() => {});
  }
}
