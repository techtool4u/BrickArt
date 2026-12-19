/**
 * Neutral age screen (Google Play Families policy for apps that also target teens).
 * The player picks a birth year once; the answer only changes which ads may be shown.
 */

export type AgeGroup = 'child' | 'teen' | 'adult';

export interface AdSafety {
  /** COPPA: treat the request as directed at a child (no personalised ads). */
  childDirected: boolean;
  /** GDPR: the player is under the age of digital consent in Europe (16 at most). */
  underAgeOfConsent: boolean;
  /** Highest ad content rating allowed. */
  maxRating: 'General' | 'ParentalGuidance' | 'Teen' | 'MatureAudience';
}

const KEY = 'mosaic_rush_age_v1';

/** Age the player turns this year: a safe estimate, since we never ask for the day. */
export function ageGroup(birthYear: number, now = new Date()): AgeGroup {
  const age = now.getFullYear() - birthYear - 1; // assume the birthday hasn't come yet
  if (age < 13) return 'child';
  if (age < 16) return 'teen';
  return 'adult';
}

export function adSafety(group: AgeGroup | null): AdSafety {
  switch (group) {
    case 'child':
      return { childDirected: true, underAgeOfConsent: true, maxRating: 'General' };
    case 'teen':
      return { childDirected: false, underAgeOfConsent: true, maxRating: 'ParentalGuidance' };
    case 'adult':
      return { childDirected: false, underAgeOfConsent: false, maxRating: 'MatureAudience' };
    default:
      // not answered yet: be as careful as for a teen
      return { childDirected: false, underAgeOfConsent: true, maxRating: 'ParentalGuidance' };
  }
}

export function loadBirthYear(store: Pick<Storage, 'getItem'> = localStorage): number | null {
  const y = Number(store.getItem(KEY));
  return Number.isInteger(y) && y > 1900 ? y : null;
}

export function saveBirthYear(year: number, store: Pick<Storage, 'setItem'> = localStorage) {
  store.setItem(KEY, String(year));
}
