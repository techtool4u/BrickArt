export type RewardedPlacement = 'win_x3' | 'continue_slot' | 'free_coins' | 'free_life' | 'free_booster';
export type InterstitialPlacement = 'level_end';

export interface AdProvider {
  readonly name: string;
  init(): Promise<void>;
  /** Resolves true when the ad was shown. */
  showInterstitial(placement: InterstitialPlacement): Promise<boolean>;
  /** Resolves true only when the user earned the reward (watched to the end). */
  showRewarded(placement: RewardedPlacement): Promise<boolean>;
  showBanner(): Promise<void>;
  hideBanner(): Promise<void>;
}
