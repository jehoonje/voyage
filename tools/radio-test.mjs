// Headless checks for the radio's stations (src/radio.js): twenty of them, each a different kind of music, from
// round the world, each an https stream (a page served over https may not play an http one), none twice.
//
//   node tools/radio-test.mjs
import { STATIONS } from '../src/radio.js';
import KO from '../src/i18n/ko.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
ok('twenty stations', STATIONS.length === 20, String(STATIONS.length));
ok('every stream is https', STATIONS.every((s) => /^https:\/\//.test(s.url)), STATIONS.filter((s) => !/^https:/.test(s.url)).map((s) => s.id).join(','));
ok('no station twice', new Set(STATIONS.map((s) => s.id)).size === 20 && new Set(STATIONS.map((s) => s.url)).size === 20);
ok('twenty kinds of music', new Set(STATIONS.map((s) => s.genre)).size === 20);
ok('from at least six countries', new Set(STATIONS.map((s) => s.where)).size >= 6, [...new Set(STATIONS.map((s) => s.where))].join(', '));
ok('every genre and country reads in Korean', STATIONS.every((s) => KO[s.genre] && KO[s.where]), STATIONS.filter((s) => !KO[s.genre] || !KO[s.where]).map((s) => s.id).join(','));
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
