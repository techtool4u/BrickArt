/**
 * Central configuration. Ad frequency can be changed without an app update through
 * config/remote.json (see src/meta/remote.ts); the values here are the built-in defaults.
 */
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
/** `?adtest=1` lowers ad thresholds so every placement can be tried in the first minutes. */
export const AD_TEST_MODE = params.get('adtest') === '1';

export const GAME_TITLE = 'Mosaic Rush';

/** Public privacy policy, on the game's website (repo techtool4u/techtool4u.github.io). */
export const PRIVACY_URL = 'https://techtool4u.github.io/privacy.html';

const env0 = (import.meta.env ?? {}) as Record<string, string | undefined>;
/** Where the app reads its remote settings (set VITE_REMOTE_CONFIG_URL to '' to turn it off). */
export const REMOTE_CONFIG_URL = env0.VITE_REMOTE_CONFIG_URL ?? 'https://raw.githubusercontent.com/techtool4u/BrickArt/main/config/remote.json';

export const AD_RULES = {
  interstitial: {
    minLevel: AD_TEST_MODE ? 1 : 10, // never before this level number is completed
    minSecondsSinceInstall: AD_TEST_MODE ? 0 : 180,
    minLevelsBetween: 3, // full-screen ad after every 3 completed levels (remote: interstitialEveryLevels)
    cooldownSec: AD_TEST_MODE ? 10 : 90,
    graceAfterRewardedSec: 60, // no interstitial right after a rewarded ad or purchase
  },
  rewarded: {
    freeCoinsPerDay: 5,
    continuesPerLevel: 1,
  },
  banner: { homeOnly: true },
};

const env = (import.meta.env ?? {}) as Record<string, string | undefined>;

/**
 * Real ads are only requested when the build sets VITE_ADS_LIVE=1 (release builds).
 * Every other build uses Google's official TEST ids, which are safe to tap and never pay out.
 * Never tap your own live ads: it can get the AdMob account suspended.
 */
export const ADS_LIVE = env.VITE_ADS_LIVE === '1';

const TEST_ADMOB = {
  android: {
    banner: 'ca-app-pub-3940256099942544/9214589741',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  ios: {
    banner: 'ca-app-pub-3940256099942544/2435281174',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
    rewarded: 'ca-app-pub-3940256099942544/1712485313',
  },
};

/**
 * Ad unit ids from AdMob (Apps -> your app -> Ad units). Set them as build variables:
 *   VITE_ADMOB_ANDROID_BANNER, VITE_ADMOB_ANDROID_INTERSTITIAL, VITE_ADMOB_ANDROID_REWARDED
 *   VITE_ADMOB_IOS_BANNER,     VITE_ADMOB_IOS_INTERSTITIAL,     VITE_ADMOB_IOS_REWARDED
 * The AdMob *app* ids live in android/app/build.gradle (ADMOB_APP_ID_ANDROID) and ios/App/App/Info.plist.
 */
/** Ad unit ids look like ca-app-pub-<digits>/<digits>; anything else falls back to the test unit. */
export const isAdUnitId = (v: string | undefined): v is string => !!v && /^ca-app-pub-\d+\/\d+$/.test(v.trim());
const pick = (live: string | undefined, test: string) => (ADS_LIVE && isAdUnitId(live) ? live.trim() : test);
export const ADMOB = {
  android: {
    banner: pick(env.VITE_ADMOB_ANDROID_BANNER, TEST_ADMOB.android.banner),
    interstitial: pick(env.VITE_ADMOB_ANDROID_INTERSTITIAL, TEST_ADMOB.android.interstitial),
    rewarded: pick(env.VITE_ADMOB_ANDROID_REWARDED, TEST_ADMOB.android.rewarded),
  },
  ios: {
    banner: pick(env.VITE_ADMOB_IOS_BANNER, TEST_ADMOB.ios.banner),
    interstitial: pick(env.VITE_ADMOB_IOS_INTERSTITIAL, TEST_ADMOB.ios.interstitial),
    rewarded: pick(env.VITE_ADMOB_IOS_REWARDED, TEST_ADMOB.ios.rewarded),
  },
  isTesting: !ADS_LIVE,
};

/**
 * RevenueCat *public* SDK keys (Project settings -> API keys): "goog_..." for Android and
 * "appl_..." for iOS. They are meant to ship inside the app. Never put the secret key here.
 * Without a key the app falls back to the simulated prototype store.
 */
/** Set to 1 by the signed release (Play/App Store) build in CI. */
export const RELEASE_BUILD = env.VITE_RELEASE_BUILD === '1';

/**
 * RevenueCat Test Store keys ("test_...") make the SDK show "Wrong API Key" and close the app in
 * store builds. Release builds therefore drop them and use the simulated store until a real
 * "goog_..." / "appl_..." key is set.
 */
export const usableRcKey = (key: string | undefined, release: boolean): string => {
  const k = (key ?? '').trim();
  return release && k.startsWith('test_') ? '' : k;
};

export const REVENUECAT = {
  androidKey: usableRcKey(env.VITE_RC_ANDROID_KEY, RELEASE_BUILD),
  iosKey: usableRcKey(env.VITE_RC_IOS_KEY, RELEASE_BUILD),
  /** entitlement that removes ads (RevenueCat -> Entitlements) */
  noAdsEntitlement: env.VITE_RC_NO_ADS_ENTITLEMENT ?? 'no_ads',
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
  /** daily login gift, days 1-7 of the streak (then it starts again); day 7 adds a booster */
  dailyGiftCoins: [50, 75, 100, 150, 200, 250, 400],
  dailyGiftDay7Booster: 'paint' as const,
};
