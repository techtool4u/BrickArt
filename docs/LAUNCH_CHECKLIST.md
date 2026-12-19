# Launch checklist: real ads and real payments

The code is ready. Real ads and purchases switch on when you add the IDs below as **GitHub
repository variables and secrets**. Nothing secret goes into the code.

Where: **GitHub → techtool4u/BrickArt → Settings → Secrets and variables → Actions**.

---

## 1. AdMob (done: account created)

In AdMob create **two apps** (Android and iOS; "not published yet" is fine), each with **3 ad units**:
Banner, Interstitial, Rewarded.

Add these **Variables** (they are public IDs, safe to add as variables):

| Variable | Example | Where in AdMob |
|---|---|---|
| `ADMOB_APP_ID_ANDROID` | `ca-app-pub-1234…~5678` | Android app → App settings → App ID |
| `ADMOB_ANDROID_BANNER` | `ca-app-pub-1234…/1111` | Android app → Ad units |
| `ADMOB_ANDROID_INTERSTITIAL` | `ca-app-pub-1234…/2222` | 〃 |
| `ADMOB_ANDROID_REWARDED` | `ca-app-pub-1234…/3333` | 〃 |
| `ADMOB_IOS_BANNER` / `_INTERSTITIAL` / `_REWARDED` | | iOS app → Ad units |
| `ADS_LIVE` | `1` | Set **only when you're ready for real ads**. The signed release build then uses your real units |

- **Debug builds always use Google test ads**, even with the variables set. Never tap your own
  real ads: it can get the AdMob account suspended. Add your phone as a test device in AdMob
  (Settings → Test devices).
- **iOS app ID:** put your iOS AdMob App ID in `ios/App/App/Info.plist` → `GADApplicationIdentifier`.
- **Privacy & messaging:** in AdMob, create a **GDPR** message and a **US states** message. The app
  already shows them through Google's consent SDK.
- **app-ads.txt:** AdMob → Apps → app-ads.txt gives you one line. Publish it at
  `https://YOUR-DOMAIN/app-ads.txt` and use the same domain as the developer website in both stores.
  Without it, ad revenue is much lower.

## 2. RevenueCat (done: account created)

1. Create a **Project**, then add an **Android app** (package `com.techtool4u.brickart`) and an
   **iOS app** (bundle ID from Xcode).
2. **Products:** create these in **Play Console** and **App Store Connect** with exactly these IDs,
   then import them into RevenueCat:

   | Product ID | Type | Suggested price |
   |---|---|---|
   | `no_ads` | One-time (non-consumable) | $4.99 |
   | `starter_pack` | One-time (non-consumable) | $1.99 |
   | `rescue_pack` | Consumable | $1.99 |
   | `coins_1000` | Consumable | $0.99 |
   | `coins_3200` | Consumable | $2.99 |
   | `coins_6000` | Consumable | $4.99 |
   | `coins_13000` | Consumable | $9.99 |
   | `coins_28000` | Consumable | $19.99 |
   | `coins_75000` | Consumable | $49.99 |

   The app shows the store's real, localized prices automatically.
3. **Entitlement:** create one called `no_ads` and attach the products `no_ads` and `starter_pack`.
4. **Connect the stores:**
   - Play: upload a **Google Play service-account JSON**, following RevenueCat's guide
     "Google Play service credentials".
   - Apple: add an **App Store Connect API key** / In-App Purchase key.

   These go **into RevenueCat's dashboard**, never into GitHub or the code.
5. Add these **Variables** (public SDK keys, from RevenueCat → Project settings → API keys):

   | Variable | Looks like |
   |---|---|
   | `RC_ANDROID_KEY` | `goog_…` |
   | `RC_IOS_KEY` | `appl_…` |

   ⚠️ Use the **public** SDK keys only, never the secret key (`sk_…`).

Without these keys the app keeps using the simulated store, so the web version and old builds are unaffected.

## 3. Google Play Console ($25, one-time)

1. Create the app and complete **Payments profile** (bank + tax).
2. Create the products from the table above (Monetize → Products → In-app products).
3. **Data safety** form: declare Advertising ID, purchase history and app interactions; data is
   shared with ad partners. Set the target audience to **13+**.
4. **Testing:**
   - Add yourself under **License testing** so purchases aren't charged.
   - Upload the AAB to the **Internal testing** track.
   - Purchases only work in a build installed from Play (internal testing is fine), not a sideloaded APK.

### Android signing key (needed for the release build)

Create it once on your computer and keep it safe. If you lose it, you can't update the app.

```bash
keytool -genkeypair -v -keystore mosaic-release.jks -alias mosaic -keyalg RSA -keysize 2048 -validity 10000
```

```bash
base64 -w0 mosaic-release.jks > mosaic-release.b64
```

Add these **Secrets** (not variables):

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | contents of `mosaic-release.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `mosaic` |
| `ANDROID_KEY_PASSWORD` | the key password |

After that, every push to `main` builds **`mosaic-rush-release`** (signed `.aab` for Play, plus a
signed `.apk`) in GitHub Actions → the run → Artifacts. Enroll in **Play App Signing** when you
upload the first AAB.

## 4. Apple ($99/year)

1. Apple Developer Program → App Store Connect: sign **Paid Apps agreement** and add bank + tax.
2. Create the app and the products (same IDs), then fill in **App Privacy**.
3. On a Mac:
   1. Run `npm run ios`.
   2. Set your Team and Bundle ID in Xcode.
   3. Put the iOS AdMob App ID in `Info.plist`.
   4. Archive and upload to **TestFlight**.
4. Add **Sandbox testers** to test purchases.

## 5. Before going live

- [x] **App icon & splash:** done. Store icon: `docs/store/play-icon-512.png`. To regenerate, run `npm run icons`, which uses `scripts/make-icons.py`.
- [x] **Privacy policy:** `https://techtool4u.github.io/privacy.html`, on the game's website (repo `techtool4u/techtool4u.github.io`, which also serves `app-ads.txt`). Copy `public/privacy.html` there when it changes. Use this URL in Play Console → App content → Privacy policy. The game links to it from Settings.
- [ ] Add a support email to the policy's Contact section (currently GitHub issues) and to the Play listing
- [ ] **app-ads.txt:** the web build writes it automatically from `ADMOB_APP_ID_ANDROID`. AdMob looks for it at the **root of your developer website's domain**:
  - With a custom domain (e.g. `mosaicrush.com`, pointed at GitHub Pages), it's served at `https://mosaicrush.com/app-ads.txt` ✅
  - With a GitHub Pages address, the root is `https://techtool4u.github.io/`, so the file must be in a repo named `techtool4u.github.io`. Copy the same single line there.
- [ ] Test real purchases with license/sandbox testers: buy, cancel, **Restore purchases**, reinstall → No Ads comes back
- [ ] Test ads on a test device: banner on home, interstitial after level 10, rewarded ×3 / continue
- [ ] Set `ADS_LIVE=1` and build the release
- [ ] Release to a small country first (soft launch), then widen
