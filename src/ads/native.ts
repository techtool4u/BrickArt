import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPosition,
  BannerAdSize,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';
import { Capacitor } from '@capacitor/core';
import { ADMOB } from '../config';
import type { AdProvider, InterstitialPlacement, RewardedPlacement } from './types';

/** Android + iOS ads through Google AdMob (add mediation adapters later, e.g. AppLovin MAX). */
export class AdMobProvider implements AdProvider {
  readonly name = 'admob';
  private ids = Capacitor.getPlatform() === 'ios' ? ADMOB.ios : ADMOB.android;
  private bannerVisible = false;

  async init() {
    // iOS App Tracking Transparency prompt (required before personalized ads on iOS 14.5+)
    if (Capacitor.getPlatform() === 'ios') {
      const t = await AdMob.trackingAuthorizationStatus();
      if (t.status === 'notDetermined') await AdMob.requestTrackingAuthorization();
    }
    await AdMob.initialize({ initializeForTesting: ADMOB.isTesting });
    // GDPR / US-state consent through Google's UMP SDK
    try {
      const info = await AdMob.requestConsentInfo();
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
        await AdMob.showConsentForm();
      }
    } catch (e) {
      console.warn('[ads] consent flow failed', e);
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
      await AdMob.showBanner({
        adId: this.ids.banner,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: ADMOB.isTesting,
      });
      this.bannerVisible = true;
    } catch (e) {
      console.warn('[ads] banner failed', e);
    }
  }

  async hideBanner() {
    if (!this.bannerVisible) return;
    this.bannerVisible = false;
    await AdMob.removeBanner().catch(() => {});
  }
}
