/**
 * In-app purchase catalog + store providers.
 *  - Android/iOS with a RevenueCat key: real purchases through Google Play / App Store
 *    (RevenueCat validates receipts and keeps the "no_ads" entitlement across reinstalls).
 *  - Web, or no key configured: a simulated store that asks for confirmation and charges nothing.
 * The product ids below must exist with the SAME ids in Play Console, App Store Connect and RevenueCat.
 */
import { Capacitor } from '@capacitor/core';
import { REVENUECAT } from '../config';

export interface Product {
  id: string;
  title: string;
  desc: string;
  price: string;
  icon: string;
  tag?: string;
  removesAds?: boolean;
  /** consumable = can be bought again (coins, rescue pack); otherwise one-time (no ads, starter pack) */
  consumable?: boolean;
  grant: { coins?: number; boosters?: number; noAds?: boolean; lives?: number };
}

export const PRODUCTS: Product[] = [
  { id: 'starter_pack', title: 'Starter Pack', desc: '5,000 coins · 2 of every booster · No Ads', price: '$1.99', icon: '🎁', tag: '800% VALUE', removesAds: true, grant: { coins: 5000, boosters: 2, noAds: true } },
  { id: 'no_ads', title: 'No Ads', desc: 'Removes banners & interstitials forever. Rewarded videos stay optional.', price: '$4.99', icon: '🚫', removesAds: true, grant: { noAds: true } },
  { id: 'rescue_pack', title: 'Rescue Pack', desc: '+15 conveyor space now, 2 of every booster, 1,000 coins', price: '$1.99', icon: '💎', consumable: true, grant: { coins: 1000, boosters: 2 } },
  { id: 'coins_1000', title: '1,000 coins', desc: '', price: '$0.99', icon: '🪙', consumable: true, grant: { coins: 1000 } },
  { id: 'coins_3200', title: '3,200 coins', desc: '', price: '$2.99', icon: '💰', consumable: true, grant: { coins: 3200 } },
  { id: 'coins_6000', title: '6,000 coins', desc: '', price: '$4.99', icon: '💰', consumable: true, tag: 'POPULAR', grant: { coins: 6000 } },
  { id: 'coins_13000', title: '13,000 coins', desc: '', price: '$9.99', icon: '👜', consumable: true, grant: { coins: 13000 } },
  { id: 'coins_28000', title: '28,000 coins', desc: '', price: '$19.99', icon: '🧳', consumable: true, tag: '+20%', grant: { coins: 28000 } },
  { id: 'coins_75000', title: '75,000 coins', desc: '', price: '$49.99', icon: '🏦', consumable: true, tag: 'BEST VALUE', grant: { coins: 75000 } },
];

export function product(id: string): Product {
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p) throw new Error('unknown product ' + id);
  return p;
}

export type PurchaseResult = 'ok' | 'cancelled' | 'error';

export interface StoreProvider {
  readonly name: string;
  readonly real: boolean;
  init(): Promise<void>;
  /** Localized prices from the store, by product id. */
  prices(): Promise<Record<string, string>>;
  buy(p: Product): Promise<PurchaseResult>;
  /** Ids of one-time products the player owns (used for restore and on start-up). */
  owned(): Promise<string[]>;
  restore(): Promise<string[]>;
}

/** Prototype store: asks for confirmation instead of charging. */
export class SimulatedStore implements StoreProvider {
  readonly name = 'simulated';
  readonly real = false;
  constructor(private confirmFn: (msg: string) => Promise<boolean>) {}
  async init() {}
  async prices() {
    return {};
  }
  async buy(p: Product): Promise<PurchaseResult> {
    const ok = await this.confirmFn(`Prototype store — no real charge.\n\nSimulate buying “${p.title}” for ${p.price}?`);
    return ok ? 'ok' : 'cancelled';
  }
  async owned() {
    return [];
  }
  async restore() {
    return [];
  }
}

/** Pick the store for this platform. RevenueCat is loaded only on native builds with a key. */
export async function createStore(confirmFn: (msg: string) => Promise<boolean>): Promise<StoreProvider> {
  const key = Capacitor.getPlatform() === 'ios' ? REVENUECAT.iosKey : Capacitor.getPlatform() === 'android' ? REVENUECAT.androidKey : '';
  if (Capacitor.isNativePlatform() && key) {
    try {
      const { RevenueCatStore } = await import('./revenuecat');
      const store = new RevenueCatStore(key, REVENUECAT.noAdsEntitlement);
      await store.init();
      return store;
    } catch (e) {
      console.warn('[iap] RevenueCat init failed, using simulated store', e);
    }
  }
  return new SimulatedStore(confirmFn);
}
