// Prints which ad / payment ids are configured and flags wrongly shaped ones.
// Values are public ids, but only a short prefix is printed. Never fails the build.
const checks = [
  ['ADMOB_APP_ID_ANDROID', /^ca-app-pub-\d+~\d+$/, 'AdMob app id: ca-app-pub-…~… (App settings → App ID)'],
  ['VITE_ADMOB_ANDROID_BANNER', /^ca-app-pub-\d+\/\d+$/, 'ad unit id: ca-app-pub-…/… (Ad units)'],
  ['VITE_ADMOB_ANDROID_INTERSTITIAL', /^ca-app-pub-\d+\/\d+$/, 'ad unit id: ca-app-pub-…/…'],
  ['VITE_ADMOB_ANDROID_REWARDED', /^ca-app-pub-\d+\/\d+$/, 'ad unit id: ca-app-pub-…/…'],
  ['VITE_ADMOB_IOS_BANNER', /^ca-app-pub-\d+\/\d+$/, 'ad unit id: ca-app-pub-…/…'],
  ['VITE_ADMOB_IOS_INTERSTITIAL', /^ca-app-pub-\d+\/\d+$/, 'ad unit id: ca-app-pub-…/…'],
  ['VITE_ADMOB_IOS_REWARDED', /^ca-app-pub-\d+\/\d+$/, 'ad unit id: ca-app-pub-…/…'],
  ['VITE_RC_ANDROID_KEY', /^(goog_|test_)\w+$/, 'RevenueCat public SDK key: goog_… (or test_… for the Test Store)'],
  ['VITE_RC_IOS_KEY', /^(appl_|test_)\w+$/, 'RevenueCat public SDK key: appl_…'],
];
let bad = 0;
for (const [name, re, hint] of checks) {
  const v = (process.env[name] ?? '').trim();
  if (!v) console.log(`·  ${name}: not set (test ads / simulated store are used)`);
  else if (re.test(v)) console.log(`✓  ${name}: ${v.slice(0, 14)}…`);
  else {
    bad++;
    console.log(`::warning title=${name} looks wrong::${name} = '${v.slice(0, 14)}…' is not a valid ${hint}. Falling back to test values.`);
  }
}
// each ad unit belongs to exactly one app and one format, so the same id may not be reused
const units = checks.filter(([n]) => n.startsWith('VITE_ADMOB_')).map(([n]) => [n, (process.env[n] ?? '').trim()]).filter(([, v]) => v);
const byValue = new Map();
for (const [n, v] of units) byValue.set(v, [...(byValue.get(v) ?? []), n]);
for (const names of byValue.values()) {
  if (names.length > 1) {
    bad++;
    console.log(`::warning title=Same ad unit used twice::${names.join(' = ')} have the same ad unit id. Each format (banner/interstitial/rewarded) and each app (Android/iOS) needs its own ad unit.`);
  }
}
if (/^test_/.test(process.env.VITE_RC_ANDROID_KEY ?? '')) console.log('ℹ  RevenueCat Test Store key: purchases are test-only. Replace with the goog_ key before release.');
console.log(bad ? `${bad} id(s) need fixing.` : 'Config looks good.');
