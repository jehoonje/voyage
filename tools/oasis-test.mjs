// The desert's oases (jehoon asked for the spring you drink from ten times bigger, each its own size and shape, made
// here): pools cut into level desert ground (oasis.js), their water drawn by oasisView.js, the drinking place at the
// shore (biomeProps.js), palms on the bank (chunks.js).
import { readSrc } from './read-src.mjs';
import { readFileSync } from 'fs';
import { sample, biome, oasesAround } from '../src/world.js';
import { oasisSite, OASIS_GRID } from '../src/oasis.js';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const raw = (x, z) => { const s = sample(x, z); return { h: s.h, desert: biome(s) === 'desert' }; };
const all = [];
for (let cj = -12; cj <= 12; cj++) for (let ci = -12; ci <= 12; ci++) { const o = oasisSite(ci, cj, raw); if (o) all.push(o); }
ok(`oases in the deserts round the start (${all.length})`, all.length >= 5);
const Rs = all.map((o) => o.R * Math.sqrt(o.a)), sizes = all.map((o) => (2 * o.R * Math.sqrt(o.a)).toFixed(0));
ok(`about ten times the little spring (2.3 m across): ${sizes.join(', ')} m across`, Math.min(...Rs) * 2 > 14 && Math.max(...Rs) * 2 < 60);
ok('each its own size and shape (round, long, turned)', new Set(all.map((o) => o.R.toFixed(2) + ',' + o.a.toFixed(2))).size === all.length && Math.max(...all.map((o) => o.a)) / Math.min(...all.map((o) => o.a)) > 1.15);
let good = 0;
for (const o of all) {
  const c = sample(o.x, o.z);
  // water in the middle, about a metre and a half deep; the land round it all above the water
  let dry = true; for (let k = 0; k < 16; k++) { const t = k / 16 * 6.283, r = o.R * o.a * 1.5; if (sample(o.x + Math.cos(t) * r, o.z + Math.sin(t) * r).h < o.L) dry = false; }
  if (c.wet === 1 && o.L - c.h > 1 && o.L - c.h < 2.2 && dry && c.oasis > 0.9 && Math.abs(c.oasisL - o.L) < 1e-9) good++;
}
ok(`each holds water in a hollow, the ground round it above the water (${good} of ${all.length})`, good === all.length);
ok('only in deserts', all.every((o) => biome({ ...sample(o.x + o.R * o.a * 2, o.z), lift: 0 }) === 'desert'));
ok('the same for everyone', JSON.stringify(oasisSite(3, -2, raw)) === JSON.stringify(oasisSite(3, -2, raw)));
ok('world.js hands them out (oasesAround)', oasesAround(all[0].x, all[0].z).some((o) => o.x === all[0].x));
// what else knows of them
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
ok('the land copied out before a site is judged (nested sampling can\'t spoil it)', src('world.js').includes('const out = {') && src('world.js').includes('carveOasis(x, z, out.h, rawLand, OA);'));
ok('mud under the water, a green bank, damp sand round it', src('world.js').includes("g = mix(g, mix(C.oMud[k], C.oBank[k], sstep(0.05, 0.5, oh))"));
{ // jehoon: "오아시스는 좀 밝게" — its own lighter mud and bank (not a swamp's), and clearer water
  const L = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  ok(`the oasis brighter than before: mud ${(L([0.4, 0.33, 0.21]) / L([0.27, 0.22, 0.14])).toFixed(2)}x, bank ${(L([0.35, 0.5, 0.19]) / L([0.3, 0.38, 0.17])).toFixed(2)}x, shallow water ${(L([0.34, 0.58, 0.5]) / L([0.25, 0.42, 0.36])).toFixed(2)}x, deep ${(L([0.06, 0.27, 0.27]) / L([0.03, 0.16, 0.17])).toFixed(2)}x`,
    src('world.js').includes('oMud: [0.4, 0.33, 0.21], oBank: [0.35, 0.5, 0.19]') && src('oasisView.js').includes('mix(vec3(.34, .58, .5), vec3(.06, .27, .27), dk)') && src('world.js').includes('swamp: [0.25, 0.29, 0.15], mud: [0.27, 0.22, 0.14]'));
}
ok('nothing grows in the water; palms and scrub on the bank', readSrc('chunks.js').includes('if (s.wet) continue;') && readSrc('chunks.js').includes("r < 0.26 * s.oasis ? 'datepalm'") && readSrc('chunks.js').includes("s.oasis < 0.7 && r > 0.66 ? 'redrock'"));
ok('the drinking place moved to the water\'s edge, no more little discs of water rolled among the props', src('biomeProps.js').includes("kind: 'oasis'") && src('biomeProps.js').includes('if (K.site) continue;') && !src('biomeProps.js').includes('CircleGeometry(1.14'));
ok('the desert plants keep off it', src('wonderFloraPlan.js').includes('s.oasis > 0.05'));
const v = src('oasisView.js');
ok('its water: the sky thrown back by Fresnel, the sun\'s glint, ripples, the bed seen through the shallows, a soft edge', v.includes('pow(1. - cosT, 5.)') && v.includes('pow(max(dot(R, uSunDir), 0.), 320.)') && v.includes('float wv(vec2 p)') && v.includes('smoothstep(0., .12, vDepth)'));
ok('drawn in the game and compiled by the GLSL check', src('main.js').includes('oases.update(dt, P.x, P.z);') && readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8').includes('OASIS_SHADERS'));
console.log(fail ? `\n${fail} FAILED` : '\nall oasis tests passed');
process.exit(fail ? 1 : 0);
