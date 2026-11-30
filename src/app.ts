import { AdManager } from './ads';
import { dayKey } from './ads/policy';
import type { RewardedPlacement } from './ads/types';
import { AD_RULES, AD_TEST_MODE, ECONOMY, GAME_TITLE } from './config';
import { ARTS } from './game/art';
import { Game } from './game/engine';
import { buildLevel, tuningFor } from './game/levels';
import type { GameEvent, LevelDef } from './game/types';
import { PRODUCTS, product, purchase, type Product } from './iap/store';
import { loadSave, persist, tickLives, touchStreak, type Booster, type SaveData } from './meta/save';
import { BoardView, thumbnail } from './ui/board';
import { confirmDialog, fmt, h, modal, pieceEl, toast } from './ui/dom';
import { fxSettings, sfx } from './ui/fx';

const BOOSTERS: { id: Booster; icon: string; name: string; help: string }[] = [
  { id: 'magnet', icon: '🧲', name: 'Magnet', help: 'Send stuck tray pieces back to the pool' },
  { id: 'shuffle', icon: '🔀', name: 'Shuffle', help: 'Bring playable pieces to the top' },
  { id: 'slot', icon: '➕', name: 'Slot', help: '+1 tray slot for this level' },
  { id: 'paint', icon: '🌈', name: 'Paint', help: 'Instantly paint 15 beads' },
];

const dayNumber = () => Math.floor(Date.now() / 86_400_000);
const dailyIndex = () => ARTS.length + (dayNumber() % ARTS.length);

export class App {
  save: SaveData = loadSave();
  ads = new AdManager(this.save);
  private root = document.getElementById('app')!;
  private cleanup: (() => void) | null = null;
  private timer = 0;

  async start() {
    fxSettings.sound = this.save.settings.sound;
    fxSettings.haptics = this.save.settings.haptics;
    await this.ads.init();
    this.home();
    if (touchStreak(this.save)) {
      const reward = Math.min(this.save.streak.count, 7) * 20;
      this.save.coins += reward;
      persist(this.save);
      setTimeout(() => {
        modal({
          title: `🔥 Day ${this.save.streak.count} streak!`,
          body: h('div', { class: 'modal-body' }, `Daily login reward: +${reward} 🪙`, h('br'), h('small', {}, 'Come back tomorrow for more — rewards grow up to day 7.')),
          buttons: [{ label: 'Collect', class: 'gold', onClick: () => (sfx.coin(), this.home()) }],
        });
      }, 300);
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
        kind === 'boss' ? '👑' : String(i + 1),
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
      h('div', { class: 'world-title' }, `${GAME_TITLE} · World ${Math.floor(current / 20) + 1}`),
      map,
      rail('left',
        railBtn('📅', 'Daily', () => this.playDaily(), dailyAvailable ? '2×' : '✓', 'purple'),
        railBtn('📺', 'Free 🪙', () => this.freeCoins(), String(this.ads.policy.freeCoinsLeft(Date.now())), 'green'),
        railBtn('🖼️', 'Gallery', () => this.gallery(), String(s.gallery.length), 'pink'),
      ),
      rail('right',
        !starterOwned ? railBtn('🎁', '$1.99', () => this.buy(product('starter_pack')), 'SALE', 'gold') : null,
        !s.ads.noAds ? railBtn('🚫', 'No Ads', () => this.buy(product('no_ads')), undefined, 'blue') : null,
        railBtn('🛒', 'Shop', () => this.shop(), undefined, 'pink'),
      ),
      h('div', { class: 'play-wrap' },
        h('button', { class: 'btn green play', onclick: () => this.play(current) }, `▶ Level ${current + 1}`),
        kind !== 'normal' ? h('span', { class: 'tag' }, kind === 'boss' ? 'BOSS 👑' : 'HARD 🔥') : null,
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
    const view = new BoardView();
    view.setLevel(level);
    view.speed = s.settings.speed;
    const tutorial = !daily && level.index < 3;
    let landed = 0;
    let continues = 0;
    let ended = false;

    const progressFill = h('div', { class: 'progress-fill' });
    const pct = h('span', {}, '0%');
    const starsEl = h('span', { class: 'stars-live' }, '⭐⭐⭐');
    const comboEl = h('div', { class: 'combo' });
    const boardWrap = h('div', { class: 'board-wrap' }, view.canvas, comboEl);
    const tray = h('div', { class: 'tray-slots' });
    const trayHead = h('div', { class: 'tray-head' });
    const pool = h('div', { class: 'pool' });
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

    const renderTray = () => {
      tray.replaceChildren();
      const used = game.tray.filter(Boolean).length;
      trayHead.replaceChildren(h('span', {}, `TRAY ${used}/${game.tray.length}`), used >= game.tray.length - 1 ? h('span', { class: 'warn' }, '⚠️ almost full!') : h('span', {}, ''));
      game.tray.forEach((t) => {
        if (!t) return tray.append(h('div', { class: 'slot' }));
        const stuck = !game.canLaunch(t.piece.color);
        tray.append(h('div', { class: 'slot' + (stuck ? ' stuck' : '') }, pieceEl(level.palette[t.piece.color], t.remaining, 10), h('span', { class: 'count' }, String(t.remaining)), stuck ? h('span', { class: 'wait' }, 'waiting') : null));
      });
      if (continues < ECONOMY_CONTINUES && game.tray.length < 7) {
        tray.append(h('button', { class: 'slot ad-slot', onclick: () => this.rewardThen('continue_slot', () => { continues++; game.addSlot(); renderAll(); }) }, h('b', {}, '+1'), h('span', { class: 'adbadge' }, 'AD')));
      }
    };

    const renderPool = () => {
      pool.replaceChildren();
      const full = game.freeSlot() < 0;
      game.columns.forEach((col, ci) => {
        const c = h('div', { class: 'col' });
        if (col[0]) {
          const p = col[0];
          const fits = tutorial && game.canLaunch(p.color);
          const card = h('button', { class: 'card' + (full ? ' disabled' : '') + (fits ? ' fits' : '') }, pieceEl(level.palette[p.color], p.count, 12), p.count > 9 ? h('span', { class: 'count' }, String(p.count)) : null);
          card.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            if (game.freeSlot() < 0) return toast('Tray is full!');
            sfx.tap();
            handle(game.tap(ci));
          });
          c.append(card);
        } else c.append(h('div', { class: 'card empty' }));
        if (col[1]) c.append(h('div', { class: 'card next' }, pieceEl(level.palette[col[1].color], col[1].count, 8)));
        if (col.length > 2) c.append(h('div', { class: 'depth' }, `+${col.length - 2}`));
        pool.append(c);
      });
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
      renderTray();
      renderPool();
      renderBoosters();
      starsEl.textContent = '⭐'.repeat(game.stars()) + '☆'.repeat(3 - game.stars());
    };

    const useBooster = (id: Booster) => {
      if (game.status === 'won') return;
      if (s.boosters[id] <= 0) return this.boosterOffer(id, renderBoosters);
      let ok = true;
      if (id === 'magnet') ok = game.magnet() > 0;
      if (id === 'shuffle') ok = game.shuffle() > 0;
      if (id === 'slot') ok = game.addSlot();
      if (id === 'paint') handle(game.paint(15));
      if (!ok) return toast(id === 'magnet' ? 'No stuck pieces in the tray' : id === 'shuffle' ? 'Nothing to shuffle' : 'Max slots reached');
      s.boosters[id]--;
      persist(s);
      sfx.combo(3);
      renderAll();
    };

    const showCombo = (n: number, coins: number) => {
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
        if (e.type === 'bead') {
          view.launch(e.cell, e.color, now, e.slot >= 0);
          dirty = true;
        } else if (e.type === 'tap' || e.type === 'pieceDone') dirty = true;
        else if (e.type === 'combo') showCombo(e.combo, e.coins);
        else if (e.type === 'lost') {
          sfx.fail();
          setTimeout(() => this.failModal(game, level, () => { continues++; }, () => continues, renderAll, () => quit(true)), 500);
        }
      }
      if (dirty) renderAll();
    };

    const quit = (lostLife: boolean) => {
      ended = true;
      if (lostLife) {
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
        h('div', { class: 'pill level-pill' }, daily ? '📅 Daily' : `Level ${level.index + 1}${level.kind === 'hard' ? ' 🔥' : level.kind === 'boss' ? ' 👑' : ''}`),
        speedBtn,
      ),
      h('div', { class: 'progress' }, h('div', { class: 'progress-bar' }, progressFill), h('div', { class: 'progress-meta' }, h('span', {}, level.name), starsEl, pct)),
      boardWrap,
      tutorial ? h('div', { class: 'coach' }, level.index === 0
        ? '👇 Beads stack from the bottom up. Tap pieces whose color fits a glowing cell.'
        : level.index === 1
          ? 'Pieces that don’t fit yet wait in the tray. 5 waiting = game over!'
          : 'Look at the glowing cells before you tap. Keep a tray slot free!') : null,
      h('div', { class: 'tray' }, trayHead, tray),
      pool,
      boosterBar,
    );
    this.mount('game', el);

    // the canvas is absolutely positioned, so the board area can shrink to whatever space the
    // tray and pool leave; re-fit whenever that space changes
    renderAll();
    const fit = () => {
      const r = boardWrap.getBoundingClientRect();
      view.resize(Math.min(r.width, r.height) - 12);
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
      const interval = 110 / view.speed; // one bead per step
      while (acc >= interval) {
        acc -= interval;
        if (game.status === 'playing') handle(game.step());
      }
      view.draw(now);
      if (game.status === 'won' && !view.busy && !ended) {
        winAt ||= now + 350;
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

  private failModal(game: Game, level: LevelDef, useContinue: () => void, continuesUsed: () => number, rerender: () => void, giveUp: () => void) {
    const p = Math.round(game.progress() * 100);
    const left = game.total - game.filledCount;
    const ring = h('div', { class: 'ring', style: `--p:${p}` }, h('div', { class: 'ring-in' }, h('b', {}, p + '%'), h('small', {}, `${left < 60 ? 'only ' : ''}${left} beads left`)));
    const revive = () => {
      game.magnet();
      rerender();
    };
    modal({
      cls: 'fail',
      title: 'Tray is full!',
      dismissable: false,
      body: h('div', {}, h('div', { class: 'modal-body' }, p >= 60 ? 'You were so close…' : 'Don’t give up — keep a free slot next time!'), ring),
      buttons: [
        {
          label: h('span', {}, '▶ Free +1 Slot ', h('span', { class: 'adbadge' }, 'AD')),
          class: 'green',
          disabled: continuesUsed() >= ECONOMY_CONTINUES,
          onClick: () => this.rewardThen('continue_slot', () => { useContinue(); game.addSlot(); rerender(); }, () => this.failModal(game, level, useContinue, continuesUsed, rerender, giveUp)),
        },
        {
          label: `+1 Slot & clear stuck · 🪙 ${fmt(ECONOMY.continueCoinCost)}`,
          class: 'purple',
          onClick: () => {
            if (this.save.coins < ECONOMY.continueCoinCost) {
              toast('Not enough coins');
              return this.failModal(game, level, useContinue, continuesUsed, rerender, giveUp);
            }
            this.save.coins -= ECONOMY.continueCoinCost;
            persist(this.save);
            game.addSlot();
            revive();
          },
        },
        {
          label: h('span', {}, '💎 Rescue Pack · +3 slots, 1,000 🪙 · ', h('b', {}, '$1.99')),
          class: 'gold',
          onClick: async () => {
            const ok = await this.buy(product('rescue_pack'), false);
            if (ok) {
              game.addSlot(); game.addSlot(); game.addSlot();
              revive();
            } else this.failModal(game, level, useContinue, continuesUsed, rerender, giveUp);
          },
        },
        { label: 'Give up (−1 ❤️)', class: 'ghost', onClick: giveUp },
      ],
    });
  }

  private win(game: Game, level: LevelDef, daily: boolean) {
    const s = this.save;
    sfx.win();
    const stars = game.stars();
    const base = (ECONOMY.levelCoins + game.coins) * (daily ? 2 : 1);
    if (daily) s.dailyDone = dayKey(Date.now());
    else {
      s.stars[level.index] = Math.max(s.stars[level.index] ?? 0, stars);
      s.unlocked = Math.max(s.unlocked, level.index + 1);
    }
    const newArt = !s.gallery.includes(level.artId);
    if (newArt) s.gallery.push(level.artId);
    s.stats.levelsWon++;
    persist(s);

    const claim = async (mult: number) => {
      s.coins += base * mult;
      persist(s);
      sfx.coin();
      wrap.remove();
      await this.ads.maybeInterstitial(level.index + 1);
      this.home();
    };
    const confetti = h('div', { class: 'confetti' });
    for (let i = 0; i < 60; i++) confetti.append(h('i', { style: `left:${Math.random() * 100}%;animation-delay:${Math.random() * 1.5}s;background:${['#ffc83d', '#ff5fa2', '#2fd27a', '#5aa9ff', '#fff'][i % 5]}` }));
    const wrap = h(
      'div',
      { class: 'win' },
      confetti,
      h('div', { class: 'win-title' }, 'MASTERPIECE!'),
      h('div', { class: 'win-stars' }, ...[0, 1, 2].map((i) => h('span', { class: i < stars ? 'on' : 'off' }, '⭐'))),
      h('div', { class: 'win-card' }, thumbnail(level, 200), h('b', {}, level.name), h('small', {}, newArt ? '🆕 Added to your gallery' : 'Already in your gallery')),
      h('div', { class: 'win-rewards' }, h('div', {}, '🪙', h('b', {}, `+${base}`)), h('div', {}, '⭐', h('b', {}, `${stars}/3`)), h('div', {}, '🖼️', h('b', {}, `${s.gallery.length}/${ARTS.length}`))),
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
    const ok = await purchase(p, confirmDialog);
    if (!ok) return false;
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
          h('div', { class: 'tile' }, h('div', { class: 'ti' }, '🚫📺'), h('b', {}, 'No Ads'), h('small', {}, s.ads.noAds ? 'Owned ✓' : 'Forever. Rewards stay free'), h('button', { class: 'btn green sm', disabled: s.ads.noAds, onclick: () => this.buy(product('no_ads')) }, s.ads.noAds ? 'Owned' : '$4.99')),
          h('div', { class: 'tile dark' }, h('div', { class: 'ti' }, '👑'), h('b', {}, 'VIP Club'), h('small', {}, 'No ads · 2× coins · daily gift'), h('button', { class: 'btn gold sm', onclick: () => toast('VIP subscription: coming in the live-ops build') }, '$6.99/mo')),
        ),
        h('div', { class: 'free-row' }, h('span', { class: 'fi' }, '📺'), h('div', {}, h('b', {}, 'Free Coins'), h('small', {}, `Watch a video · ${left}/5 left today`)), h('button', { class: 'btn green sm', disabled: left <= 0, onclick: () => this.freeCoins() }, `+${ECONOMY.freeCoinsAmount} 🪙`)),
        h('div', { class: 'section' }, 'COINS'),
        coinsGrid,
        h('p', { class: 'fine' }, 'Prototype store: purchases are simulated, nothing is charged.'),
      ),
    );
    this.mount('shop', el);
  }

  // ======================= GALLERY =======================
  gallery() {
    const s = this.save;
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
        const lvl = buildLevel(i);
        const card = h('button', { class: 'art-card' + (owned ? '' : ' locked') }, owned ? thumbnail(lvl, 92) : h('div', { class: 'q' }, '?'), h('b', {}, owned ? a.name : `Level ${i + 1}`));
        if (owned) card.addEventListener('click', () => this.artModal(lvl));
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
    const dailyDone = s.dailyDone === dayKey(Date.now());
    const el = h(
      'div',
      { class: 'screen gallery' },
      h('div', { class: 'hud' }, h('div', { class: 'row' }, back, h('h1', {}, 'My Gallery')), h('div', { class: 'pill pink' }, `🖼️ ${s.gallery.length}/${ARTS.length}`)),
      h('div', { class: 'daily' }, h('div', { class: 'daily-pic' }, thumbnail(daily, 74, dailyDone ? undefined : () => false)), h('div', {},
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

  private artModal(level: LevelDef) {
    const canvas = thumbnail(level, 260);
    modal({
      title: level.name,
      body: h('div', { class: 'art-big' }, canvas),
      buttons: [
        { label: '📤 Share', class: 'pink', keepOpen: true, onClick: () => shareCanvas(canvas, level.name) },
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
          h('div', {}, `Ad provider: ${this.ads.providerName}`),
          h('div', {}, `Rewarded views: ${s.stats.rewardedViews} · Interstitials: ${s.stats.interstitials}`),
          h('div', {}, `Wins: ${s.stats.levelsWon} · Losses: ${s.stats.levelsLost} · Purchases: ${s.stats.purchases}`),
          h('div', {}, AD_TEST_MODE ? 'Ad test mode ON' : 'Tip: add ?adtest=1 to the URL to test interstitials early'),
        ),
      ),
      buttons: [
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
