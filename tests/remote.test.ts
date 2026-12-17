import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AdPolicy, defaultAdState } from '../src/ads/policy';
import { AD_RULES } from '../src/config';
import { applyRemoteConfig, sanitize } from '../src/meta/remote';

const rules = () => structuredClone(AD_RULES);
const T0 = Date.UTC(2026, 0, 1);

describe('remote ad settings', () => {
  it('default: a full-screen ad after every 3 completed levels', () => {
    expect(AD_RULES.interstitial.minLevelsBetween).toBe(3);
    const p = new AdPolicy(defaultAdState(T0), rules());
    const t = T0 + 60 * 60_000;
    let shown = 0;
    for (let level = 1; level <= 30; level++) {
      p.onLevelCompleted();
      if (p.canShowInterstitial(level, t + level * 10 * 60_000)) {
        p.onInterstitialShown(t + level * 10 * 60_000);
        shown++;
      }
    }
    // levels 10..30 with one ad every 3 levels: after 12, 15, 18, 21, 24, 27, 30
    expect(shown).toBe(7);
  });

  it('the file in the repo is valid and matches the built-in defaults', () => {
    const file = JSON.parse(readFileSync('config/remote.json', 'utf8'));
    expect(sanitize(file)).toEqual(file);
    expect(file.interstitialEveryLevels).toBe(AD_RULES.interstitial.minLevelsBetween);
    expect(file.interstitialFirstLevel).toBe(AD_RULES.interstitial.minLevel);
  });

  it('applies valid values and ignores bad ones', () => {
    const r = rules();
    applyRemoteConfig({ interstitialEveryLevels: 5, interstitialFirstLevel: 0, interstitialCooldownSec: 'x', other: 1 }, r);
    expect(r.interstitial.minLevelsBetween).toBe(5);
    expect(r.interstitial.minLevel).toBe(AD_RULES.interstitial.minLevel);
    expect(r.interstitial.cooldownSec).toBe(AD_RULES.interstitial.cooldownSec);
    applyRemoteConfig(null, r);
    applyRemoteConfig({ interstitialEveryLevels: 2.5 }, r);
    expect(r.interstitial.minLevelsBetween).toBe(5);
  });
});
