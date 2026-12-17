import { AD_RULES, AD_TEST_MODE, REMOTE_CONFIG_URL } from '../config';

/**
 * Settings the app reads at startup from a JSON file (config/remote.json in the GitHub repo by
 * default), so they can be changed without releasing a new version. Edit the file on GitHub:
 * players pick up the new values the next time they open the game (GitHub caches it ~5 min).
 *  - interstitialEveryLevels: show a full-screen ad after every N completed levels (default 3)
 *  - interstitialFirstLevel:  no full-screen ad before this level number is completed (default 10)
 *  - interstitialCooldownSec: at least this many seconds between two full-screen ads (default 90)
 * Players who bought No Ads (or the Starter Pack) never see these ads.
 */
export interface RemoteConfig {
  interstitialEveryLevels?: number;
  interstitialFirstLevel?: number;
  interstitialCooldownSec?: number;
}

/** Allowed range per setting; a value outside it (or not a whole number) is ignored. */
const LIMITS: Record<keyof RemoteConfig, [number, number]> = {
  interstitialEveryLevels: [1, 100],
  interstitialFirstLevel: [1, 1000],
  interstitialCooldownSec: [0, 3600],
};

const KEY = 'mosaic_rush_remote_v1';

/** Keep only known, sane values. */
export function sanitize(raw: unknown): RemoteConfig {
  const out: RemoteConfig = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of Object.keys(LIMITS) as (keyof RemoteConfig)[]) {
    const v = (raw as Record<string, unknown>)[k];
    const [lo, hi] = LIMITS[k];
    if (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi) out[k] = v;
  }
  return out;
}

/** Apply settings to the live ad rules. `?adtest=1` keeps its own fast test values. */
export function applyRemoteConfig(raw: unknown, rules = AD_RULES): RemoteConfig {
  const c = sanitize(raw);
  if (AD_TEST_MODE) return c;
  if (c.interstitialEveryLevels !== undefined) rules.interstitial.minLevelsBetween = c.interstitialEveryLevels;
  if (c.interstitialFirstLevel !== undefined) rules.interstitial.minLevel = c.interstitialFirstLevel;
  if (c.interstitialCooldownSec !== undefined) rules.interstitial.cooldownSec = c.interstitialCooldownSec;
  return c;
}

/**
 * Use the last downloaded settings right away, then fetch fresh ones in the background.
 * Offline or on any error the built-in defaults (or the last good download) stay in effect.
 */
export async function loadRemoteConfig(url = REMOTE_CONFIG_URL, fetchFn: typeof fetch = fetch): Promise<void> {
  try {
    const cached = localStorage.getItem(KEY);
    if (cached) applyRemoteConfig(JSON.parse(cached));
  } catch {
    /* no storage or bad cache: keep defaults */
  }
  if (!url) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetchFn(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) return;
    const c = applyRemoteConfig(await res.json());
    try {
      localStorage.setItem(KEY, JSON.stringify(c));
    } catch {
      /* ignore */
    }
  } catch {
    /* offline: keep what we have */
  } finally {
    clearTimeout(timer);
  }
}
