/**
 * Central configuration. In production, mirror these values in Remote Config
 * (Firebase) so ad frequency and prices can be tuned without an app update.
 */
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
/** `?adtest=1` lowers ad thresholds so every placement can be tried in the first minutes. */
export const AD_TEST_MODE = params.get('adtest') === '1';

export const GAME_TITLE = 'Mosaic Rush';

export const AD_RULES = {
  interstitial: {
    minLevel: AD_TEST_MODE ? 1 : 10, // never before this level number is completed
    minSecondsSinceInstall: AD_TEST_MODE ? 0 : 180,
    minLevelsBetween: 2,
    cooldownSec: AD_TEST_MODE ? 10 : 90,
    graceAfterRewardedSec: 60, // no interstitial right after a rewarded ad or purchase
  },
  rewarded: {
    freeCoinsPerDay: 5,
    continuesPerLevel: 1,
  },
  banner: { homeOnly: true },
};

/**
 * Ad unit IDs. The defaults are Google's official TEST ids — they are safe to ship in a
 * prototype and never pay out. Replace them with your own AdMob ids before release.
 */
export const ADMOB = {
  android: {
    appId: 'ca-app-pub-3940256099942544~3347511713',
    banner: 'ca-app-pub-3940256099942544/9214589741',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  ios: {
    appId: 'ca-app-pub-3940256099942544~1458002511',
    banner: 'ca-app-pub-3940256099942544/2435281174',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
    rewarded: 'ca-app-pub-3940256099942544/1712485313',
  },
  isTesting: true,
};

/** Web: Google AdSense "H5 Games Ads" publisher id, e.g. ca-pub-123... Empty = simulated ads. */
export const ADSENSE_CLIENT: string = (import.meta.env?.VITE_ADSENSE_CLIENT as string) || '';

export const ECONOMY = {
  startCoins: 500,
  maxLives: 5,
  lifeRegenMinutes: 30,
  levelCoins: 20,
  rewardedMultiplier: 3,
  freeCoinsAmount: 50,
  continueCoinCost: 900,
  boosterCoinCost: { magnet: 300, shuffle: 200, slot: 400, paint: 500 },
};
