// Writes public/app-ads.txt from the AdMob app id (build variable ADMOB_APP_ID_ANDROID or
// ADMOB_PUBLISHER_ID). AdMob reads this file from the root of the developer website listed in
// Google Play to confirm the ads in the app are yours. Without an id nothing is written.
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../public/app-ads.txt', import.meta.url));
const raw = (process.env.ADMOB_PUBLISHER_ID || process.env.ADMOB_APP_ID_ANDROID || '').trim();
const m = raw.match(/pub-\d{10,20}/);
if (m) {
  writeFileSync(out, `google.com, ${m[0]}, DIRECT, f08c47fec0942fa0\n`);
  console.log(`app-ads.txt written for ${m[0].slice(0, 10)}…`);
} else {
  if (existsSync(out)) rmSync(out);
  console.log('app-ads.txt skipped (no ADMOB_APP_ID_ANDROID / ADMOB_PUBLISHER_ID)');
}
