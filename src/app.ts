import { AdManager } from './ads';
import { dayKey } from './ads/policy';
import type { RewardedPlacement } from './ads/types';
import { AD_RULES, AD_TEST_MODE, ECONOMY, GAME_TITLE, PRIVACY_URL } from './config';
import { Game } from './game/engine';
import { carefulMove, usefulRescues } from './game/solver';
import { artGrid, buildLevel, PICTURE_ARTS, pictureLevelIndex, tuningFor, worldFor } from './game/levels';
import type { GameEvent, LevelDef } from './game/types';
import { createStore, PRODUCTS, product, SimulatedStore, type Product, type StoreProvider } from './iap/store';
import { adSafety, ageGroup, loadBirthYear, saveBirthYear } from './meta/age';
import { askForReview, shouldAskForReview } from './meta/review';
import { claimGift, giftDay, giftFor, giftWaiting } from './meta/gift';
import { SPIN_PRIZES, spin, spinAngle, spinsLeft } from './meta/spin';
import { achievementStates, collectAchievement, readyToCollect, type AchievementState } from './meta/achievements';
import { loadRemoteConfig } from './meta/remote';
import { helpSpace, loadSave, persist, tickLives, touchStreak, type Booster, type SaveData } from './meta/save';
import { BoardView, thumbnail } from './ui/board';
import { confirmDialog, fmt, h, modal, toast } from './ui/dom';
import { fxSettings, sfx } from './ui/fx';

const BOOSTERS: { id: Booster; icon: string; name: string; help: string }[] = [
  { id: 'shuffle', icon: '🔀', name: 'Shuffle', help: 'Mix the beads inside all uncovered boxes' },
  { id: 'slot', icon: '➕', name: '+5 Belt', help: '+5 conveyor space for this level' },
  { id: 'paint', icon: '🌈', name: 'Fill', help: 'Instantly fill 6 open slots' },
];

const dayNumber = () => Math.floor(Date.now() / 86_400_000);
/** The daily puzzle is a picture level (a fresh index past the map so it never collides). */
const dailyIndex = () => pictureLevelIndex(PICTURE_ARTS.length + (dayNumber() % PICTURE_ARTS.length));

export class App {
  save: SaveData = loadSave();
  ads = new AdManager(this.save);
  store: StoreProvider = new SimulatedStore(confirmDialog);
  private root = document.getElementById('app')!;
  private cleanup: (() => void) | null = null;
  private timer = 0;

  async start() {
    fxSettings.sound = this.save.settings.sound;
    fxSettings.haptics = this.save.settings.haptics;
    void loadRemoteConfig();
    const birthYear = loadBirthYear() ?? (await this.askBirthYear());
    await this.ads.init(adSafety(ageGroup(birthYear)));
    await this.initStore();
    this.home();
    touchStreak(this.save);
    persist(this.save);
    if (giftWaiting(this.save)) setTimeout(() => this.dailyGift(), 300);
  }

  /** Achievements: goals across the whole game, each paying coins once when collected. */
  private achievements() {
    const list = h('div', { class: 'ach-list' });
    const render = () => {
      const order = (x: AchievementState) => (x.done && !x.claimed ? 0 : x.claimed ? 2 : 1);
      const states = achievementStates(this.save).sort((a, b) => order(a) - order(b) || b.progress / b.a.goal - a.progress / a.a.goal);
      list.replaceChildren(...states.map((x) =>
        h('div', { class: 'ach-row' + (x.claimed ? ' claimed' : x.done ? ' ready' : '') },
          h('span', { class: 'ach-ico' }, x.a.icon),
          h('div', { class: 'ach-text' },
            h('b', {}, x.a.title),
            h('small', {}, x.a.desc),
            x.claimed ? null : h('div', { class: 'ach-bar' }, h('i', { style: `width:${Math.round((x.progress / x.a.goal) * 100)}%` }), h('span', {}, `${fmt(x.progress)} / ${fmt(x.a.goal)}`)),
          ),
          x.claimed ? h('span', { class: 'ach-done' }, '✓')
            : h('button', { class: 'btn sm ' + (x.done ? 'gold' : 'ghost'), disabled: !x.done, onclick: () => {
              const coins = collectAchievement(this.save, x.a.id);
              if (!coins) return;
              persist(this.save);
              sfx.coin();
              toast(`+${coins} 🪙`);
              render();
              this.home();
            } }, `+${fmt(x.a.coins)} 🪙`),
        )));
      const done = states.filter((x) => x.claimed).length;
      head.textContent = `${done} of ${states.length} collected`;
    };
    const head = h('small', { class: 'ach-head' });
    render();
    modal({
      title: '🏆 Achievements',
      cls: 'ach-card',
      body: h('div', { class: 'modal-body' }, head, list),
      buttons: [{ label: 'Close', class: 'link', onClick: () => this.home() }],
    });
  }

  /** Lucky spin wheel: one free spin a day, then up to three more by watching a video. */
  private luckySpin() {
    const prizes = SPIN_PRIZES;
    const n = prizes.length;
    const seg = 360 / n;
    const pt = (deg: number, r: number) => {
      const a = ((deg - 90) * Math.PI) / 180;
      return `${(100 + r * Math.cos(a)).toFixed(2)},${(100 + r * Math.sin(a)).toFixed(2)}`;
    };
    const wedges = prizes.map((p, i) => {
      const a0 = i * seg, a1 = a0 + seg, mid = a0 + seg / 2;
      const label = p.booster ? BOOSTERS.find((b) => b.id === p.booster)!.icon : String(p.coins);
      return `<path d="M100,100 L${pt(a0, 92)} A92,92 0 0 1 ${pt(a1, 92)} Z" fill="${p.color}" stroke="#fff" stroke-width="2"/>`
        + `<g transform="rotate(${mid} 100 100)"><text x="100" y="${p.booster ? 38 : 36}" text-anchor="middle" font-size="${p.booster ? 20 : p.coins >= 100 ? 15 : 17}" font-weight="700" fill="#fff" font-family="Fredoka, sans-serif">${label}</text>`
        + (p.booster ? '' : `<text x="100" y="52" text-anchor="middle" font-size="12">🪙</text>`) + `</g>`;
    }).join('');
    const pegs = prizes.map((_, i) => `<circle cx="${pt(i * seg, 92).split(',')[0]}" cy="${pt(i * seg, 92).split(',')[1]}" r="3.5" fill="#fff"/>`).join('');
    const wheel = h('div', { class: 'spin-wheel', html:
      `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="99" fill="#2b2350"/>${wedges}${pegs}<circle cx="100" cy="100" r="16" fill="#ffc83d" stroke="#fff" stroke-width="3"/></svg>` });
    const result = h('div', { class: 'spin-result' }, 'Spin to win coins and boosters!');
    const btn = h('button', { class: 'btn big' }) as HTMLButtonElement;
    let rotation = 0;
    let spinning = false;
    const refresh = () => {
      const left = spinsLeft(this.save);
      btn.disabled = spinning || (left.free === 0 && left.ads === 0);
      btn.className = 'btn big ' + (left.free > 0 ? 'green' : 'gold');
      btn.replaceChildren(...(left.free > 0 ? ['🎡 Spin free!']
        : left.ads > 0 ? ['▶ Spin again ', h('span', { class: 'adbadge' }, 'AD'), h('small', {}, ` ${left.ads} left`)]
        : ['Come back tomorrow']));
    };
    const go = (kind: 'free' | 'ads') => {
      const i = spin(this.save, kind, Math.random());
      if (i === null) return refresh();
      persist(this.save);
      spinning = true;
      refresh();
      result.textContent = 'Good luck!';
      rotation = rotation - (rotation % 360) + spinAngle(i);
      wheel.style.transform = `rotate(${rotation}deg)`;
      sfx.coin();
      setTimeout(() => {
        spinning = false;
        const p = prizes[i];
        const b = p.booster ? BOOSTERS.find((x) => x.id === p.booster)! : null;
        result.textContent = b ? `You won a ${b.icon} ${b.name} booster!` : `You won ${p.coins} 🪙!`;
        sfx.win();
        refresh();
        this.home();
      }, 4200);
    };
    btn.addEventListener('click', () => {
      if (spinning) return;
      const left = spinsLeft(this.save);
      if (left.free > 0) go('free');
      else if (left.ads > 0) void this.rewardThen('spin', () => go('ads'));
    });
    refresh();
    modal({
      title: '🎡 Lucky spin',
      cls: 'spin-card',
      dismissable: false,
      body: h('div', { class: 'modal-body' }, h('div', { class: 'spin-stage' }, h('div', { class: 'spin-pointer' }), wheel), result, btn),
      buttons: [{ label: 'Close', class: 'link', onClick: () => this.home() }],
    });
  }

  /** Daily login gift: a 7-day calendar that grows each day, with a video to double today's coins. */
  private dailyGift() {
    const today = giftDay(this.save.streak.count);
    const cells = [1, 2, 3, 4, 5, 6, 7].map((d) => {
      const g = giftFor(d);
      const state = d < today ? 'done' : d === today ? 'today' : '';
      return h('div', { class: `gift-day ${state} ${d === 7 ? 'big' : ''}` },
        h('small', {}, `Day ${d}`),
        h('span', { class: 'gift-ico' }, d < today ? '✅' : d === 7 ? '🎁' : '🪙'),
        h('b', {}, `${g.coins}`),
        g.booster ? h('small', {}, `+ ${BOOSTERS.find((b) => b.id === g.booster)!.icon} ${BOOSTERS.find((b) => b.id === g.booster)!.name}`) : null,
      );
    });
    const gift = giftFor(today);
    const collect = (mult: 1 | 2) => {
      const got = claimGift(this.save, mult);
      if (!got) return;
      persist(this.save);
      sfx.coin();
      toast(`+${got.coins} 🪙${got.booster ? ' and a booster!' : ''}`);
      this.home();
    };
    modal({
      title: '🎁 Daily gift',
      cls: 'gift-card',
      dismissable: false,
      body: h('div', { class: 'modal-body' },
        h('div', { class: 'gift-grid' }, ...cells),
        h('small', {}, today < 7 ? 'Come back every day: gifts grow until day 7.' : 'Day 7! The calendar starts again tomorrow.'),
      ),
      buttons: [
        { label: h('span', {}, `▶ Collect ${gift.coins * 2} 🪙 `, h('span', { class: 'adbadge' }, 'AD')), class: 'gold', onClick: () => this.rewardThen('daily_x2', () => collect(2), () => collect(1)) },
        { label: `Collect ${gift.coins}`, class: 'link', onClick: () => collect(1) },
      ],
    });
  }

  /**
   * Neutral age screen, asked once (Google Play Families policy): a plain list of years with no
   * hint of a "right" answer. It only decides which ads are allowed.
   */
  private askBirthYear(): Promise<number> {
    return new Promise((resolve) => {
      const now = new Date().getFullYear();
      const select = h('select', { class: 'age-select' },
        h('option', { value: '', disabled: '', selected: '' }, 'Year of birth'),
        ...Array.from({ length: 100 }, (_, i) => h('option', { value: String(now - i) }, String(now - i))),
      ) as HTMLSelectElement;
      const done = h('button', { class: 'btn green', disabled: true }, 'Continue') as HTMLButtonElement;
      select.addEventListener('change', () => (done.disabled = !select.value));
      const wrap = h('div', { class: 'modal' },
        h('div', { class: 'modal-card' },
          h('div', { class: 'modal-title' }, 'Welcome!'),
          h('div', { class: 'modal-body' }, 'What year were you born?'),
          select,
          done,
        ),
      );
      done.addEventListener('click', () => {
        const year = Number(select.value);
        if (!year) return;
        saveBirthYear(year);
        wrap.remove();
        resolve(year);
      });
      document.body.append(wrap);
    });
  }

  /** Real store on Android/iOS (RevenueCat), simulated on the web; shows store prices. */
  private async initStore() {
    try {
      this.store = await createStore(confirmDialog);
      const prices = await this.store.prices();
      for (const p of PRODUCTS) if (prices[p.id]) p.price = prices[p.id];
      // re-apply one-time purchases (e.g. No Ads after a reinstall or on a new phone)
      if (this.store.real) this.applyOwned(await this.store.owned());
    } catch (e) {
      console.warn('[iap] store unavailable', e);
    }
  }

  /** Unlock one-time products the store says the player owns. Coins are never re-granted. */
  private applyOwned(ids: string[]): number {
    let restored = 0;
    for (const id of ids) {
      const p = PRODUCTS.find((x) => x.id === id);
      if (!p || p.consumable) continue;
      if (!this.save.purchased.includes(id)) {
        this.save.purchased.push(id);
        restored++;
      }
      if (p.removesAds && !this.save.ads.noAds) this.ads.onPurchase(true);
    }
    persist(this.save);
    return restored;
  }

  async restorePurchases() {
    if (!this.store.real) return toast('Restore works in the Android/iOS app');
    try {
      const owned = await this.store.restore();
      this.applyOwned(owned);
      toast(owned.length ? `Restored: ${owned.map((id) => product(id).title).join(', ')}` : 'No previous purchases found');
      if (document.body.dataset.screen === 'shop') this.shop();
    } catch {
      toast('Could not reach the store. Try again later.');
    }
  }

  private mount(screen: string, el: HTMLElement) {
    this.cleanup?.();
    this.cleanup = null;
    clearInterval(this.timer);
    this.root.replaceChildren(el);
    document.body.dataset.screen = screen;
    void this.ads.screen(screen);
  }

  private coinsPill() {
    return h('button', { class: 'pill', onclick: () => this.shop() }, h('span', { class: 'ic' }, '🪙'), fmt(this.save.coins), h('span', { class: 'plus' }, '+'));
  }

  private livesPill() {
    const label = h('span', {});
    const update = () => {
      const ms = tickLives(this.save);
      label.textContent = ms ? `${this.save.lives} · ${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}` : String(this.save.lives);
    };
    update();
    this.timer = window.setInterval(update, 1000);
    return h('button', { class: 'pill', onclick: () => this.livesModal() }, h('span', { class: 'ic' }, '❤️'), label);
  }

  // ======================= HOME / MAP =======================
  home() {
    const s = this.save;
    const current = s.unlocked;
    const map = h('div', { class: 'map' });
    const last = current + 6;
    let currentNode: HTMLElement | null = null;
    for (let i = 0; i <= last; i++) {
      const kind = buildKind(i);
      const done = i < current;
      const cls = ['node', done ? 'done' : i === current ? 'current' : 'locked', kind].join(' ');
      const node = h(
        'button',
        { class: cls, style: `--x:${Math.round(Math.sin(i * 0.9) * 90)}px`, onclick: () => (i <= current ? this.play(i) : toast('Finish earlier levels first')) },
        kind === 'boss' ? '👑' : kind === 'picture' ? '🖼️' : String(i + 1),
      );
      const row = h('div', { class: 'node-row' }, node);
      if (done) row.append(h('div', { class: 'node-stars', style: `--x:${Math.round(Math.sin(i * 0.9) * 90)}px` }, '⭐'.repeat(s.stars[i] ?? 1)));
      if (i === current) {
        currentNode = row;
        node.append(h('span', { class: 'avatar-pin' }, '🦊'));
      }
      map.append(row);
    }

    const dailyAvailable = s.dailyDone !== dayKey(Date.now());
    const starterOwned = s.purchased.includes('starter_pack');
    const rail = (side: string, ...items: (HTMLElement | null)[]) => h('div', { class: 'rail ' + side }, ...items);
    const railBtn = (icon: string, label: string, onclick: () => void, badge?: string, bg = 'purple') =>
      h('button', { class: 'rail-btn ' + bg, onclick }, h('span', { class: 'ri' }, icon), h('span', { class: 'rl' }, label), badge ? h('span', { class: 'badge' }, badge) : null);

    const kind = buildKind(current);
    const el = h(
      'div',
      { class: 'screen home' },
      h('div', { class: 'hud' },
        h('div', { class: 'row' }, h('button', { class: 'avatar', onclick: () => this.settings() }, '🦊'), h('div', { class: 'pill small' }, `🔥 ${s.streak.count}-day streak`)),
        h('div', { class: 'row' }, this.coinsPill(), this.livesPill()),
      ),
      h('div', { class: 'world-title' }, worldFor(current)),
      map,
      rail('left',
        railBtn('📅', 'Daily', () => this.playDaily(), dailyAvailable ? '2×' : '✓', 'purple'),
        railBtn('📺', 'Free 🪙', () => this.freeCoins(), String(this.ads.policy.freeCoinsLeft(Date.now())), 'green'),
        railBtn('🎡', 'Spin', () => this.luckySpin(), spinsLeft(s).free > 0 ? 'FREE' : undefined, 'gold'),
        railBtn('🖼️', 'Gallery', () => this.gallery(), String(s.gallery.length), 'pink'),
      ),
      rail('right',
        !starterOwned ? railBtn('🎁', product('starter_pack').price, () => this.buy(product('starter_pack')), 'SALE', 'gold') : null,
        !s.ads.noAds ? railBtn('🚫', 'No Ads', () => this.buy(product('no_ads')), undefined, 'blue') : null,
        railBtn('🏆', 'Awards', () => this.achievements(), readyToCollect(s).length ? String(readyToCollect(s).length) : undefined, 'purple'),
        railBtn('🛒', 'Shop', () => this.shop(), undefined, 'pink'),
      ),
      h('div', { class: 'play-wrap' },
        h('button', { class: 'btn green play', onclick: () => this.play(current) }, `▶ Level ${current + 1}`),
        kind !== 'normal' ? h('span', { class: 'tag' }, kind === 'boss' ? 'BOSS 👑' : kind === 'picture' ? 'PICTURE 🖼️' : 'HARD 🔥') : null,
      ),
      AD_TEST_MODE ? h('div', { class: 'adtest' }, `ad test mode · provider: ${this.ads.providerName}`) : null,
    );
    this.mount('home', el);
    requestAnimationFrame(() => (currentNode as HTMLElement | null)?.scrollIntoView({ block: 'center' }));
  }

  // ======================= GAMEPLAY =======================
  play(index: number, daily = false) {
    tickLives(this.save);
    if (this.save.lives <= 0) return this.livesModal();
    const level = buildLevel(index);
    this.runLevel(level, daily);
  }

  playDaily() {
    if (this.save.dailyDone === dayKey(Date.now())) return toast('Daily puzzle done — come back tomorrow!');
    this.play(dailyIndex(), true);
  }

  private runLevel(level: LevelDef, daily: boolean) {
    const s = this.save;
    const game = new Game(level);
    // a little help on a level the player keeps losing
    const help = daily ? 0 : helpSpace(s, level.index);
    game.capacity += help;
    const view = new BoardView();
    view.setGame(game);
    view.speed = s.settings.speed;
    const tutorial = !daily && level.index < 3;
    view.hint = tutorial;
    let landed = 0;
    let continues = 0;
    let ended = false;

    const progressFill = h('div', { class: 'progress-fill' });
    const pct = h('span', {}, '0%');
    const starsEl = h('span', { class: 'stars-live' }, '⭐⭐⭐');
    const comboEl = h('div', { class: 'combo' });
    const boardWrap = h('div', { class: 'board-wrap' }, view.canvas, comboEl);
    const beltBar = h('div', { class: 'belt' });
    const boosterBar = h('div', { class: 'boosters' });
    const speedBtn = h('button', { class: 'pill speed', onclick: () => {
      s.settings.speed = (s.settings.speed % 3 + 1) as 1 | 2 | 3;
      view.speed = s.settings.speed;
      speedBtn.textContent = `${s.settings.speed}× ⏩`;
      persist(s);
    } }, `${s.settings.speed}× ⏩`);

    view.onLand = () => {
      landed++;
      sfx.pop(game.combo);
      const p = Math.round((landed / game.total) * 100);
      progressFill.style.width = p + '%';
      pct.textContent = p + '%';
    };

    const moreSpace = (n: number) => {
      game.addCapacity(n);
      view.syncCapacity();
    };

    // debug/test hook for automated play-tests: only in dev builds or with ?debug=1
    if (import.meta.env.DEV || new URLSearchParams(location.search).get('debug') === '1') (window as unknown as { mosaicDebug: unknown }).mosaicDebug = {
      game,
      tap: (bi: number) => view.onTap?.(bi),
      smartTap: () => { const bi = carefulMove(game); if (bi >= 0) view.onTap?.(bi); return bi; },
      anyTap: () => { const bi = game.boxes.findIndex((b) => game.tappable(b) && game.fits(b)); if (bi >= 0) view.onTap?.(bi); return bi; },
    };
    view.onTap = (bi) => {
      const box = game.boxes[bi];
      if (game.status !== 'playing') return;
      if (game.isCovered(box)) return toast('That box is covered. Clear the box on top first');
      if (box.state !== 'full') return;
      if (!game.fits(box)) return toast('Not enough room on the conveyor');
      sfx.tap();
      handle(game.tap(bi));
    };

    const renderBelt = () => {
      const used = game.belt.length;
      const stuck = game.belt.filter((b) => !game.canDeliver(b.color)).length;
      const danger = used >= game.capacity - 3;
      beltBar.replaceChildren(...[
        h('div', { class: 'belt-info' },
          h('b', {}, `Conveyor ${used}/${game.capacity}`),
          stuck ? h('span', { class: 'warn' }, `⚠️ ${stuck} bead${stuck > 1 ? 's' : ''} with nowhere to go`) : h('span', { class: 'ok' }, 'running smoothly'),
        ),
        h('div', { class: 'belt-meter' + (danger ? ' danger' : '') }, h('i', { style: `width:${Math.min(100, (used / game.capacity) * 100)}%` })),
        continues < ECONOMY_CONTINUES
          ? h('button', { class: 'belt-ad', onclick: () => this.rewardThen('continue_slot', () => { continues++; moreSpace(5); renderAll(); }) }, '+5 ', h('span', { class: 'adbadge' }, 'AD'))
          : null,
      ].filter((x) => x !== null) as HTMLElement[]);
    };

    const renderBoosters = () => {
      boosterBar.replaceChildren(
        ...BOOSTERS.map((b) => {
          const n = s.boosters[b.id];
          return h('button', { class: 'booster', title: b.help, onclick: () => useBooster(b.id) }, h('span', { class: 'bi' }, b.icon), h('span', { class: 'bn' }, b.name), h('span', { class: 'bc' + (n ? '' : ' plus') }, n ? String(n) : '+'));
        }),
      );
    };

    const renderAll = () => {
      renderBelt();
      renderBoosters();
      starsEl.textContent = '⭐'.repeat(game.stars()) + '☆'.repeat(3 - game.stars());
    };

    const useBooster = (id: Booster) => {
      if (game.status === 'won') return;
      if (s.boosters[id] <= 0) return this.boosterOffer(id, renderBoosters);
      let ok = true;
      if (id === 'shuffle') ok = game.shuffle();
      if (id === 'slot') {
        ok = game.capacity < 60;
        if (ok) moreSpace(5);
      }
      if (id === 'paint') {
        const ev = game.fillSlots(6);
        ok = ev.some((e) => e.type === 'deliver');
        handle(ev);
      }
      if (!ok) return toast(id === 'shuffle' ? 'Need at least two uncovered boxes to shuffle' : id === 'paint' ? 'Open a box first, then fill it' : 'Conveyor is already at max length');
      s.boosters[id]--;
      s.stats.boostersUsed = (s.stats.boostersUsed ?? 0) + 1;
      persist(s);
      sfx.combo(3);
      renderAll();
    };

    const showCombo = (n: number, coins: number) => {
      s.stats.bestCombo = Math.max(s.stats.bestCombo ?? 0, n);
      comboEl.innerHTML = `COMBO ×${n}!` + (coins ? `<small>+${coins} 🪙</small>` : '');
      comboEl.classList.remove('show');
      void comboEl.offsetWidth;
      comboEl.classList.add('show');
      sfx.combo(n);
    };

    const handle = (events: GameEvent[]) => {
      let dirty = false;
      const now = performance.now();
      for (const e of events) {
        if (e.type === 'load') view.load(e.box, e.beads, now);
        else if (e.type === 'unload') view.unload(e.beadIds);
        else if (e.type === 'deliver') view.deliver(e.beadId, e.box, e.slot, e.color, now);
        else if (e.type === 'boxDone') {
          view.boxDone(e.box, now);
          if (game.boxes[e.box].def.frame.length) setTimeout(() => sfx.combo(6), 250 / view.speed);
        }
        else if (e.type === 'combo') showCombo(e.combo, e.coins);
        else if (e.type === 'lost') {
          sfx.fail();
          setTimeout(() => this.failModal(game, () => { continues++; }, () => continues, moreSpace, renderAll, () => quit(true)), 500);
        }
        if (e.type !== 'combo') dirty = true;
      }
      if (dirty) renderAll();
    };

    const quit = (lostLife: boolean) => {
      ended = true;
      if (lostLife) {
        if (!daily) s.fails[level.index] = (s.fails[level.index] ?? 0) + 1;
        tickLives(s);
        s.lives = Math.max(0, s.lives - 1);
        s.stats.levelsLost++;
        persist(s);
      }
      this.home();
    };

    const el = h(
      'div',
      { class: 'screen game' + (level.kind !== 'normal' ? ' ' + level.kind : '') },
      h('div', { class: 'hud' },
        h('button', { class: 'pill', onclick: () => {
          if (landed === 0) return quit(false);
          void confirmDialog('Quit this level? You will lose a life.').then((y) => y && quit(true));
        } }, '✕'),
        h('div', { class: 'pill level-pill' }, daily ? '📅 Daily' : `Level ${level.index + 1}${level.kind === 'hard' ? ' 🔥' : level.kind === 'boss' ? ' 👑' : level.kind === 'picture' ? ' 🖼️' : ''}`),
        speedBtn,
      ),
      h('div', { class: 'progress' }, h('div', { class: 'progress-bar' }, progressFill), h('div', { class: 'progress-meta' }, h('span', {}, level.name), starsEl, pct)),
      boardWrap,
      tutorial || level.kind === 'picture' ? h('div', { class: 'coach' }, level.kind === 'picture'
        ? '🖼️ Picture level! Tap boxes to send their beads into the picture.'
        : level.index === 0
          ? '👆 Tap a box. Its beads ride the conveyor into the box of their color!'
          : level.index === 1
            ? 'An emptied box fills up with its frame color, then clears.'
            : 'Boxes on top must go first. Don’t let the conveyor fill with beads that fit nowhere!') : null,
      beltBar,
      boosterBar,
    );
    this.mount('game', el);
    if (help) toast(`🍀 A little help: +${help} conveyor space`);

    // the canvas is absolutely positioned, so the board area can shrink to whatever space the
    // panels below leave; re-fit whenever that space changes
    renderAll();
    const fit = () => {
      const r = boardWrap.getBoundingClientRect();
      view.resize(r.width, r.height - 4);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(boardWrap);
    fit();

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let winAt = 0;
    const frame = (now: number) => {
      acc += Math.min(250, now - last);
      last = now;
      const interval = 110 / view.speed; // one bead delivered per step
      while (acc >= interval) {
        acc -= interval;
        if (game.status === 'playing') handle(game.step());
      }
      view.draw(now);
      if (game.status === 'won' && !view.busy && !ended) {
        winAt ||= now + 400;
        if (now >= winAt) {
          ended = true;
          this.win(game, level, daily);
          return;
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    this.cleanup = () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }

  private failModal(game: Game, useContinue: () => void, continuesUsed: () => number, moreSpace: (n: number) => void, rerender: () => void, giveUp: () => void) {
    const again = () => this.failModal(game, useContinue, continuesUsed, moreSpace, rerender, giveUp);
    const p = Math.round(game.progress() * 100);
    const left = game.total - game.filledCount;
    const ring = h('div', { class: 'ring', style: `--p:${p}` }, h('div', { class: 'ring-in' }, h('b', {}, p + '%'), h('small', {}, `${left < 60 ? 'only ' : ''}${left} beads left`)));
    // only offer more space (ad, coins or a purchase) when it can still lead to a win
    const useful = usefulRescues(game, [5, 10, 15]);
    const helps = { 5: useful.has(5), 10: useful.has(10), 15: useful.has(15) };
    const anyHelp = useful.size > 0;
    const message = !anyHelp
      ? 'There is no way to finish from here, even with more conveyor space. Try the level again!'
      : p >= 60
        ? 'You were so close…'
        : 'Tip: tap boxes whose beads have an open box waiting for them.';
    modal({
      cls: 'fail',
      title: anyHelp ? 'Conveyor jammed!' : 'No more moves',
      dismissable: false,
      body: h('div', {}, h('div', { class: 'modal-body' }, message), ring),
      buttons: [
        helps[5] && {
          label: h('span', {}, '▶ Free +5 conveyor space ', h('span', { class: 'adbadge' }, 'AD')),
          class: 'green',
          disabled: continuesUsed() >= ECONOMY_CONTINUES,
          onClick: () => this.rewardThen('continue_slot', () => { useContinue(); moreSpace(5); rerender(); }, again),
        },
        helps[10] && {
          label: `+10 conveyor space · 🪙 ${fmt(ECONOMY.continueCoinCost)}`,
          class: 'purple',
          onClick: () => {
            if (this.save.coins < ECONOMY.continueCoinCost) {
              toast('Not enough coins');
              return again();
            }
            this.save.coins -= ECONOMY.continueCoinCost;
            persist(this.save);
            moreSpace(10);
            rerender();
          },
        },
        helps[15] && {
          label: h('span', {}, '💎 Rescue Pack · +15 space, 1,000 🪙 · ', h('b', {}, product('rescue_pack').price)),
          class: 'gold',
          onClick: async () => {
            if (await this.buy(product('rescue_pack'), false)) {
              moreSpace(15);
              rerender();
            } else again();
          },
        },
        { label: 'Give up (−1 ❤️)', class: 'ghost', onClick: giveUp },
      ].filter((b) => !!b),
    });
  }

  private win(game: Game, level: LevelDef, daily: boolean) {
    const s = this.save;
    sfx.win();
    const stars = game.stars();
    const base = (ECONOMY.levelCoins + game.coins) * (daily ? 2 : 1);
    if (daily) s.dailyDone = dayKey(Date.now());
    else {
      delete s.fails[level.index];
      s.stars[level.index] = Math.max(s.stars[level.index] ?? 0, stars);
      s.unlocked = Math.max(s.unlocked, level.index + 1);
    }
    const art = level.artId ? PICTURE_ARTS.find((a) => a.id === level.artId) : undefined;
    const newArt = !!art && !s.gallery.includes(art.id);
    if (art && newArt) s.gallery.push(art.id);
    const readyBefore = readyToCollect(s).length;
    s.stats.levelsWon++;
    if (daily) s.stats.dailyPuzzles = (s.stats.dailyPuzzles ?? 0) + 1;
    else if (buildKind(level.index) === 'boss') s.stats.bossWins = (s.stats.bossWins ?? 0) + 1;
    const newAwards = readyToCollect(s).length > readyBefore;
    persist(s);

    const claim = async (mult: number) => {
      s.coins += base * mult;
      persist(s);
      sfx.coin();
      wrap.remove();
      const adShown = await this.ads.maybeInterstitial(level.index + 1);
      this.home();
      if (newAwards) toast('🏆 Achievement unlocked! Collect it in Awards');
      // after a 3-star win (and no ad): show the store's own rating card once the map is back
      if (shouldAskForReview(s, stars, adShown)) setTimeout(() => void askForReview(s).then(() => persist(s)), 900);
    };
    const confetti = h('div', { class: 'confetti' });
    for (let i = 0; i < 60; i++) confetti.append(h('i', { style: `left:${Math.random() * 100}%;animation-delay:${Math.random() * 1.5}s;background:${['#ffc83d', '#ff5fa2', '#2fd27a', '#5aa9ff', '#fff'][i % 5]}` }));
    const wrap = h(
      'div',
      { class: 'win' },
      confetti,
      h('div', { class: 'win-title' }, art ? 'MASTERPIECE!' : 'LEVEL CLEAR!'),
      h('div', { class: 'win-stars' }, ...[0, 1, 2].map((i) => h('span', { class: i < stars ? 'on' : 'off' }, '⭐'))),
      art
        ? h('div', { class: 'win-card' }, thumbnail(artGrid(art), 200), h('b', {}, art.name), h('small', {}, newArt ? '🆕 Added to your gallery' : 'Already in your gallery'))
        : h('div', { class: 'win-card' }, h('div', { class: 'win-trophy' }, '🏆'), h('b', {}, `${level.boxes.length} boxes sorted`), h('small', {}, nextPictureHint(level.index))),
      h('div', { class: 'win-rewards' }, h('div', {}, '🪙', h('b', {}, `+${base}`)), h('div', {}, '⭐', h('b', {}, `${stars}/3`)), h('div', {}, '🖼️', h('b', {}, `${s.gallery.length}/${PICTURE_ARTS.length}`))),
      h('button', { class: 'btn gold big', onclick: () => this.rewardThen('win_x3', () => claim(ECONOMY.rewardedMultiplier)) }, `▶ Claim ${base * ECONOMY.rewardedMultiplier} 🪙 `, h('span', { class: 'x3' }, '×3')),
      h('button', { class: 'link', onclick: () => claim(1) }, `Claim ${base} only`),
    );
    document.body.appendChild(wrap);
  }

  // ======================= MONETIZATION HELPERS =======================
  /** Show a rewarded ad and run `grant` only if it was watched to the end. */
  private async rewardThen(p: RewardedPlacement, grant: () => void, onFail?: () => void) {
    const ok = await this.ads.rewarded(p);
    if (ok) grant();
    else {
      toast('No reward — video not completed or unavailable');
      onFail?.();
    }
  }

  async buy(p: Product, goHome = true): Promise<boolean> {
    if (!p.consumable && this.save.purchased.includes(p.id)) {
      toast('You already own this');
      return false;
    }
    const result = await this.store.buy(p);
    if (result === 'cancelled') return false;
    if (result === 'error') {
      toast('Purchase failed. You were not charged.');
      return false;
    }
    const s = this.save;
    if (p.grant.coins) s.coins += p.grant.coins;
    if (p.grant.boosters) for (const b of BOOSTERS) s.boosters[b.id] += p.grant.boosters;
    if (p.grant.lives) s.lives = Math.max(s.lives, p.grant.lives);
    if (!s.purchased.includes(p.id)) s.purchased.push(p.id);
    s.stats.purchases++;
    this.ads.onPurchase(!!p.removesAds);
    persist(s);
    sfx.coin();
    toast(`Purchased ${p.title}!`);
    if (goHome && document.body.dataset.screen === 'home') this.home();
    if (goHome && document.body.dataset.screen === 'shop') this.shop();
    return true;
  }

  private freeCoins() {
    if (this.ads.policy.freeCoinsLeft(Date.now()) <= 0) return toast('No more free coins today — come back tomorrow!');
    void this.rewardThen('free_coins', () => {
      this.ads.policy.useFreeCoins(Date.now());
      this.save.coins += ECONOMY.freeCoinsAmount;
      persist(this.save);
      sfx.coin();
      toast(`+${ECONOMY.freeCoinsAmount} 🪙`);
      if (document.body.dataset.screen === 'home') this.home();
      else if (document.body.dataset.screen === 'shop') this.shop();
    });
  }

  private boosterOffer(id: Booster, after: () => void) {
    const b = BOOSTERS.find((x) => x.id === id)!;
    const cost = ECONOMY.boosterCoinCost[id];
    modal({
      title: `${b.icon} ${b.name}`,
      body: b.help,
      buttons: [
        { label: h('span', {}, '▶ Get 1 free ', h('span', { class: 'adbadge' }, 'AD')), class: 'green', onClick: () => this.rewardThen('free_booster', () => { this.save.boosters[id]++; persist(this.save); after(); }) },
        { label: `Buy for 🪙 ${cost}`, class: 'purple', onClick: () => {
          if (this.save.coins < cost) return toast('Not enough coins');
          this.save.coins -= cost; this.save.boosters[id]++; persist(this.save); after();
        } },
        { label: 'Close', class: 'ghost', onClick: () => {} },
      ],
    });
  }

  private livesModal() {
    const s = this.save;
    const ms = tickLives(s);
    modal({
      title: s.lives > 0 ? `❤️ ${s.lives} lives` : 'Out of lives!',
      body: s.lives >= ECONOMY.maxLives ? 'Lives are full!' : `Next life in ${Math.ceil(ms / 60000)} min.`,
      buttons: [
        { label: h('span', {}, '▶ +1 Life ', h('span', { class: 'adbadge' }, 'AD')), class: 'green', disabled: s.lives >= ECONOMY.maxLives, onClick: () => this.rewardThen('free_life', () => { s.lives++; persist(s); this.home(); }) },
        { label: `Refill all · 🪙 ${fmt(ECONOMY.continueCoinCost)}`, class: 'purple', disabled: s.lives >= ECONOMY.maxLives, onClick: () => {
          if (s.coins < ECONOMY.continueCoinCost) return toast('Not enough coins');
          s.coins -= ECONOMY.continueCoinCost; s.lives = ECONOMY.maxLives; persist(s); this.home();
        } },
        { label: 'Close', class: 'ghost', onClick: () => {} },
      ],
    });
  }

  // ======================= SHOP =======================
  shop() {
    const s = this.save;
    const back = h('button', { class: 'pill', onclick: () => this.home() }, '←');
    const starter = product('starter_pack');
    const coinsGrid = h('div', { class: 'coin-grid' }, ...PRODUCTS.filter((p) => p.id.startsWith('coins_')).map((p) =>
      h('div', { class: 'coin-card' }, p.tag ? h('span', { class: 'tag' }, p.tag) : null, h('div', { class: 'ci' }, p.icon), h('b', {}, p.title.replace(' coins', '')), h('button', { class: 'btn green sm', onclick: () => this.buy(p) }, p.price)),
    ));
    const left = this.ads.policy.freeCoinsLeft(Date.now());
    const el = h(
      'div',
      { class: 'screen shop' },
      h('div', { class: 'hud' }, h('div', { class: 'row' }, back, h('h1', {}, 'Shop')), this.coinsPill()),
      h('div', { class: 'shop-body' },
        !s.purchased.includes('starter_pack') ? h('div', { class: 'offer' },
          h('span', { class: 'tag gold' }, '⏰ LIMITED'),
          h('div', { class: 'offer-row' }, h('div', { class: 'oi' }, starter.icon), h('div', {}, h('h2', {}, starter.title), h('p', {}, starter.desc))),
          h('div', { class: 'offer-row end' }, h('span', { class: 'value' }, starter.tag ?? ''), h('s', {}, '$9.99'), h('button', { class: 'btn gold', onclick: () => this.buy(starter) }, starter.price)),
        ) : null,
        h('div', { class: 'two' },
          h('div', { class: 'tile' }, h('div', { class: 'ti' }, '🚫📺'), h('b', {}, 'No Ads'), h('small', {}, s.ads.noAds ? 'Owned ✓' : 'Forever. Rewards stay free'), h('button', { class: 'btn green sm', disabled: s.ads.noAds, onclick: () => this.buy(product('no_ads')) }, s.ads.noAds ? 'Owned' : product('no_ads').price)),
          h('div', { class: 'tile dark' }, h('div', { class: 'ti' }, '👑'), h('b', {}, 'VIP Club'), h('small', {}, 'No ads · 2× coins · daily gift'), h('button', { class: 'btn gold sm', onclick: () => toast('VIP subscription: coming in the live-ops build') }, '$6.99/mo')),
        ),
        h('div', { class: 'free-row' }, h('span', { class: 'fi' }, '📺'), h('div', {}, h('b', {}, 'Free Coins'), h('small', {}, `Watch a video · ${left}/5 left today`)), h('button', { class: 'btn green sm', disabled: left <= 0, onclick: () => this.freeCoins() }, `+${ECONOMY.freeCoinsAmount} 🪙`)),
        h('div', { class: 'section' }, 'COINS'),
        coinsGrid,
        h('button', { class: 'link restore', onclick: () => this.restorePurchases() }, 'Restore purchases'),
        h('p', { class: 'fine' }, this.store.real ? 'Payments are handled by Google Play / the App Store.' : 'Prototype store: purchases are simulated, nothing is charged.'),
      ),
    );
    this.mount('shop', el);
  }

  // ======================= GALLERY =======================
  gallery() {
    const s = this.save;
    const ARTS = PICTURE_ARTS;
    const albums = [...new Set(ARTS.map((a) => a.album))];
    const back = h('button', { class: 'pill', onclick: () => this.home() }, '←');
    const grid = h('div', { class: 'gallery-grid' });
    const chips = h('div', { class: 'chips' });
    const show = (album: string) => {
      chips.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.album === album));
      grid.replaceChildren();
      ARTS.forEach((a, i) => {
        if (album !== 'All' && a.album !== album) return;
        const owned = s.gallery.includes(a.id);
        const grid2 = artGrid(a);
        const card = h('button', { class: 'art-card' + (owned ? '' : ' locked') }, owned ? thumbnail(grid2, 92) : h('div', { class: 'q' }, '?'), h('b', {}, owned ? a.name : `Level ${pictureLevelIndex(i) + 1}`));
        if (owned) card.addEventListener('click', () => this.artModal(a.name, grid2));
        grid.append(card);
      });
    };
    for (const al of ['All', ...albums]) {
      const n = ARTS.filter((a) => (al === 'All' || a.album === al) && s.gallery.includes(a.id)).length;
      const t = ARTS.filter((a) => al === 'All' || a.album === al).length;
      const b = h('button', { class: 'chip', onclick: () => show(al) }, `${al} ${n}/${t}`);
      b.dataset.album = al;
      chips.append(b);
    }
    const daily = buildLevel(dailyIndex());
    const dailyArt = PICTURE_ARTS.find((a) => a.id === daily.artId)!;
    const dailyDone = s.dailyDone === dayKey(Date.now());
    const el = h(
      'div',
      { class: 'screen gallery' },
      h('div', { class: 'hud' }, h('div', { class: 'row' }, back, h('h1', {}, 'My Gallery')), h('div', { class: 'pill pink' }, `🖼️ ${s.gallery.length}/${ARTS.length}`)),
      h('div', { class: 'daily' }, h('div', { class: 'daily-pic' }, dailyDone ? thumbnail(artGrid(dailyArt), 74) : h('div', { class: 'q small' }, '?')), h('div', {},
        h('small', {}, `📅 DAILY PUZZLE · ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`),
        h('h2', {}, dailyDone ? daily.name : 'Mystery picture'),
        h('button', { class: 'btn gold sm', disabled: dailyDone, onclick: () => this.playDaily() }, dailyDone ? 'Done ✓' : 'Play · 2× rewards'),
      )),
      chips,
      grid,
    );
    this.mount('gallery', el);
    show('All');
  }

  private artModal(name: string, art: ReturnType<typeof artGrid>) {
    const canvas = thumbnail(art, 260);
    modal({
      title: name,
      body: h('div', { class: 'art-big' }, canvas),
      buttons: [
        { label: '📤 Share', class: 'pink', keepOpen: true, onClick: () => shareCanvas(canvas, name) },
        { label: 'Close', class: 'ghost', onClick: () => {} },
      ],
    });
  }

  // ======================= SETTINGS =======================
  private settings() {
    const s = this.save;
    const toggle = (label: string, key: 'sound' | 'haptics') =>
      h('label', { class: 'toggle' }, label, h('input', { type: 'checkbox', ...(s.settings[key] ? { checked: '' } : {}), onchange: (e: Event) => {
        s.settings[key] = (e.target as HTMLInputElement).checked;
        fxSettings[key] = s.settings[key];
        persist(s);
      } }));
    modal({
      title: '⚙️ Settings',
      body: h('div', { class: 'settings' },
        toggle('Sound', 'sound'),
        toggle('Haptics', 'haptics'),
        h('div', { class: 'debug' },
          h('div', {}, `Ad provider: ${this.ads.providerName} · Store: ${this.store.name}`),
          h('div', {}, `Rewarded views: ${s.stats.rewardedViews} · Interstitials: ${s.stats.interstitials}`),
          h('div', {}, `Wins: ${s.stats.levelsWon} · Losses: ${s.stats.levelsLost} · Purchases: ${s.stats.purchases}`),
          h('div', {}, AD_TEST_MODE ? 'Ad test mode ON' : 'Tip: add ?adtest=1 to the URL to test interstitials early'),
        ),
        h('a', { class: 'privacy-link', href: PRIVACY_URL, target: '_blank', rel: 'noopener' }, 'Privacy policy'),
        this.ads.privacyOptionsRequired
          ? h('a', { class: 'privacy-link', href: '#', onclick: (e: Event) => {
            e.preventDefault();
            void this.ads.showPrivacyOptions();
          } }, 'Privacy choices (ads)')
          : null,
      ),
      buttons: [
        { label: 'Restore purchases', class: 'purple', onClick: () => this.restorePurchases() },
        { label: 'Reset progress', class: 'ghost', onClick: async () => {
          if (await confirmDialog('Delete all progress?')) {
            localStorage.clear();
            location.reload();
          }
        } },
        { label: 'Close', class: 'purple', onClick: () => {} },
      ],
    });
  }
}

const ECONOMY_CONTINUES = AD_RULES.rewarded.continuesPerLevel;
const buildKind = (i: number) => tuningFor(i).kind;

function nextPictureHint(index: number): string {
  let n = index + 1;
  while (tuningFor(n).kind !== 'picture') n++;
  return n === index + 1 ? 'Next up: a picture level! 🖼️' : `Picture level in ${n - index} levels 🖼️`;
}

async function shareCanvas(canvas: HTMLCanvasElement, name: string) {
  const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) return;
  const file = new File([blob], `${name}.png`, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    await nav.share({ files: [file], title: name, text: `I made “${name}” in ${GAME_TITLE}! 🎨` }).catch(() => {});
  } else {
    const a = h('a', { href: URL.createObjectURL(blob), download: `${name}.png` });
    a.click();
    toast('Image saved');
  }
}
