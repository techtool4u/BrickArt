import { ADSENSE_CLIENT } from '../config';
import type { AdProvider, InterstitialPlacement, RewardedPlacement } from './types';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
    adBreak?: (o: Record<string, unknown>) => void;
    adConfig?: (o: Record<string, unknown>) => void;
  }
}

/**
 * Web ads.
 *  - With VITE_ADSENSE_CLIENT set: Google AdSense "H5 Games Ads" (Ad Placement API),
 *    which supports rewarded ads and between-level interstitials for web games.
 *  - Without it (local dev / prototype): a simulated ad overlay so every placement can be tested.
 */
export class WebAdProvider implements AdProvider {
  readonly name: string;
  private h5 = !!ADSENSE_CLIENT;

  constructor() {
    this.name = this.h5 ? 'h5-games-ads' : 'simulated';
  }

  async init() {
    if (!this.h5) return;
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADSENSE_CLIENT)}`;
    s.crossOrigin = 'anonymous';
    s.dataset.adFrequencyHint = '90s';
    if (import.meta.env?.DEV) s.dataset.adbreakTest = 'on';
    document.head.appendChild(s);
    window.adsbygoogle = window.adsbygoogle || [];
    window.adBreak = window.adConfig = (o) => window.adsbygoogle!.push(o);
    window.adConfig({ preloadAdBreaks: 'on', sound: 'on' });
  }

  showInterstitial(placement: InterstitialPlacement): Promise<boolean> {
    if (!this.h5) return simulateAd('interstitial', 3);
    return new Promise((resolve) => {
      let shown = false;
      window.adBreak!({
        type: 'next',
        name: placement,
        beforeAd: () => (shown = true),
        adBreakDone: () => resolve(shown),
      });
    });
  }

  showRewarded(placement: RewardedPlacement): Promise<boolean> {
    if (!this.h5) return simulateAd('rewarded', 5);
    return new Promise((resolve) => {
      let earned = false;
      window.adBreak!({
        type: 'reward',
        name: placement,
        beforeReward: (showAdFn: () => void) => showAdFn(),
        adViewed: () => (earned = true),
        adDismissed: () => (earned = false),
        adBreakDone: () => resolve(earned),
      });
    });
  }

  async showBanner() {
    const slot = document.getElementById('banner-slot');
    if (!slot || slot.childElementCount) return;
    slot.hidden = false;
    // H5 Games Ads has no banner format; use a mock here, or an AdSense display unit in production.
    slot.innerHTML = `<div class="mock-banner">AD · banner 320×50 <small>(test)</small></div>`;
    document.documentElement.style.setProperty('--banner-h', `${slot.offsetHeight}px`);
  }

  async hideBanner() {
    const slot = document.getElementById('banner-slot');
    if (slot) {
      slot.hidden = true;
      slot.innerHTML = '';
      document.documentElement.style.setProperty('--banner-h', '0px');
    }
  }
}

/** Full-screen fake ad with a countdown. Rewarded ads only pay out if watched to the end. */
function simulateAd(kind: 'interstitial' | 'rewarded', seconds: number): Promise<boolean> {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'sim-ad';
    el.innerHTML = `
      <div class="sim-ad-top"><span class="sim-ad-label">Ad · ${kind === 'rewarded' ? 'Rewarded video' : 'Interstitial'} (simulated)</span>
      <button class="sim-ad-close" disabled>${seconds}</button></div>
      <div class="sim-ad-body"><div class="sim-ad-logo">🎨</div><div>Your ad here</div>
      <small>Real ads: AdMob on Android/iOS, H5 Games Ads on web</small></div>`;
    document.body.appendChild(el);
    const btn = el.querySelector<HTMLButtonElement>('.sim-ad-close')!;
    let left = seconds;
    let complete = false;
    const timer = setInterval(() => {
      left--;
      if (left <= 0) {
        clearInterval(timer);
        complete = true;
        btn.disabled = false;
        btn.textContent = '✕';
      } else btn.textContent = String(left);
    }, 1000);
    // The close button unlocks when the countdown ends; a rewarded ad only pays if it finished.
    btn.addEventListener('click', () => {
      clearInterval(timer);
      el.remove();
      resolve(kind === 'interstitial' ? true : complete);
    });
  });
}
