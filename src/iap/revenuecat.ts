import { LOG_LEVEL, PRODUCT_CATEGORY, Purchases, type CustomerInfo, type PurchasesStoreProduct } from '@revenuecat/purchases-capacitor';
import { PRODUCTS, type Product, type PurchaseResult, type StoreProvider } from './store';

/**
 * Real purchases on Android (Google Play Billing) and iOS (StoreKit) through RevenueCat.
 * RevenueCat validates every receipt on its servers, so grants here are trustworthy.
 */
export class RevenueCatStore implements StoreProvider {
  readonly name = 'revenuecat';
  readonly real = true;
  private products = new Map<string, PurchasesStoreProduct>();

  constructor(private apiKey: string, private noAdsEntitlement: string) {}

  async init() {
    if (import.meta.env?.DEV) await Purchases.setLogLevel({ level: LOG_LEVEL.DEBUG });
    await Purchases.configure({ apiKey: this.apiKey });
    const { products } = await Purchases.getProducts({
      productIdentifiers: PRODUCTS.map((p) => p.id),
      type: PRODUCT_CATEGORY.NON_SUBSCRIPTION,
    });
    for (const sp of products) this.products.set(sp.identifier, sp);
    const missing = PRODUCTS.filter((p) => !this.products.has(p.id)).map((p) => p.id);
    if (missing.length) console.warn('[iap] products not found in the store yet:', missing.join(', '));
  }

  async prices() {
    const out: Record<string, string> = {};
    for (const [id, sp] of this.products) out[id] = sp.priceString;
    return out;
  }

  async buy(p: Product): Promise<PurchaseResult> {
    const sp = this.products.get(p.id);
    if (!sp) return 'error';
    try {
      await Purchases.purchaseStoreProduct({ product: sp });
      return 'ok';
    } catch (e) {
      const err = e as { userCancelled?: boolean | null; code?: string };
      if (err.userCancelled || err.code === '1') return 'cancelled'; // 1 = PURCHASE_CANCELLED_ERROR
      console.warn('[iap] purchase failed', e);
      return 'error';
    }
  }

  private ownedFrom(info: CustomerInfo): string[] {
    const ids = new Set(info.allPurchasedProductIdentifiers);
    if (info.entitlements.active[this.noAdsEntitlement]) ids.add('no_ads');
    return PRODUCTS.filter((p) => !p.consumable && ids.has(p.id)).map((p) => p.id);
  }

  async owned() {
    const { customerInfo } = await Purchases.getCustomerInfo();
    return this.ownedFrom(customerInfo);
  }

  async restore() {
    const { customerInfo } = await Purchases.restorePurchases();
    return this.ownedFrom(customerInfo);
  }
}
