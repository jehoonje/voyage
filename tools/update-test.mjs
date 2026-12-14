// The app's must-update window (update.js): which versions count as newer, what is read from the App Store's
// lookup, and that it is only ever the app (never the web) and only after the game is up.
//   node tools/update-test.mjs
import { readFileSync } from 'fs';
import { compareVersions, readLookup } from '../src/update.js';

let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

ok('1.1.1 is newer than 1.1', compareVersions('1.1.1', '1.1') === 1);
ok('1.1.0 is the same as 1.1 (the store writes the .0)', compareVersions('1.1.0', '1.1') === 0 && compareVersions('1.1', '1.1.0') === 0);
ok('1.10 is newer than 1.9 (numbers, not letters)', compareVersions('1.10', '1.9') === 1);
ok('2 is newer than 1.9.9', compareVersions('2', '1.9.9') === 1);
ok('an older store version asks nothing (a new build out before the store has it)', compareVersions('1.1', '1.1.1') === -1);
ok('anything odd asks nothing', compareVersions('', '1.0') === 0 && compareVersions('1.2b', '1.0') === 0 && compareVersions(undefined, null) === 0);

// as the store answered on 14 Dec 2026
const real = { resultCount: 1, results: [{ version: '1.1.0', trackId: 6845651672, trackViewUrl: 'https://apps.apple.com/kr/app/%EC%97%90%EC%BD%94-%EB%A9%80%EB%A6%AC%EA%B0%80%EA%B8%B0/id6845651672?uo=4' }] };
const got = readLookup(real);
ok("the store's answer: its version and the game's page", got && got.version === '1.1.0' && got.url.startsWith('https://apps.apple.com/kr/app/'));
ok('no page link: one made from its id', readLookup({ results: [{ version: '1.2', trackId: 6845651672 }] }).url === 'https://apps.apple.com/app/id6845651672');
ok('only an App Store page is ever opened', readLookup({ results: [{ version: '9', trackViewUrl: 'https://evil.example/x' }] }) === null);
ok('not found, or a broken answer: nothing', readLookup({ resultCount: 0, results: [] }) === null && readLookup(null) === null && readLookup({ results: [{}] }) === null);

const src = readFileSync(new URL('../src/update.js', import.meta.url), 'utf8'), main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('only in the app', /export function watchForUpdate\(\) \{\n  if \(!isApp\(\)\) return;/.test(src));
ok('checked once the game is up, and again when the app comes back', /appBooted\(\); watchForUpdate\(\);/.test(main) && /App\.addListener\('resume', \(\) => check\(App\)\)/.test(src));
ok('newer on the store: the window that stays', /compareVersions\(store\.version, mine\.version\) > 0\) block\(store\.url\)/.test(src) && !/remove\(\)/.test(src));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')), spm = readFileSync(new URL('../ios/App/CapApp-SPM/Package.swift', import.meta.url), 'utf8');
ok("the app's version comes from the app itself (@capacitor/app, in the iOS project)", !!pkg.dependencies['@capacitor/app'] && /CapacitorApp/.test(spm));

console.log(bad ? `\n${bad} of ${n} checks failed` : `\nall ${n} checks passed`);
process.exit(bad ? 1 : 0);
