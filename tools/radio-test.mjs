// Headless checks for the radio's stations (src/radio.js): twenty of them, each a different kind of music, from
// round the world, each an https stream (a page served over https may not play an http one), none twice.
//
//   node tools/radio-test.mjs
import { readFileSync } from 'node:fs';
import { STATIONS, nowMode, NOW_EQ } from '../src/radio.js';
import { frameAt, createFramer } from '../src/radioStream.js';
import KO from '../src/i18n/ko.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
ok('twenty stations', STATIONS.length === 20, String(STATIONS.length));
ok('every stream is https', STATIONS.every((s) => /^https:\/\//.test(s.url)), STATIONS.filter((s) => !/^https:/.test(s.url)).map((s) => s.id).join(','));
ok('no station twice', new Set(STATIONS.map((s) => s.id)).size === 20 && new Set(STATIONS.map((s) => s.url)).size === 20);
ok('twenty kinds of music', new Set(STATIONS.map((s) => s.genre)).size === 20);
ok('from at least six countries', new Set(STATIONS.map((s) => s.where)).size >= 6, [...new Set(STATIONS.map((s) => s.where))].join(', '));
ok('every genre and country reads in Korean', STATIONS.every((s) => KO[s.genre] && KO[s.where]), STATIONS.filter((s) => !KO[s.genre] || !KO[s.where]).map((s) => s.id).join(','));
// on an iPhone the radio reads the stream itself (radioStream.js): the page's connect-src must let each station in
{
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const csp = v.headers.flatMap((h) => h.headers).find((x) => x.key === 'Content-Security-Policy').value;
  const allow = (/connect-src([^;]*)/.exec(csp) || ['', ''])[1].trim().split(/\s+/);
  const lets = (url) => { const h = new URL(url).host; return allow.some((a) => a === 'https://' + h || (a.startsWith('https://*.') && h.endsWith(a.slice(9)) && h.length > a.length - 9)); };
  const shut = STATIONS.filter((s) => !lets(s.url));
  ok('every station may be read by the page (connect-src)', !shut.length, shut.map((s) => s.id).join(','));
}
// the frame reader: MP3 and AAC headers, and a stream cut anywhere still comes out in whole frames
{
  const mp3 = Uint8Array.from([0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0]); // MPEG-1 layer III, 128 kb/s, 44.1 kHz
  const f = frameAt(mp3, 0);
  ok('an MP3 frame header reads right', f && f.kind === 'mp3' && f.rate === 44100 && f.samples === 1152 && f.len === 417, JSON.stringify(f));
  const adts = Uint8Array.from([0xff, 0xf1, 0x50, 0x80, 0x2e, 0x7f, 0xfc, 0]); // AAC-LC, 44.1 kHz, 371 bytes
  const a = frameAt(adts, 0);
  ok('an AAC (ADTS) frame header reads right', a && a.kind === 'aac' && a.rate === 44100 && a.samples === 1024 && a.len === 371, JSON.stringify(a));
  // a made-up stream: junk, then 30 frames of 417 bytes, delivered in odd-sized bits
  const frame = new Uint8Array(417); frame.set([0xff, 0xfb, 0x90, 0x64]);
  const all = new Uint8Array(100 + 30 * 417); all.fill(7, 0, 100);
  for (let k = 0; k < 30; k++) all.set(frame, 100 + k * 417);
  const fr = createFramer(); let n = 0;
  for (let i = 0; i < all.length; i += 333) n += fr.push(all.subarray(i, i + 333)).length;
  ok('a stream cut anywhere comes out in whole frames, junk skipped', n === 30 && fr.locked && fr.locked.kind === 'mp3', `${n} frames`);
}

// the playing-now pill at the top: the name where the gap allows, just the equaliser where only that fits, under
// the map only where not even that does; a big screen is as it was
ok('a wide gap: the whole pill', nowMode(180) === 'full' && nowMode(104) === 'full');
ok('a gap too narrow for the name: just the equaliser, at the top', nowMode(103) === 'eq' && nowMode(NOW_EQ) === 'eq');
ok('not even room for the equaliser: under the map, as before', nowMode(NOW_EQ - 1) === 'below' && nowMode(-20) === 'below');
ok('no map on screen: the whole pill', nowMode(10, false) === 'full');
{
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  ok('the equaliser-only pill hides the name, but not while the name comes in large', /#radioNow\.eq-only:not\(\.intro\) \.rn-txt\{display:none\}/.test(css));
  // its width on screen: border 2+2, padding 12+12, four 4 px bars with 3 px between = 53 px, inside NOW_EQ
  ok('the equaliser-only pill fits the gap it is chosen for', 2 * 2 + 12 * 2 + 4 * 4 + 3 * 3 <= NOW_EQ);
}

console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
