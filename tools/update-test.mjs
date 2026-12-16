// The app's must-update window (update.js): which versions count as newer, what is read from the App Store's
// lookup, and that it is only ever the app (never the web) and only after the game is up.
//   node tools/update-test.mjs
import { readFileSync } from 'fs';
import { compareVersions, readLookup, readRule, updateWanted, pickNotices } from '../src/update.js';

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
/* the rule from the dashboard (app_config 'ios') */
ok('no rule (or an odd one): force, as before', JSON.stringify(readRule(null)) === '{"mode":"force","min":null}' && readRule({ mode: 'nag', min: 'x' }).mode === 'force' && readRule({ min: 'x' }).min === null);
const F = readRule({ mode: 'force' }), SU = readRule({ mode: 'suggest' }), OFF = readRule({ mode: 'off' });
ok('force: a newer one on the store → the window that stays', updateWanted('1.1.1', '1.2', F) === 'force');
ok('suggest: the window with Later', updateWanted('1.1.1', '1.2', SU) === 'suggest');
ok('off: nothing', updateWanted('1.1.1', '1.2', OFF) === null);
ok('nothing newer out: nothing, whatever the rule', updateWanted('1.2', '1.2.0', F) === null && updateWanted('1.2', '1.1', F) === null && updateWanted('1.2', null, F) === null);
const M = readRule({ mode: 'off', min: '1.2' });
ok('below min: forced even with the mode off', updateWanted('1.1.1', '1.2', M) === 'force' && updateWanted('1.1.1', '1.3', readRule({ mode: 'suggest', min: '1.2' })) === 'force');
ok('…at or past min: the mode again', updateWanted('1.2', '1.3', M) === null && updateWanted('1.2', '1.3', readRule({ mode: 'suggest', min: '1.2' })) === 'suggest');
ok('min not on the store yet: not forced toward it', updateWanted('1.1.1', '1.1.2', readRule({ mode: 'off', min: '1.2' })) === null);

/* the notices */
const now = Date.parse('2026-12-15T03:00:00Z'), day = 864e5, iso = (t) => new Date(t).toISOString();
const row = (o) => ({ id: 1, title_ko: '업데이트 안내', body_ko: '새 버전을 받아 주세요', title_en: 'Update', body_en: 'Get the new version', audience: 'all', below_version: null, action: null, repeat: false, starts_at: iso(now - day), ends_at: iso(now + 2 * day), active: true, ...o });
const P = (rows, o = {}) => pickNotices(rows, { app: true, version: '1.1.1', ko: true, seen: [], now, ...o });
ok('in its days: shown, in Korean for a Korean player', P([row({})]).length === 1 && P([row({})])[0].title === '업데이트 안내' && P([row({})], { ko: false })[0].body === 'Get the new version');
ok('an empty language falls back to the other', P([row({ title_en: '', body_en: '' })], { ko: false })[0].title === '업데이트 안내');
ok('before its start, after its end, or turned off: not shown', P([row({ starts_at: iso(now + 1) })]).length === 0 && P([row({ ends_at: iso(now - 1) })]).length === 0 && P([row({ active: false })]).length === 0);
ok('once per device, unless it repeats', P([row({})], { seen: [1] }).length === 0 && P([row({ repeat: true })], { seen: [1] }).length === 1);
ok("the app's own: not on the web; the web's own: not in the app", P([row({ audience: 'app' })], { app: false }).length === 0 && P([row({ audience: 'web' })]).length === 0 && P([row({ audience: 'web' })], { app: false }).length === 1);
ok('below a version: only older apps (never the web)', P([row({ below_version: '1.2' })]).length === 1 && P([row({ below_version: '1.1.1' })]).length === 0 && P([row({ below_version: '1.2' })], { app: false, version: null }).length === 0);
ok('an Update button only in the app', P([row({ action: 'update' })])[0].update === true && P([row({ action: 'update' })], { app: false })[0].update === false);
ok('oldest first, three at most', P([row({ id: 5, starts_at: iso(now - 1000) }), row({ id: 2, starts_at: iso(now - 9000) }), row({ id: 3 }), row({ id: 4 })]).map((n) => n.id).join() === '3,4,2');
ok('very long text is cut, not shown whole', P([row({ body_ko: 'ㄱ'.repeat(900) })])[0].body.length === 600);

ok('the update: only in the app; the notices: everywhere', /if \(!isApp\(\)\) \{ check\(null\)/.test(src) && /const \[info, store, r\] = app \?/.test(src));
const sql = readFileSync(new URL('../supabase/migrations/20261214_notices.sql', import.meta.url), 'utf8');
ok('the tables: everyone reads (live notices only), nobody but the dashboard writes', /create policy "anyone reads live notices" on public\.notices for select to anon, authenticated\s+using \(active and starts_at <= now\(\) and ends_at > now\(\)\);/.test(sql) && /for select to anon, authenticated using \(true\);/.test(sql) && !/for (insert|update|delete|all)/.test(sql));
ok('checked once the game is up, and again when the app comes back', /appBooted\(\); watchForUpdate\(\);/.test(main) && /App\.addListener\('resume', \(\) => check\(App\)\.catch/.test(src));
ok('forced: a window with only Update, that nothing closes', /if \(want === 'force'\) \{\n    show\(\{ stays: true,[^\n]*buttons: \[\{ label: tt\('Update'\), go: toStore\(store\.url\) \}\] \}\);/.test(src) && /if \(open && open\.stays\) return;/.test(src));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')), spm = readFileSync(new URL('../ios/App/CapApp-SPM/Package.swift', import.meta.url), 'utf8');
ok("the app's version comes from the app itself (@capacitor/app, in the iOS project)", !!pkg.dependencies['@capacitor/app'] && /CapacitorApp/.test(spm));

// ECHO 1.3.0: older apps must update (once the App Store has it)
{
  const r = readRule({ mode: 'force', min: '1.3.0' });
  ok('1.3.0: a 1.2.0 or 1.1.1 app is made to update once 1.3.0 is out', updateWanted('1.2.0', '1.3.0', r) === 'force' && updateWanted('1.1.1', '1.3.0', r) === 'force');
  ok('...but not before the App Store has it', updateWanted('1.2.0', '1.2.0', r) === null);
  ok('...and 1.3.0 itself plays on', updateWanted('1.3.0', '1.3.0', r) === null);
  const m = readFileSync(new URL('../supabase/migrations/20261217_min_1_3_0.sql', import.meta.url), 'utf8');
  ok("the dashboard's rule says so (min 1.3.0, forced)", /'\{"mode": "force", "min": "1\.3\.0"\}'/.test(m) && /on conflict \(key\) do update set value = excluded\.value/.test(m));
  const pbx = readFileSync(new URL('../ios/App/App.xcodeproj/project.pbxproj', import.meta.url), 'utf8');
  ok('the iOS app is 1.3.0', (pbx.match(/MARKETING_VERSION = 1\.3\.0;/g) || []).length === 2 && !/MARKETING_VERSION = 1\.[0-2]\./.test(pbx));
}

console.log(bad ? `\n${bad} of ${n} checks failed` : `\nall ${n} checks passed`);
process.exit(bad ? 1 : 0);
