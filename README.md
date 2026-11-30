# Mosaic Rush (BrickArt prototype)

A relaxing color-match pixel-art puzzle for **Android, iOS and Web**, with ads and in-app
purchases built in. You tap colored bead pieces, they ride a conveyor around the picture, and
each bead snaps into a matching cell. Keep a free tray slot, or you're stuck!

Design, monetization and marketing plan: [`docs/GAME_DESIGN.md`](docs/GAME_DESIGN.md) ·
UI mockups: [`docs/mockups/`](docs/mockups) · Prototype screenshots: [`docs/screenshots/`](docs/screenshots)

| Home | Gameplay | Win (rewarded ×3) | Fail (continue offers) |
|---|---|---|---|
| ![](docs/screenshots/home.png) | ![](docs/screenshots/game.png) | ![](docs/screenshots/win.png) | ![](docs/screenshots/fail.png) |

## What's in the prototype

- **Core loop:** beads stack from the bottom up, so each column only accepts its lowest empty cell (these cells glow). A tapped piece whose color doesn't fit yet **waits in the tray**. The tray has 5 slots (4 on hard levels), and 5 waiting pieces means game over. Mindless tapping fails, so you have to read the board. Also: combos, 3-star rating, 1×/2×/3× speed, coaching tips on the first levels.
- **Fair levels:** every generated level is played by a reference "careful player" bot (`src/game/solver.ts`) at both fast and slow tapping speeds before it is shipped, and regenerated if the bot can't win. Tests also check that mindless tapping loses most levels.
- **19 original pixel-art pictures** (hand-made plus procedural). After those, the levels repeat with harder settings, so they never run out. Every 5th level is *Hard* and every 10th is a *Boss*.
- **Boosters:** Magnet (sends stuck pieces back to the pool), Shuffle, +1 Slot, Paint (fills 15 beads instantly).
- **Meta:** level map, lives with a refill timer, coins, daily login streak, Daily Puzzle (2× rewards), Gallery with albums and image sharing.
- **Ads** (see below) and a **prototype shop** (Starter Pack, No Ads, Rescue Pack, coin packs). Purchases are simulated.
- Haptics (Capacitor) and synthesized sound effects. No audio files are needed.

## Ads: where and when

| Placement | Format | Rule |
|---|---|---|
| Win screen "Claim ×3" | Rewarded | opt-in |
| Fail screen "Free +1 Slot" and the green **+1 AD** tray tile | Rewarded | 1 per level |
| Free coins (home rail, shop) | Rewarded | 5 per day |
| Free booster / free life | Rewarded | opt-in |
| Between levels | Interstitial | after level 10; not in the first 3 min; ≥2 levels **and** ≥90 s apart; never within 60 s of a rewarded ad or purchase; never for payers |
| Home screen | Banner | home only, never during gameplay |

All rules live in [`src/config.ts`](src/config.ts) (`AD_RULES`) and are enforced by
[`src/ads/policy.ts`](src/ads/policy.ts), which has unit tests. Buying anything turns off
interstitials and banners. Rewarded ads stay available because players choose to watch them.

**Providers** ([`src/ads/`](src/ads)):
- **Android / iOS:** Google AdMob via `@capacitor-community/admob`. It includes the Google UMP consent form (GDPR) and the iOS App Tracking Transparency prompt.
- **Web:** Google AdSense **H5 Games Ads** (rewarded and interstitial) when `VITE_ADSENSE_CLIENT` is set. Without it, a **simulated ad overlay** is used so every placement can be tested.

> The app ships with **Google's official test ad IDs**. These never pay out. Before release, replace them in
> `src/config.ts`, `android/app/src/main/AndroidManifest.xml` and `ios/App/App/Info.plist`,
> and set `ADMOB.isTesting = false`.

**Test ads quickly:** open the game with `?adtest=1` (e.g. `http://localhost:5173/?adtest=1`).
This drops the interstitial threshold from level 10 to level 1.

## Run it

```bash
npm install
npm run dev        # web version at http://localhost:5173
npm test           # engine, level-solvability and ad-policy tests
npm run build      # production web build in dist/
```

### Android
Requires Android Studio (JDK 21).
```bash
npm run android    # builds web, syncs, opens Android Studio → Run ▶
```

### iOS
Requires a Mac with Xcode 16+. Uses Swift Package Manager, so CocoaPods is not needed.
```bash
npm run ios        # builds web, syncs, opens Xcode → pick a simulator/device → Run ▶
```

### CI (GitHub Actions)
`.github/workflows/ci.yml`, on every push to `main`:
- runs the tests and builds the web version
- **deploys the web version to GitHub Pages**. One-time setup: *Settings → Pages → Source: GitHub Actions*.
- builds an **Android debug APK**, downloadable from the run's *Artifacts*
- builds the **iOS app for the simulator** (unsigned)

For real H5 ads on the deployed web version, add a repository variable `ADSENSE_CLIENT`
(*Settings → Secrets and variables → Actions → Variables*).

## Project structure

```
src/
  game/      engine.ts (rules, pure logic), levels.ts (level generator), art.ts (pixel art)
  ads/       policy.ts (when), native.ts (AdMob), web.ts (H5 Games Ads + simulator), index.ts
  iap/       store.ts (catalog + simulated purchase)
  meta/      save.ts (coins, lives, streak, progress → localStorage)
  ui/        board.ts (canvas renderer + conveyor animation), dom.ts, fx.ts (sound/haptics)
  app.ts     screens: home map, gameplay, win, fail, shop, gallery, settings
android/ ios/   Capacitor native projects
tests/          vitest
docs/           design doc, mockups, screenshots
```

## Next steps toward a release

1. Real IAP: RevenueCat (`@revenuecat/purchases-capacitor`) on mobile, Stripe on web. Only `purchase()` in `src/iap/store.ts` needs replacing.
2. Firebase Analytics, Remote Config (to tune `AD_RULES` and `ECONOMY` without an app update) and Crashlytics, plus an attribution SDK (AppsFlyer or Adjust).
3. Ad mediation (AppLovin MAX or Unity LevelPlay) for higher ad revenue.
4. Season Pass, VIP subscription, clubs/events (shown in the mockups).
5. App icon and splash assets (`npx @capacitor/assets generate`), store listings, privacy policy.
6. More pictures through a PNG → level importer tool.
