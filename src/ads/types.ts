import type { AdSafety } from '../meta/age';

export type RewardedPlacement = 'win_x3' | 'continue_slot' | 'free_coins' | 'free_life' | 'free_booster' | 'daily_x2' | 'spin';
export type InterstitialPlacement = 'level_end';

export interface AdProvider {
  readonly name: string;
  init(safety: AdSafety): Promise<void>;
  /** Resolves true when the ad was shown. */
  showInterstitial(placement: InterstitialPlacement): Promise<boolean>;
  /** Resolves true only when the user earned the reward (watched to the end). */
  showRewarded(placement: RewardedPlacement): Promise<boolean>;
  showBanner(): Promise<void>;
  hideBanner(): Promise<void>;
  /** True when the player's region requires a way to change their ad consent later (GDPR). */
  readonly privacyOptionsRequired?: boolean;
  /** Reopen Google's consent form so the player can change or withdraw consent. */
  showPrivacyOptions?(): Promise<void>;
}
