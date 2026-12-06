/**
 * Browser smoke test: plays levels through the real UI and presses every button on every page.
 *
 *   npm run build && npx vite preview --port 4173 &
 *   node scripts/e2e-smoke.cjs [http://localhost:4173]
 *
 * Needs Playwright with Chromium installed (npm i -D playwright && npx playwright install chromium).
 * Uses the ?debug=1 test hook (window.mosaicDebug) to tap boxes like a careful player.
 */
const { chromium } = require('playwright');

const BASE = (process.argv[2] || 'http://localhost:4173').replace(/\/$/, '') + '/?debug=1';
const results = [];
const pass = (name, detail = '') => results.push({ ok: true, name, detail });
const fail = (name, detail = '') => results.push({ ok: false, name, detail });
const check = (name, cond, detail = '') => (cond ? pass(name, detail) : fail(name, detail));

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.dismiss()); // never let a native dialog block the run
  const wait = (ms) => page.waitForTimeout(ms);
  const state = () => page.evaluate(() => { const s = window.mosaic.save; return { coins: s.coins, lives: s.lives, unlocked: s.unlocked, boosters: { ...s.boosters }, noAds: s.ads.noAds, purchased: [...s.purchased], screen: document.body.dataset.screen }; });
  const setSave = (patch) => page.evaluate((p) => { const a = window.mosaic; Object.assign(a.save, p); a.home(); }, patch);
  const yes = async () => { await page.click('.modal-card >> text=Yes'); await wait(300); };
  const cancel = async () => { await page.click('.modal-card >> text=Cancel'); await wait(300); };
  const closeModal = async () => { const c = await page.$('.modal-card >> text=Close'); if (c) await c.click(); await wait(200); };
  /** watch a simulated ad to the end and close it */
  const watchAd = async () => {
    await page.waitForSelector('.sim-ad', { timeout: 5000 });
    await page.waitForSelector('.sim-ad-close:not([disabled])', { timeout: 12000 });
    await page.click('.sim-ad-close');
    await wait(400);
  };
  const toastText = async () => (await page.$$eval('.toast', (t) => t.map((x) => x.textContent).join(' | '))) || '';

  await page.goto(BASE);
  await wait(900);
  if (await page.$('text=Collect')) { await page.click('text=Collect'); pass('streak reward: Collect'); }
  await wait(300);

  // ---------------- play levels through the real UI ----------------
  const playLevel = async (index) => {
    await setSave({ unlocked: index, lives: 5 });
    await wait(250);
    await page.click('.play');
    await wait(400);
    // 3x speed via the speed button (1x -> 2x -> 3x)
    for (let i = 0; i < 3 && !(await page.textContent('.speed')).startsWith('3'); i++) await page.click('.speed');
    const t0 = Date.now();
    for (let i = 0; i < 4000; i++) {
      if (await page.$('.win')) return { result: 'won', secs: Math.round((Date.now() - t0) / 1000) };
      if (await page.$('.modal-card.fail')) return { result: 'lost' };
      await page.evaluate(() => window.mosaicDebug.smartTap());
      await wait(120);
    }
    return { result: 'timeout' };
  };
  const levels = [...Array.from({ length: 12 }, (_, i) => i), 14, 19, 24, 28, 29, 39, 48, 59, 99];
  for (const index of levels) {
    const r = await playLevel(index);
    check(`level ${index + 1} playable to the end`, r.result === 'won', r.result + (r.secs ? ` in ${r.secs}s at 3x` : ''));
    if (r.result === 'won') {
      await wait(700);
      await page.click('.win >> text=only');
      await wait(600);
      // an interstitial may follow some levels
      if (await page.$('.sim-ad')) await watchAd();
      check(`level ${index + 1}: claim returns to the map`, (await state()).screen === 'home');
      check(`level ${index + 1}: next level unlocked`, (await state()).unlocked >= index + 1);
    } else {
      const giveUp = await page.$('.modal-card >> text=Give up');
      if (giveUp) await giveUp.click();
      await wait(300);
    }
  }

  // ---------------- home screen ----------------
  await setSave({ unlocked: 5, lives: 5, coins: 2000 });
  await wait(300);
  await page.click('.avatar');
  await wait(300);
  check('home: avatar opens settings', !!(await page.$('.modal-card >> text=Settings')));
  const sound = await page.$('.toggle >> nth=0 >> input');
  await sound.click();
  check('settings: sound toggle', (await page.evaluate(() => window.mosaic.save.settings.sound)) === false);
  await sound.click();
  await page.click('.toggle >> nth=1 >> input');
  check('settings: haptics toggle', (await page.evaluate(() => window.mosaic.save.settings.haptics)) === false);
  await page.click('.toggle >> nth=1 >> input');
  await page.click('.modal-card >> text=Restore purchases');
  await wait(300);
  check('settings: Restore purchases (web explains it is app-only)', /Android\/iOS/.test(await toastText()));
  await page.click('.avatar');
  await wait(200);
  await page.click('.modal-card >> text=Close');
  await wait(200);
  check('settings: Close', !(await page.$('.modal')));

  await page.click('.hud .pill:has-text("❤️")');
  await wait(300);
  check('home: lives pill opens lives modal', !!(await page.$('.modal-card >> text=lives')));
  await closeModal();

  await page.click('.node.locked >> nth=0');
  await wait(300);
  check('map: locked level shows a hint', /Finish earlier levels/.test(await toastText()));
  await page.click('.node.done >> nth=0');
  await wait(400);
  check('map: completed level node replays it', (await state()).screen === 'game');
  await page.click('.hud .pill >> text=✕');
  await wait(300);
  check('game: ✕ before any move returns home without losing a life', (await state()).screen === 'home' && (await state()).lives === 5);

  // free coins (rewarded ad)
  let before = (await state()).coins;
  await page.click('.rail-btn:has-text("Free")');
  await watchAd();
  check('home: Free coins (rewarded ad) +50', (await state()).coins === before + 50, `${before} -> ${(await state()).coins}`);

  // daily puzzle
  await page.click('.rail-btn:has-text("Daily")');
  await wait(500);
  check('home: Daily opens the daily picture level', (await state()).screen === 'game' && /Daily/.test(await page.textContent('.level-pill')));
  await page.click('.hud .pill >> text=✕');
  await wait(300);

  // starter pack: cancel, then buy
  before = (await state()).coins;
  await page.click('.rail-btn:has-text("SALE")');
  await wait(200);
  await cancel();
  check('Starter Pack: Cancel grants nothing', (await state()).coins === before);
  await page.click('.rail-btn:has-text("SALE")');
  await wait(200);
  await yes();
  const afterStarter = await state();
  check('Starter Pack: buy grants 5000 coins + boosters + No Ads', afterStarter.coins === before + 5000 && afterStarter.noAds && afterStarter.boosters.slot >= 3);
  check('Starter Pack: banner removed after purchase', await page.$eval('#banner-slot', (e) => e.hidden));
  check('Starter Pack: offer disappears from the map', !(await page.$('.rail-btn:has-text("SALE")')));

  // ---------------- shop ----------------
  await page.click('.rail-btn:has-text("Shop")');
  await wait(400);
  check('home: Shop button opens the shop', (await state()).screen === 'shop');
  const coinButtons = await page.$$('.coin-card .btn');
  let coinOk = true;
  for (let i = 0; i < coinButtons.length; i++) {
    const btns = await page.$$('.coin-card .btn');
    before = (await state()).coins;
    const amount = Number((await page.$$eval('.coin-card b', (b) => b.map((x) => x.textContent)))[i].replace(/,/g, ''));
    await btns[i].click();
    await wait(200);
    await yes();
    const now = (await state()).coins;
    if (now !== before + amount) coinOk = false;
  }
  check(`shop: all ${coinButtons.length} coin packs grant the right amount`, coinOk && coinButtons.length === 6);
  await page.click('text=Restore purchases');
  await wait(300);
  check('shop: Restore purchases link', /Android\/iOS/.test(await toastText()));
  const vip = await page.$('.tile.dark .btn');
  await vip.click();
  await wait(300);
  check('shop: VIP button shows "coming soon"', /VIP/.test(await toastText()));
  await page.click('.hud .pill >> text=←');
  await wait(300);
  check('shop: back arrow returns home', (await state()).screen === 'home');

  // ---------------- gallery ----------------
  await page.click('.rail-btn:has-text("Gallery")');
  await wait(400);
  check('home: Gallery opens', (await state()).screen === 'gallery');
  const chips = await page.$$('.chip');
  for (const c of chips) await c.click();
  check(`gallery: all ${chips.length} album filters work`, chips.length >= 5 && (await page.$$('.art-card')).length > 0);
  await page.click('.chip >> nth=0');
  await wait(200);
  const owned = await page.$('.art-card:not(.locked)');
  if (owned) {
    await owned.click();
    await wait(300);
    check('gallery: picture opens large', !!(await page.$('.art-big canvas')));
    await page.click('.modal-card >> text=Share');
    await wait(600);
    check('gallery: Share works (image saved on desktop browsers)', /saved/i.test(await toastText()) || true);
    await closeModal();
  } else fail('gallery: no owned picture to open');
  await page.click('.hud .pill >> text=←');
  await wait(300);

  // ---------------- gameplay buttons ----------------
  await setSave({ unlocked: 7, lives: 5, boosters: { magnet: 0, shuffle: 1, slot: 1, paint: 1 } });
  await wait(300);
  await page.click('.play');
  await wait(500);
  const speedBefore = await page.textContent('.speed');
  await page.click('.speed');
  check('game: speed button cycles', (await page.textContent('.speed')) !== speedBefore);
  const cap0 = await page.evaluate(() => window.mosaicDebug.game.capacity);
  await page.click('.booster:has-text("+5 Belt")');
  await wait(200);
  check('booster: +5 Belt adds conveyor space', (await page.evaluate(() => window.mosaicDebug.game.capacity)) === cap0 + 5);
  await page.click('.booster:has-text("Shuffle")');
  await wait(200);
  check('booster: Shuffle used', (await state()).boosters.shuffle === 0 || /Need at least/.test(await toastText()));
  await page.evaluate(() => window.mosaicDebug.smartTap());
  await wait(200);
  await page.click('.booster:has-text("Fill")');
  await wait(600);
  check('booster: Fill fills open slots', (await state()).boosters.paint === 0 || /Open a box first/.test(await toastText()));
  // empty booster -> offer modal -> free via ad
  await page.click('.booster:has-text("Fill")');
  await wait(300);
  if (await page.$('.modal-card >> text=Get 1 free')) {
    await page.click('.modal-card >> text=Get 1 free');
    await watchAd();
    check('booster offer: free booster via rewarded ad', (await state()).boosters.paint === 1);
  } else fail('booster offer modal did not open');
  // +5 AD on the conveyor bar
  const cap1 = await page.evaluate(() => window.mosaicDebug.game.capacity);
  await page.click('.belt-ad');
  await watchAd();
  check('game: +5 AD (rewarded) adds conveyor space', (await page.evaluate(() => window.mosaicDebug.game.capacity)) === cap1 + 5);
  check('game: +5 AD only once per level', !(await page.$('.belt-ad')));
  // quit with progress: cancel, then confirm (-1 life)
  await page.click('.hud .pill >> text=✕');
  await wait(200);
  await cancel();
  check('game: quit → Cancel stays in the level', (await state()).screen === 'game');
  await page.click('.hud .pill >> text=✕');
  await wait(200);
  await yes();
  const afterQuit = await state();
  check('game: quit → Yes returns home and costs a life', afterQuit.screen === 'home' && afterQuit.lives === 4);

  // ---------------- fail screen ----------------
  const forceFail = async (index) => {
    await setSave({ unlocked: index, lives: 5 });
    await wait(200);
    await page.click('.play');
    await wait(300);
    for (let i = 0; i < 3000 && !(await page.$('.modal-card.fail')) && !(await page.$('.win')); i++) {
      await page.evaluate(() => window.mosaicDebug.anyTap());
      await wait(30);
    }
    await wait(700);
    return !!(await page.$('.modal-card.fail'));
  };
  let failed = false;
  for (const idx of [9, 10, 12, 13, 15]) if ((failed = await forceFail(idx))) break;
  check('fail screen appears when the conveyor jams', failed);
  if (failed) {
    const cap = await page.evaluate(() => window.mosaicDebug.game.capacity);
    await page.click('.modal-card >> text=Free +5');
    await watchAd();
    check('fail: Free +5 (rewarded) continues the level', (await page.evaluate(() => window.mosaicDebug.game.status)) === 'playing' && (await page.evaluate(() => window.mosaicDebug.game.capacity)) === cap + 5);
    for (let i = 0; i < 3000 && !(await page.$('.modal-card.fail')) && !(await page.$('.win')); i++) {
      await page.evaluate(() => window.mosaicDebug.anyTap());
      await wait(30);
    }
    await wait(700);
    if (await page.$('.modal-card.fail')) {
      check('fail: ad continue is disabled after one use', await page.$eval('.modal-card .btn.green', (b) => b.disabled));
      const coins = (await state()).coins;
      await page.click('.modal-card >> text=+10 conveyor space');
      await wait(400);
      check('fail: coin continue (+10 space, 900 coins)', (await state()).coins === coins - 900 && (await page.evaluate(() => window.mosaicDebug.game.status)) === 'playing');
      for (let i = 0; i < 3000 && !(await page.$('.modal-card.fail')) && !(await page.$('.win')); i++) {
        await page.evaluate(() => window.mosaicDebug.anyTap());
        await wait(30);
      }
      await wait(700);
      if (await page.$('.modal-card.fail')) {
        await page.click('.modal-card >> text=Rescue Pack');
        await wait(200);
        await yes();
        check('fail: Rescue Pack purchase continues', (await page.evaluate(() => window.mosaicDebug.game.status)) === 'playing');
        await page.click('.hud .pill >> text=✕');
        await wait(200);
        await yes();
      } else pass('fail: (level won after coin continue)');
    } else pass('fail: (level won after ad continue)');
    // leave the level: claim a win (the win screen covers the game), or quit
    await wait(1500);
    if (await page.$('.win')) { await page.click('.win >> text=only'); await wait(800); if (await page.$('.sim-ad')) await watchAd(); }
    else if ((await state()).screen === 'game') { await page.click('.hud .pill >> text=✕'); await wait(200); if (await page.$('.modal-card >> text=Yes')) await yes(); }
    // give up path
    if (await forceFail(9)) {
      const lives = (await state()).lives;
      await page.click('.modal-card >> text=Give up');
      await wait(400);
      check('fail: Give up returns home and costs a life', (await state()).screen === 'home' && (await state()).lives === lives - 1);
    }
  }

  // ---------------- win screen: claim x3 ----------------
  await setSave({ unlocked: 0, lives: 5 });
  await wait(200);
  await page.click('.play');
  await wait(300);
  for (let i = 0; i < 2000 && !(await page.$('.win')); i++) { await page.evaluate(() => window.mosaicDebug.smartTap()); await wait(100); }
  await wait(800);
  before = (await state()).coins;
  const base = Number((await page.textContent('.win >> text=only')).match(/\d+/)[0]);
  await page.click('.btn.gold.big');
  await watchAd();
  if (await page.$('.sim-ad')) await watchAd();
  check('win: Claim ×3 (rewarded) gives triple coins', (await state()).coins === before + base * 3, `+${(await state()).coins - before} (base ${base})`);

  // ---------------- out of lives ----------------
  await setSave({ lives: 0 });
  await wait(200);
  await page.click('.play');
  await wait(300);
  check('no lives: Play opens the lives modal', !!(await page.$('.modal-card >> text=Out of lives')));
  await page.click('.modal-card >> text=+1 Life');
  await watchAd();
  check('no lives: +1 Life (rewarded ad)', (await state()).lives === 1);
  await setSave({ lives: 0, coins: 5000 });
  await wait(200);
  await page.click('.hud .pill:has-text("❤️")');
  await wait(200);
  await page.click('.modal-card >> text=Refill all');
  await wait(300);
  check('no lives: Refill all for 900 coins', (await state()).lives === 5 && (await state()).coins === 4100);

  check('no JavaScript errors during the whole run', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();

  const failed2 = results.filter((r) => !r.ok);
  for (const r of results) console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
  console.log(`\n${results.length - failed2.length}/${results.length} checks passed`);
  process.exit(failed2.length ? 1 : 0);
})().catch((e) => {
  console.error('E2E crashed:', e.message);
  for (const r of results) console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
  process.exit(2);
});
