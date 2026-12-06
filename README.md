# Mosaic Rush (BrickArt prototype)

A color-sorting box puzzle with collectible pixel-art pictures, for **Android, iOS and Web**, with
ads and in-app purchases built in. Tap boxes to send their beads around a conveyor into the box of
the right color. Clear the pile, finish the pictures, and don't jam the conveyor!

Design, monetization and marketing plan: [`docs/GAME_DESIGN.md`](docs/GAME_DESIGN.md) ·
UI mockups: [`docs/mockups/`](docs/mockups) · Prototype screenshots: [`docs/screenshots/`](docs/screenshots)

| Sorting level | Picture level | Win (rewarded ×3) | Jam (continue offers) |
|---|---|---|---|
| ![](docs/screenshots/game.png) | ![](docs/screenshots/picture.png) | ![](docs/screenshots/win.png) | ![](docs/screenshots/fail.png) |

## What's in the prototype

- **Core loop:** each level is a pile of **boxes**. A box has a frame color and is full of beads of *other* colors. Tap an uncovered box: its beads ride the **conveyor** around the board, and the emptied box now waits for beads of **its frame color**. When it's full, it clears and uncovers the boxes underneath. Some boxes are two-color, split down the middle. The conveyor has limited space (the counter on the loader). If it fills with beads that have no open box to go to, it **jams** and you lose.
- **Picture levels** (level 5, then every 4th level): one-color boxes pour their beads into a pixel-art picture that **fills from the bottom up**. A cell only accepts a bead once the cell below it is filled, and the open cells are outlined. Each finished picture goes to your **gallery**. Level 5 is a gentle introduction, and later picture levels can jam like any other. The daily puzzle is a picture level too.
- **Gentle start:** level 1 is two boxes that swap colors, level 2 is four boxes, level 3 brings stacking, two-color boxes come from level 7, and the first Hard level is 15.
- **Fair levels:** every level is played by a reference "careful player" bot (`src/game/solver.ts`) at four tapping speeds before it is used. If the bot can't win, the level is regenerated with gradually easier settings: less disorder, a longer conveyor, then a lower pile. Checked for levels 1–200. Tests also check that mindless tapping jams most later levels.
- Combos, 3-star rating, 1×/2×/3× speed, coaching tips on the first levels.
- **Endless levels:** sorting levels are generated without end and get gradually harder; every 5th level from 15 is *Hard* and every 10th is a *Boss*. From level 11 a rotating **level type** keeps them varied: *Tall Pile* (stacked four high), *Rainbow Rush* (every color), *Two-Tone* (mostly split boxes) and *Big Boxes* (chunky 3×3 boxes).
- **45 original pixel-art pictures** (animals, food, ocean, night, toys…), so picture levels don't repeat until level 185. The map has a new named world every 20 levels (Candy Coast, Pixel Safari, Bubble Bay…).
- **Boosters:** Shuffle (mixes the beads in all uncovered boxes), +5 Belt (more conveyor space), Fill (fills 6 open slots instantly).
- **Meta:** level map, lives with a refill timer, coins, daily login streak, Daily Puzzle (2× rewards), Gallery with albums and image sharing.
- **Ads** (see below) and a **prototype shop** (Starter Pack, No Ads, Rescue Pack, coin packs). Purchases are simulated.
- Haptics (Capacitor) and synthesized sound effects. No audio files are needed.

## Ads: where and when

| Placement | Format | Rule |
|---|---|---|
| Win screen "Claim ×3" | Rewarded | opt-in |
| Fail screen "Free +5 conveyor space" and the green **+5 AD** button on the conveyor bar | Rewarded | 1 per level |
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

> **Real ads and payments:** follow [`docs/LAUNCH_CHECKLIST.md`](docs/LAUNCH_CHECKLIST.md). You add your AdMob IDs and RevenueCat public keys as GitHub variables; nothing secret goes in the code. Debug builds always use Google's test ads. Real ads switch on only in the signed release build with `ADS_LIVE=1`. Purchases go through **RevenueCat** (Google Play / App Store) when a key is set; otherwise the simulated store is used.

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
