// Headless checks for the way out of another app's browser (src/inApp.js): who is asked, who never is, and by what door.
//   node tools/in-app-test.mjs
import { readFileSync } from 'node:fs';
globalThis.addEventListener ??= () => {};
const { inAppBrowser, linkOut, doorOut } = await import('../src/inApp.js');
const { default: KO } = await import('../src/i18n/ko.js');
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  ' + x : ''}`); };
const I = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)', A = 'Mozilla/5.0 (Linux; Android 15; SM-S921N Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36';
const who = (ua, e = {}) => { const a = inAppBrowser({ ua, ...e }); return a && a.name; };
for (const [n, ua] of [['Threads', I + ' Mobile/22F76 Barcelona 381.0.0.31.107 (iPhone17,3; iOS 18_5)'], ['Instagram', I + ' Mobile/22F76 Instagram 380.0.0'], ['KakaoTalk', I + ' Mobile/22F76 KAKAOTALK 25.4.0'], ['KakaoTalk', A + ' KAKAOTALK 10.8'],
  ['Threads', A + ' Barcelona 381.0 Android'], ['Facebook', I + ' Mobile/22F76 [FBAN/FBIOS;FBAV/500.0]'], ['LINE', I + ' Mobile/22F76 Safari Line/15.1'], ['NAVER', I + ' Mobile/22F76 Safari/605.1 NAVER(inapp; search; 2000; 12.1)'], ['', I + ' Mobile/22F76'], ['', A]]) ok(`asked in ${n || 'an app that does not say its name'}`, who(ua) === n, String(who(ua)));
for (const [n, ua] of [['Safari', I + ' Version/18.5 Mobile/15E148 Safari/604.1'], ['Chrome on an iPhone', I + ' CriOS/130.0 Mobile/15E148 Safari/604.1'], ['Chrome on Android', A.replace('; wv', '').replace('Version/4.0 ', '')], ['Samsung Internet', A.replace('; wv', '').replace('Version/4.0', 'SamsungBrowser/27.0')],
  ['Safari on a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15'], ['Chrome on Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36']]) ok(`never in ${n}`, who(ua) === null);
ok('never in our own app, a web view as it is', who(I + ' Mobile/22F76', { own: true }) === null && who(I + ' Mobile/22F76', { protocol: 'capacitor:' }) === null && who(A, { own: true }) === null);
ok('nor in the game kept on the home screen', who(I + ' Mobile/22F76', { installed: true }) === null);
const src = readFileSync(new URL('../src/inApp.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('our app is known three ways: by isApp, by its bridge, by its address', /own = isApp\(\) \|\| .*messageHandlers\.bridge.*androidBridge/.test(src) && /protocol: location\.protocol/.test(src));
ok('asked before the title screen is made', main.indexOf('offerBrowser();') > 0 && main.indexOf('offerBrowser();') < main.indexOf('createAccount({'));
const U = 'https://voyage-beta-one.vercel.app/?at=780,2800';
ok('the address goes over without what the app hung on it', linkOut(U + '&fbclid=abc&xmt=q#x').replace('%2C', ',') === U && linkOut('https://voyage-beta-one.vercel.app/') === 'https://voyage-beta-one.vercel.app/');
ok('each by its door', doorOut({ name: 'Threads', ios: true }, U) === 'x-safari-' + U && doorOut({ name: 'KakaoTalk', ios: true }, U).startsWith('kakaotalk://web/openExternal?url=https%3A') && doorOut({ name: 'LINE', ios: true }, U).endsWith('&openExternalBrowser=1')
  && /^intent:\/\/voyage-beta-one\.vercel\.app\/\?at=780,2800#Intent;scheme=https;.*;end$/.test(doorOut({ name: 'Threads', android: true }, U)));
{ const miss = [...src.matchAll(/tt\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]).filter((q) => !(q in KO)); ok('all of it in Korean', !miss.length, miss.join(' | ')); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
