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
import { spreadShore, seaTexel, fineDepth } from '../src/ocean.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
ok('a wave every 8 to 12 seconds', SURF_T >= 8 && SURF_T <= 12);
ok('the sheet rushes up fast and slides back slowly', runUp(0) === 0 && Math.abs(runUp(UP) - 1) < 1e-9 && runUp(1) < 1e-9 && UP < 0.4 && runUp(UP / 2) > runUp(UP + (1 - UP) / 2));
let mono = true; for (let ph = UP; ph < 1; ph += 0.01) if (runUp(ph + 0.01) > runUp(ph) + 1e-9) mono = false;
ok('the backwash only goes down', mono);
let match = 0; for (let q = 0; q <= 1; q += 0.05) match = Math.max(match, Math.abs(runUp(leaves(q)) - q));
ok('the moment the water leaves each height is right', match < 1e-6, `(off by ${match.toExponential(1)})`);
ok('wet sand dries back in half a minute or so', DRY_S >= 8 && DRY_S <= 25 && Math.exp(-30 / DRY_S) < 0.15);
ok('the breaking wave is the one that runs up the beach (its crest at the waterline as the run-up starts)', SURF_GLSL.includes('fract(surfCycle(p) + 1.7 * sqrt(dd) /'));
ok('it rises out of the sea, heaps up and steepens at the front as it comes in, and runs on lower once broken', SURF_GLSL.includes('float fromSea = 1. - smoothstep(7., 11., dd);') && SURF_GLSL.includes('float crest = (x < 0. ? front : back) - .22;') && SURF_GLSL.includes('mix(.4, 1., broken)'));
ok('real height: up to half a metre or so in the shallows', SURF_GLSL.includes('(.16 + .3 * (1. - smoothstep(1., 7., dd))) * uSurfA'));
// the fine depth map: smooth (no steps), the beach beside the sea below 0, inland −2
const row = []; for (let x = -140; x <= 60; x += 5) row.push(fineDepth(x, 185, () => 1));
let jumps = 0; for (let i = 1; i < row.length; i++) if (Math.abs(row[i] - row[i - 1]) > 1.5) jumps++;
ok('the fine depth map: sea deep, the beach below 0, all else −2, no jumps', row.some((d) => d > 1) && row.some((d) => d < 0 && d > -2) && row.includes(-2) && jumps === 0, `(${row.filter((_, i) => i % 4 === 0).map((d) => d.toFixed(1)).join(' ')})`);
ok('only the beach beside the sea counts (far land stays out)', fineDepth(-20, 185, () => 0) === -2);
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
ok('the water: lifted by the shallows\' waves, tilted (a lit back, a shaded front)', ocean.includes('wp.y += vShoal;') && ocean.includes('sl += vec2(shoalWave(p + vec2(.5, 0.), dF, e1) - h0'));
ok('worked out per pixel from the smooth depth map (no grid steps), foam broken into lace that melts into the water', ocean.includes('float dF = seaD(p);') && ocean.includes('smoothstep(.2, .85, lace + (lipF + trail) * .25)') && ocean.includes('gl_FragColor = vec4(c, mix(mix(.4, .95, fres), .92, fo * .85));'));
ok('it fades before the depth map ends', ocean.includes('near *= 1. - smoothstep(${SURF_FAR[0]}., ${SURF_FAR[1]}., distance(wp.xz, uEye.xz));') && terr.includes('(1. - smoothstep(${SURF_FAR[0]}., ${SURF_FAR[1]}., vDist))'));
ok('a calm patch under your boat keeps the shallows calm too', ocean.includes('vShoal = shoalWave(wp.xz, vSeaD, e) * near * (1. - uCalm.w'));
ok('the sand: the sheet, its foam lace and bubbles, wet and drying', terr.includes('float film = base + surfR(k, p) * runUp(ph) - vWP.y;') && terr.includes('wetS = max(wetS, since < 0. ? 1. : exp(-since /') && terr.includes('tPud = max(tPud, fd * .9);') && terr.includes('float edgeF ='));
ok('only by the sea (not a swamp, not inland), smooth from the fine map', terr.includes('float shore = smoothstep(-1.97, -1.8, seaD(p)) * (1. - vD) * (1. - vBog)'));
ok('the fine depth map reaches the sand and the water', terr.includes('tSea: ATMOS.seaDepth, uSea: ATMOS.seaDepthAt,') && ocean.includes('ATMOS.seaDepth.value = tSea;') && ocean.includes('tSea: ATMOS.seaDepth, uSea: ATMOS.seaDepthAt'));
ok("the sea's glow apart from the sky's (one name for both broke the sea on computers)", ocean.includes('uniform float uL, uSeaGlow;') && !/uniform float uL, uGlow/.test(ocean));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
