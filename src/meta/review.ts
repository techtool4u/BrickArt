import { Capacitor } from '@capacitor/core';
import type { SaveData } from './save';

/** When the game asks for a store review. Never rewarded, never a "do you like it?" pre-prompt. */
export const REVIEW_RULES = {
  /** first ask once the player has won this many levels */
  minWins: 8,
  /** only straight after a 3-star win, when the player is happiest */
  stars: 3,
  /** at least this long between asks */
  gapMs: 21 * 24 * 60 * 60 * 1000,
  /** stop asking for good after this many asks */
  maxAsks: 3,
};

/**
 * True when now is a good moment to show the store's review card: enough levels won, a 3-star
 * win just now, no full-screen ad just shown, and not asked recently or too often. Store rules:
 * we never ask "do you like the game?" first and never reward a review; the system card is
 * shown as-is.
 */
export function shouldAskForReview(save: SaveData, stars: number, adJustShown: boolean, now = Date.now()): boolean {
  const r = save.review ?? { asks: 0, lastAt: 0 };
  return (
    save.stats.levelsWon >= REVIEW_RULES.minWins &&
    stars >= REVIEW_RULES.stars &&
    !adJustShown &&
    r.asks < REVIEW_RULES.maxAsks &&
    now - r.lastAt >= REVIEW_RULES.gapMs
  );
}

/**
 * Show the native in-app review card (Google Play / App Store). The operating system decides
 * whether the card actually appears and never tells us whether the player reviewed, so there
 * is nothing to reward. Records the ask; does nothing else on the web version.
 */
export async function askForReview(save: SaveData, now = Date.now()): Promise<boolean> {
  save.review = { asks: (save.review?.asks ?? 0) + 1, lastAt: now };
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const { InAppReview } = await import('@capacitor-community/in-app-review');
    await InAppReview.requestReview();
    return true;
  } catch (e) {
    console.warn('[review] request failed', e);
    return false;
  }
}
