import { Capacitor } from '@capacitor/core';
import type { SaveData } from './save';

/** Ask for a store review after every Nth level won. */
export const REVIEW_EVERY_N_WINS = 3;

/**
 * True when the player has just reached another multiple of N wins and hasn't been asked at
 * this count yet. Store rules: we never ask "do you like the game?" first and never reward a
 * review; the system card is shown as-is.
 */
export function shouldAskForReview(save: SaveData, everyN = REVIEW_EVERY_N_WINS): boolean {
  const wins = save.stats.levelsWon;
  return wins > 0 && wins % everyN === 0 && save.reviewAskedAt !== wins;
}

/**
 * Show the native in-app review card (Google Play / App Store). The operating system decides
 * whether the card actually appears: both stores limit how often a player sees it, so asking
 * every 3 levels never spams anyone. Does nothing on the web version.
 */
export async function askForReview(save: SaveData): Promise<boolean> {
  save.reviewAskedAt = save.stats.levelsWon;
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
