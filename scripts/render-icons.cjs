// Renders assets/*.svg to PNG (needs Playwright + Chromium). Then: npx @capacitor/assets generate
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const files = [['icon-only', 1024], ['icon-foreground', 1024], ['icon-background', 1024], ['splash', 2732], ['splash-dark', 2732]];
(async () => {
  const b = await chromium.launch();
  for (const [name, size] of files) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    const svg = fs.readFileSync(path.join(__dirname, '..', 'assets', name + '.svg'), 'utf8');
    await p.setContent(`<html><head><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@700&display=swap" rel="stylesheet"><style>html,body{margin:0;background:transparent}</style></head><body>${svg}</body></html>`);
    await p.waitForTimeout(800);
    await p.screenshot({ path: path.join(__dirname, '..', 'assets', name + '.png'), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    await p.close();
  }
  // Play Store listing icon: 512x512, no transparency
  const p = await b.newPage({ viewport: { width: 512, height: 512 } });
  await p.setContent(`<html><body style="margin:0"><img src="data:image/png;base64,${fs.readFileSync(path.join(__dirname, '..', 'assets', 'icon-only.png')).toString('base64')}" width="512" height="512"></body></html>`);
  fs.mkdirSync(path.join(__dirname, '..', 'docs', 'store'), { recursive: true });
  await p.screenshot({ path: path.join(__dirname, '..', 'docs', 'store', 'play-icon-512.png') });
  await b.close();
  console.log('rendered');
})();
