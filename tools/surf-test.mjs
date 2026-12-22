// Headless checks for the surf (surf.js, ocean.js, terrainMaterial.js):
//   · each wave rushes up the sand quickly and slides back slowly; the sand it left dries back over half a minute;
//   · the moment the backwash leaves a spot is worked out right (so the wet band is where the water was);
//   · the wave breaking in the shallows is the one that runs up the beach (its crest reaches the waterline as the
//     run-up begins), heaping up as it comes in and running on lower once broken;
//   · the sea mask knows the beach beside the sea (spread ~18 m inland) and how deep the water is;
//   · drawn on both: the water (lifted, tilted, whitewater) and the sand (sheet, foam lace, bubbles, wet and drying);
//     a calm patch under your boat; and the sea's own glow kept apart from the sky's (it broke the sea on computers).
//
//   node tools/surf-test.mjs
import { readFileSync } from 'fs';
import { runUp, leaves, SURF_T, UP, DRY_S, SURF_GLSL } from '../src/surf.js';
import { spreadShore, seaTexel } from '../src/ocean.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
ok('a wave every 8 to 12 seconds', SURF_T >= 8 && SURF_T <= 12);
ok('the sheet rushes up fast and slides back slowly', runUp(0) === 0 && Math.abs(runUp(UP) - 1) < 1e-9 && runUp(1) < 1e-9 && UP < 0.4 && runUp(UP / 2) > runUp(UP + (1 - UP) / 2));
let mono = true; for (let ph = UP; ph < 1; ph += 0.01) if (runUp(ph + 0.01) > runUp(ph) + 1e-9) mono = false;
ok('the backwash only goes down', mono);
let match = 0; for (let q = 0; q <= 1; q += 0.05) match = Math.max(match, Math.abs(runUp(leaves(q)) - q));
ok('the moment the water leaves each height is right', match < 1e-6, `(off by ${match.toExponential(1)})`);
ok('wet sand dries back in half a minute or so', DRY_S >= 8 && DRY_S <= 25 && Math.exp(-30 / DRY_S) < 0.15);
ok('the breaking wave is the one that runs up the beach (its crest at the waterline as the run-up starts)', SURF_GLSL.includes('fract(surfCycle(p) + 1.7 * sqrt(max(d, 0.)) /'));
ok('it heaps up coming in and runs on lower once broken', SURF_GLSL.includes('pow(max(d, .3), -.25)') && SURF_GLSL.includes('mix(.45, 1., breakK)'));
ok('sets: every few waves a bigger one', SURF_GLSL.includes('float big = smoothstep(.62, 1., sin(k * 2.1 + 1.) * .5 + .5);'));
// the shore spreads ~3 texels inland, falling off
const n = 16, g = new Float32Array(n * n);
for (let j = 0; j < n; j++) for (let i = 0; i < 4; i++) g[j * n + i] = 1; // sea on the left, land after
spreadShore(g, n);
ok('the beach beside the sea is known, ~3 texels inland, fading', g[8 * n + 4] > 0.6 && g[8 * n + 6] > 0.3 && g[8 * n + 7] === 0 && g[8 * n + 3] === 1, `(${[3, 4, 5, 6, 7].map((i) => g[8 * n + i].toFixed(2)).join(' ')})`);
// a texel of the sea mask
let seaT = null, landT = null;
for (let r = 0; r < 4000 && !(seaT && landT); r += 37) { const t = seaTexel(r, -r * 0.7); if (t[1] && t[2] > 1 && !seaT) seaT = t; if (!t[1] && !landT) landT = t; }
ok('the mask: the sea and how deep; nothing on land', seaT && seaT[1] === 1 && seaT[2] > 0 && landT && landT[1] === 0 && landT[2] === 0);
const ocean = readFileSync(new URL('../src/ocean.js', import.meta.url), 'utf8'), terr = readFileSync(new URL('../src/terrainMaterial.js', import.meta.url), 'utf8');
ok('the water: lifted by the shallows\' waves, tilted, white where they break', ocean.includes('wp.y += vShoal;') && ocean.includes('sl += vec2(shoalWave(p + vec2(.6, 0.), vSeaD, e1) - h0') && ocean.includes('fo = max(fo, clamp((lip * .95 + trail * .7) * brk'));
ok('a calm patch under your boat keeps the shallows calm too', ocean.includes('vShoal = shoalWave(wp.xz, vSeaD, e) * near * (1. - uCalm.w'));
ok('the sand: the sheet, its foam lace and bubbles, wet and drying', terr.includes('float film = base + surfR(k, p) * runUp(ph) - vWP.y;') && terr.includes('wetS = max(wetS, since < 0. ? 1. : exp(-since /') && terr.includes('tPud = max(tPud, fd * .9);') && terr.includes('float edgeF ='));
ok('only by the sea (not a swamp, not inland)', terr.includes('float shore = seaMask(p).g * (1. - vD) * (1. - vBog);'));
ok('the mask reaches the sand', terr.includes('tMask: ATMOS.seaMask, uMask: ATMOS.seaMaskAt') && ocean.includes('ATMOS.seaMask.value = tMask;') && ocean.includes('ATMOS.seaMaskAt.value.copy(U.uMask.value);'));
ok("the sea's glow apart from the sky's (one name for both broke the sea on computers)", ocean.includes('uniform float uL, uSeaGlow;') && !/uniform float uL, uGlow/.test(ocean));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
