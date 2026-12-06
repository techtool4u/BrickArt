/**
 * Builds the Play Store screenshots (1080x1920) and feature graphic (1024x500) in docs/store/
 * from raw in-game captures. Usage: node scripts/store-graphics.cjs <folder with raw captures>
 * Feature graphic only (no captures needed): node scripts/store-graphics.cjs --feature-only
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const FEATURE_ONLY = process.argv[2] === '--feature-only';
const RAW = process.argv[2];
const OUT = path.join(__dirname, '..', 'docs', 'store');
const b64 = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const FONT = '<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap" rel="stylesheet">';

const slides = [
  ['1-conveyor', 'Tap a box,<br>watch the beads <em>ride!</em>', 'Every bead finds the box of its color', '#8b5cff', '#5a2fe0'],
  ['2-stack', 'Sort the colors,<br><em>clear the pile</em>', 'Boxes stacked on boxes. Plan your moves!', '#ff7ac0', '#d63384'],
  ['3-picture', 'Build <em>pixel art</em><br>bead by bead', 'Pictures appear row by row', '#33c9c1', '#178f9b'],
  ['4-win', 'Collect every<br><em>masterpiece</em>', '45 pictures to unlock', '#ffb347', '#f2711c'],
  ['5-gallery', 'Your own<br><em>art gallery</em>', 'Plus a new daily picture puzzle', '#5aa9ff', '#2b6fd6'],
  ['6-map', 'Endless levels<br>to <em>explore</em>', 'New worlds, boss levels & boosters', '#2fc46a', '#16894a'],
];

const bead = (x, y, r, c) => `<i style="left:${x}px;top:${y}px;width:${r * 2}px;height:${r * 2}px;background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.85) 0 14%,rgba(255,255,255,0) 40%),${c}"></i>`;
const confetti = (w, h, n, seed) => {
  let s = seed, out = '';
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const cols = ['#ffe066', '#ff5fa2', '#ffffff', '#7fe0e0', '#ffb347', '#9ef0c4'];
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, size = 8 + r() * 16;
    // keep the headline area clear (top band of screenshots, text column of the feature graphic)
    if (h > 1000 ? y < 380 && x > 40 && x < w - 80 : x > 440 && y > 100 && y < 360) continue;
    out += bead(x, y, size, cols[i % cols.length]);
  }
  return out;
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const [i, [name, title, sub, c1, c2]] of (FEATURE_ONLY ? [] : slides).entries()) {
    const img = b64(path.join(RAW, name + '.png'));
    await page.setContent(`<html><head>${FONT}<style>
      body{margin:0;width:1080px;height:1920px;overflow:hidden;font-family:Fredoka,sans-serif;background:linear-gradient(160deg,${c1},${c2});position:relative}
      .beads i{position:absolute;border-radius:50%;opacity:.55;box-shadow:inset 0 -3px 0 rgba(0,0,0,.15)}
      h1{position:absolute;top:70px;left:60px;right:60px;margin:0;text-align:center;color:#fff;font-size:92px;line-height:1.02;font-weight:700;text-shadow:0 6px 0 rgba(0,0,0,.18)}
      h1 em{font-style:normal;color:#ffe066}
      p{position:absolute;top:298px;left:60px;right:60px;margin:0;text-align:center;color:rgba(255,255,255,.92);font-size:40px;font-weight:500}
      .phone{position:absolute;top:390px;left:50%;transform:translateX(-50%);width:820px;border-radius:62px;padding:16px;background:#1d1838;box-shadow:0 40px 80px rgba(20,10,60,.45)}
      .phone img{display:block;width:100%;border-radius:48px}
    </style></head><body><div class="beads">${confetti(1080, 1920, 26, i * 77 + 5)}</div><h1>${title}</h1><p>${sub}</p><div class="phone"><img src="${img}"></div></body></html>`);
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `screenshot-${i + 1}.png`), clip: { x: 0, y: 0, width: 1080, height: 1920 } });
  }
  // feature graphic 1024x500
  await page.setViewportSize({ width: 1024, height: 500 });
  const icon = fs.readFileSync(path.join(__dirname, '..', 'assets', 'icon-only.svg'), 'utf8');
  await page.setContent(`<html><head>${FONT}<style>
    body{margin:0;width:1024px;height:500px;overflow:hidden;font-family:Fredoka,sans-serif;background:radial-gradient(circle at 70% 40%,#a77dff,#6a3cf2 55%,#3d1fb0);position:relative}
    .beads i{position:absolute;border-radius:50%;opacity:.6;box-shadow:inset 0 -3px 0 rgba(0,0,0,.15)}
    .icon{position:absolute;left:70px;top:70px;width:360px;height:360px;border-radius:84px;overflow:hidden;box-shadow:0 26px 50px rgba(20,10,60,.5)}
    .icon svg{width:360px;height:360px}
    h1{position:absolute;left:480px;top:120px;margin:0;color:#fff;font-size:92px;font-weight:700;line-height:1;text-shadow:0 6px 0 rgba(0,0,0,.2)}
    p{position:absolute;left:484px;top:240px;margin:0;color:#ffe066;font-size:40px;font-weight:600}
    small{position:absolute;left:486px;top:300px;color:rgba(255,255,255,.88);font-size:28px;font-weight:500}
  </style></head><body><div class="beads">${confetti(1024, 500, 18, 31)}</div><div class="icon">${icon}</div><h1>Stone Rush</h1><p>Sort beads · Build pictures</p><small>A relaxing color-sorting puzzle</small></body></html>`);
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, 'feature-graphic.png'), clip: { x: 0, y: 0, width: 1024, height: 500 } });
  await b.close();
  console.log('store graphics written to docs/store/');
})();
