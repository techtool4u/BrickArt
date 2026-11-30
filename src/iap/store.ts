/**
 * In-app purchase catalog + a prototype store.
 *
 * The prototype simulates purchases with a confirm dialog. For production:
 *  - Android/iOS: RevenueCat (@revenuecat/purchases-capacitor) or cordova-plugin-purchase,
 *    with server-side receipt validation.
 *  - Web: Stripe Checkout / Payment Links.
 * Only `purchase()` needs replacing; the grant logic stays the same.
 */
export interface Product {
  id: string;
  title: string;
  desc: string;
  price: string;
  icon: string;
  tag?: string;
  removesAds?: boolean;
  grant: { coins?: number; boosters?: number; noAds?: boolean; lives?: number };
}

export const PRODUCTS: Product[] = [
  { id: 'starter_pack', title: 'Starter Pack', desc: '5,000 coins · 2 of every booster · No Ads', price: '$1.99', icon: '🎁', tag: '800% VALUE', removesAds: true, grant: { coins: 5000, boosters: 2, noAds: true } },
  { id: 'no_ads', title: 'No Ads', desc: 'Removes banners & interstitials forever. Rewarded videos stay optional.', price: '$4.99', icon: '🚫', removesAds: true, grant: { noAds: true } },
  { id: 'rescue_pack', title: 'Rescue Pack', desc: '+15 conveyor space now, 2 of every booster, 1,000 coins', price: '$1.99', icon: '💎', grant: { coins: 1000, boosters: 2 } },
  { id: 'coins_1000', title: '1,000 coins', desc: '', price: '$0.99', icon: '🪙', grant: { coins: 1000 } },
  { id: 'coins_3200', title: '3,200 coins', desc: '', price: '$2.99', icon: '💰', grant: { coins: 3200 } },
  { id: 'coins_6000', title: '6,000 coins', desc: '', price: '$4.99', icon: '💰', tag: 'POPULAR', grant: { coins: 6000 } },
  { id: 'coins_13000', title: '13,000 coins', desc: '', price: '$9.99', icon: '👜', grant: { coins: 13000 } },
  { id: 'coins_28000', title: '28,000 coins', desc: '', price: '$19.99', icon: '🧳', tag: '+20%', grant: { coins: 28000 } },
  { id: 'coins_75000', title: '75,000 coins', desc: '', price: '$49.99', icon: '🏦', tag: 'BEST VALUE', grant: { coins: 75000 } },
];

export function product(id: string): Product {
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p) throw new Error('unknown product ' + id);
  return p;
}

/** Prototype purchase: asks for confirmation instead of charging. */
export async function purchase(p: Product, confirmFn: (msg: string) => Promise<boolean>): Promise<boolean> {
  return confirmFn(`Prototype store — no real charge.\n\nSimulate buying “${p.title}” for ${p.price}?`);
}
