# Mosaic Rush — Game Design, Monetization & Marketing Plan

> Working title: **Mosaic Rush** (a placeholder you can change). This is an *original* game in the color-match pixel-art puzzle genre that Brick Factory! is part of. Don't reuse Brick Factory's name, art, levels or look. Also avoid "toy brick with studs" visuals, which can be trade dress owned by brick-toy makers. Mosaic Rush uses glossy **beads** instead.

Mockups: `docs/mockups/01-gameplay.png` … `docs/mockups/07-gallery-daily.png`.

---

## 1. What the reference game does (analysis)

| Element | Brick Factory! (reference) | Why it works | Weakness we can exploit |
|---|---|---|---|
| Core mechanic | Tap colored pieces → they ride a conveyor around a pixel-art picture and fill matching-color cells | Satisfying "fill" visual, almost no learning needed | Repetitive after ~50 levels; few goals beyond "next level" |
| Fail state | Limited tray slots ("Clear the Tray") | Creates tension and a reason to spend | Failing feels random; no clear near-miss feedback |
| Pictures | Pixel-art reveals (duck, abstract shapes) | Curiosity: "what will it be?" | No collection, can't show off finished art |
| Speed toggle | 3× speed | Respects player time | — |
| Boosters | Add slot, extra piece | Money sink | Only 2 boosters, so little strategy |
| Meta | Coins + level counter | Simple | No map, events, social or season, so weak long-term retention |
| Rating | 4.8★, 1.1K ratings (iOS) | Polished feel | Small, new title: room for a better-retaining competitor |

**Takeaway:** the core loop is proven. To win, keep that loop and add a much stronger meta layer: collection, streaks, events, season pass and clubs. That's what drives D30 retention and revenue per user.

---

## 2. Core game loop

```
Pick piece from pool ──► piece goes to Tray ──► Conveyor carries beads ──► beads snap into matching cells
        ▲                                                                              │
        └────── combo / coins / reveal progress ◄───── picture % increases ◄───────────┘
Level complete → stars → rewards (×3 with ad) → album piece → season XP → next level on map
```

**Session target:** 60–120 s per level, 6–10 levels per session, 3–5 sessions/day.

---

## 3. Functional requirements

### 3.1 Gameplay (screen 01)
- **G1** Picture board from 12×12 (early) up to 40×40 (late) bead grid. Empty cells show a faint color dot hint.
- **G2** Conveyor ring around the board, with a launcher at the top. Beads travel clockwise and drop into the first matching empty cell they pass.
- **G3** Piece pool: stacked polyomino pieces (1–5 beads, single color). Only top-layer pieces are tappable; lower layers are dimmed (adds strategy).
- **G4** Tray with 5 slots (6th unlockable by ad/coins). A piece waits in the tray if no matching cells are reachable. Tray full = fail.
- **G5** Combo system: consecutive pieces placed without a tray wait → combo ×2…×10, coin bonus, screen shake and sound pitch-up.
- **G6** Star progress bar (3 thresholds, based on combos / tray efficiency).
- **G7** Boosters: **Magnet** (pull all beads of one color), **Shuffle** (reshuffle pool), **+1 Slot**, **Rainbow** (wildcard piece). Unlock one at a time, levels 8 / 15 / 25 / 40, with a free tutorial use.
- **G8** Speed toggle 1×/2×/3×.
- **G9** Level types: Normal, **Hard** (fewer slots), **Boss Art** (big picture, chest reward, every 10 levels), **Timed** (events only).
- **G10** Haptics + ASMR "click" sound when beads snap in (a big part of the satisfaction).

### 3.2 Fail / continue (screen 04)
- **F1** On fail, show % complete and beads remaining (loss aversion).
- **F2** Offer in order: free +1 slot via **rewarded ad** (max 1 per level) → coins continue (900, rising per retry) → **Rescue Pack IAP** ($1.99) → give up (−1 life).
- **F3** Lives: 5 max, 1 regenerates every 30 min. Infinite-life timers come from packs, passes and clubs.

### 3.3 Level complete (screen 03)
- **C1** "Masterpiece" reveal animation, then the finished art is saved to the Gallery.
- **C2** Rewards: coins, season XP, album piece. **×3 multiplier via rewarded ad** (main ad revenue driver).
- **C3** Interstitial rules (see §5).

### 3.4 Home / map (screen 02)
- **H1** Themed worlds of ~50 levels each (Candy Coast, Pixel Safari, Space Diner…), with a gift node every 5 levels and Boss Art every 10.
- **H2** Side rail: Daily Puzzle, timed events (Bead Race), Lucky Spin, limited offer, Club, Piggy Bank.
- **H3** Daily login streak with escalating rewards (streak freeze sold as IAP).
- **H4** Season Pass progress bar always visible.

### 3.5 Shop (screen 05)
- **S1** Starter Pack (one-time, 24 h timer, shown after level 10 or the first fail).
- **S2** Remove Ads (non-consumable). Rewarded ads remain opt-in.
- **S3** VIP subscription (weekly/monthly).
- **S4** Coin bundles $0.99–$49.99, with "Popular" and "Best value" anchors.
- **S5** Free coins via rewarded video (5/day cap).

### 3.6 Season Pass (screen 06)
- **P1** 30-day seasons, 40 tiers, XP from levels/events. Free + Golden track.
- **P2** Golden track gives exclusive art packs (can't be bought otherwise), frames, gems and boosters.

### 3.7 Gallery & Daily (screen 07)
- **A1** Albums (Ocean, Sweets, Pets…). Completing an album unlocks a golden frame plus coins.
- **A2** Daily Puzzle: the same picture for everyone, with a global "players finished" counter and 2× rewards.
- **A3** **Share time-lapse**: exports a 6–10 s vertical video of the art being built, with game branding plus a deep link. This is the main organic UA engine.
- **A4** (Later) Order a real printed bead-art poster. Physical merch revenue.

### 3.8 Social / LiveOps
- **L1** Clubs (30 players): ask/send lives, club chest, weekly club race.
- **L2** Weekly events: Bead Race (first of 5 to finish 10 levels), Color Rush (timed), Treasure Dig.
- **L3** Leaderboards (friends, country, global).
- **L4** Push notifications: lives full, streak at risk, event ending, friend passed you.

### 3.9 Content pipeline
- **CP1** Level editor (internal web tool): import PNG → auto-quantize to palette → auto-generate pieces → difficulty score.
- **CP2** Ship ≥ 300 levels at launch, then add 50 per 2 weeks. Remote-configured level ordering for A/B difficulty tuning.

---

## 4. Non-functional requirements

| Area | Requirement |
|---|---|
| Platforms | iOS 15+, Android 8+; phone + tablet layouts |
| Engine | Unity (best ad/IAP SDK support) or Cocos Creator. 60 fps on 3-year-old mid-range Android |
| Size | Install < 150 MB; levels/art streamed via CDN |
| Offline | Core levels playable offline; ads/IAP need a connection |
| Backend | Firebase (Auth, Remote Config, A/B tests, Crashlytics) or PlayFab; server-side receipt validation |
| Analytics | Firebase/GameAnalytics + an MMP (AppsFlyer or Adjust) for UA attribution and ad revenue (ILRD) |
| Privacy | ATT prompt (iOS), Google UMP/CMP consent (GDPR/CCPA), COPPA: rate 12+ / general audience, not "Kids" category, or ads must be child-safe |
| Accessibility | Color-blind mode (symbols on beads), left-hand mode, haptics toggle |
| Localization | EN at launch, then ES, PT-BR, DE, FR, JA, KO |

---

## 5. Monetization strategy (hybrid: ads + IAP)

Target revenue split by month 6: **~55% ads / 45% IAP**. Puzzle games skew toward ads early and IAP later.

### 5.1 Ads

| Format | Placement | Rules | Share of ad revenue |
|---|---|---|---|
| **Rewarded video** | ×3 level rewards, fail continue, +1 tray slot, free coins, spin re-roll, double daily gift | Always opt-in, always visible value | **55–65%** |
| **Interstitial** | Between levels | Start after level 10; first interstitial no earlier than 3 min of play; at most one per 2 levels / 90 s; never right after a purchase or rewarded ad; off for payers | 25–35% |
| **Banner** | Map screen only (never during gameplay) | Removed by No Ads | 5–10% |
| **App-open ad** | On cold start after day 3 | Max 1/session; off for payers | ~5% |
| **Offerwall** (optional) | Shop → "Earn coins" | Tapjoy / AdJoe | Extra, mostly Android |

**Mediation:** AppLovin **MAX** (or Unity LevelPlay) with bidders: AdMob, Meta Audience Network, Unity Ads, Mintegral, Pangle, Liftoff, InMobi, DT Exchange. Run waterfall A/B tests monthly.

**Rule of thumb:** a rewarded view earns more than an interstitial, *and* players like it. Design many reasons to watch voluntarily.

### 5.2 In-app purchases

| Product | Price | Notes |
|---|---|---|
| Starter Pack | $1.99 (shown "was $9.99") | Best converter. One-time, 24 h timer |
| Rescue Pack | $1.99 | Shown only at the fail screen |
| Remove Ads | $4.99 | Rewarded ads still available |
| Coin bundles | $0.99 – $49.99 | 6 tiers |
| Golden Season Pass | $7.99 / season | Exclusive art = collector motivation |
| VIP Club | $6.99/mo or $2.99/wk | No ads, 2× coins, daily gems, VIP frames |
| Piggy Bank | $3.99 | Coins accumulate as you play; pay to break |
| Streak Freeze | $0.99 | Protects login streak |
| Limited event bundles | $2.99–$19.99 | Tied to holidays / themes |
| Personalized offers | — | Remote Config segments: non-payer, minnow, dolphin, whale |

### 5.3 Other revenue
- **Art packs** (themed picture packs, e.g. "Anime Pets", "Famous Paintings", licensed IP later).
- **Physical prints / DIY bead kits** of finished art (print-on-demand partner).
- **Brand-sponsored levels** (e.g. a snack brand's picture plus a reward) once DAU > 100K.
- **Cross-promotion** of your own future titles.

### 5.4 Target KPIs (benchmarks for this genre)

| Metric | Okay | Good | Great |
|---|---|---|---|
| D1 retention | 35% | 42% | 50%+ |
| D7 | 12% | 18% | 25% |
| D30 | 4% | 7% | 10%+ |
| Avg session length | 8 min | 12 min | 15+ min |
| Rewarded views / DAU | 2 | 4 | 6+ |
| IAP payer conversion | 1% | 2% | 3.5%+ |
| ARPDAU (blended, Tier-1) | $0.08 | $0.15 | $0.25+ |
| CPI (US iOS) | $3.00 | $1.80 | <$1.20 |

**Profit rule:** scale paid UA only when **D7 ROAS ≥ 20–25%** and **D90 ROAS ≥ 100%** in soft launch.

---

## 6. Marketing plan

### Phase 0 — Pre-production (weeks 0–4)
- **Market test before building:** make 10–15 fake video ads (mockups + simple animations) on Meta/TikTok with ~$500. Measure CTR and IPM (installs per 1,000 impressions) against a store page. Build only the concepts with IPM > 30 / CTR > 2%.
- Secure handles: TikTok, Instagram, YouTube Shorts, Reddit, Discord.

### Phase 1 — Soft launch (months 1–3)
- Markets: **Philippines + Indonesia** (cheap installs, retention testing) → **Canada + Australia** (monetization testing).
- Budget: $5K–$15K. Goal: hit the D1/D7 and ROAS targets above.
- Tune difficulty curve, ad frequency and first offers with Remote Config A/B tests.

### Phase 2 — Global launch (month 4+)
**Paid UA (80% of budget):**
- **TikTok Ads + Meta Advantage+ App campaigns.** These are the best channels for satisfying "fill" videos.
- **AppLovin / Unity / Mintegral** in-game ad networks with **playable ads** (an interactive 15 s level).
- Google App Campaigns (UAC) for Android scale.
- Apple Search Ads on keywords: *color puzzle, pixel art game, bead game, block jam, satisfying games*.

**Creative strategy (the #1 lever):**
1. ASMR time-lapse: picture built bead by bead, with satisfying click sounds.
2. "Fail" bait: a player misses an obvious move and the tray fills up ("only 1% can solve this").
3. Reveal mystery: "Guess the picture?" with a half-filled board.
4. Trend pictures: current memes, holiday art, pets.
5. UGC-style: a creator's face reacting while playing.
- Produce **10–20 new creatives per week**; kill losers after 3–5 days.

**ASO:**
- Title: "Mosaic Rush: Color Bead Puzzle". Subtitle: "Satisfying Pixel Art Match".
- First screenshot = the most satisfying gameplay moment, with big text "MATCH THE COLORS • RELAX". Preview video = time-lapse.
- Ask for ratings at a *happy* moment (after a 3-star Boss Art level), never after a fail.
- Localize store pages; A/B test icons (bead heart vs bead animal).

**Organic / community:**
- In-game **Share time-lapse** feature → TikTok/Reels with watermark and referral link (giver + friend get 500 coins).
- Micro-influencers (10K–200K followers) in cozy-gaming, ASMR and mom-gamer niches: $50–$300 per video or CPI deals.
- Weekly "Community Art" contest: players' submitted pixel art becomes a level.
- Reddit (r/incremental_games, r/AndroidGaming, r/iosgaming), Discord server.
- Seasonal collabs/press: "Halloween pack", "Lunar New Year", Pride, holiday events.

**Retention marketing:**
- Push notifications (personalized, max 2/day), email for linked accounts.
- Win-back: lapsed 7 days → "Your gallery misses you! 1,000 coins waiting".

### Suggested budget (first 6 months)

| Item | Amount |
|---|---|
| Creative test (pre-production) | $500–$1,000 |
| Soft launch UA | $5K–$15K |
| Global launch UA (scale only when ROAS positive) | $20K–$100K+ |
| Creatives (freelancers / tools) | $1K–$3K/mo |
| Influencers | $1K–$5K/mo |

---

## 7. Build roadmap (no code yet)

| Phase | Weeks | Deliverables |
|---|---|---|
| Prototype | 1–3 | Core loop (G1–G6), 30 levels, test whether it feels satisfying |
| Vertical slice | 4–8 | Map, fail flow, boosters, ads SDK + mediation, analytics, 100 levels |
| Soft-launch build | 9–12 | Shop, Starter Pack, No Ads, Gallery, daily puzzle, 300 levels, level editor |
| Live-ops | 13–20 | Season Pass, events, Clubs, share time-lapse, VIP |
| Scale | 20+ | Localization, new worlds every 2 weeks, licensed art packs |

---

## 8. Why ours should retain and earn more than the reference

1. **Collection (Gallery + Albums):** players play to *own* art, not just to pass levels.
2. **Daily Puzzle + streaks:** a reason to open the app every day.
3. **Season Pass with exclusive art:** recurring revenue and strong FOMO.
4. **Clubs and races:** social pull and fewer players quitting.
5. **Many opt-in rewarded ads instead of forced ones:** higher ad revenue *and* better ratings.
6. **Share time-lapse:** every finished picture can become a free ad.
7. **Strategy depth** (layered pool, combos, 4 boosters): the game stays interesting past level 100.
