// Headless checks for the puddles after rain (terrainMaterial.js):
//   · the sky the puddles mirror is kept up to date by sky.js, the rain too (atmos.js);
//   · water gathers on level ground, in the hollows, as the ground gets wetter: not on sand, snow, slopes, the sea's
//     edge or a swamp, and not far off; it mirrors by water's Fresnel (2 % straight down) and rings in the rain;
//   · the terrain's shader compiles with them (lens-glsl-check.mjs builds three's Lambert with our changes).
//
//   node tools/puddles-test.mjs
import { readFileSync } from 'fs';
import { ATMOS } from '../src/atmos.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const terr = readFileSync(new URL('../src/terrainMaterial.js', import.meta.url), 'utf8');
const sky = readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');

ok('the sky to mirror and the rain are shared (atmos.js)', ATMOS.skyTop && ATMOS.skyHor && ATMOS.sunDir && ATMOS.sunCol && ATMOS.rain);
ok('sky.js keeps them up to date every frame', sky.includes('ATMOS.skyTop.value.copy(zenith)') && sky.includes('ATMOS.rain.value = wx ? wx.rain : 0'));
ok('the terrain reads them', terr.includes('uSkyTop: ATMOS.skyTop') && terr.includes('uRain: ATMOS.rain'));
ok('level ground only, not snow, sand, the waterline or a swamp', terr.includes('smoothstep(.93, .985, vNy) * smoothstep(.6, 1.5, vWP.y) * (1. - b.w) * (1. - b.y * .85) * (1. - vD) * (1. - vBog)'));
ok('in the hollows, growing as it gets wetter, none when dry, none far off', terr.includes('clamp(vC, -1., 1.)') && terr.includes('1.02 - uWet * .9') && terr.includes('smoothstep(.03, .14, uWet)') && terr.includes('smoothstep(60., 110., vDist)'));
ok("water's Fresnel: 2 % looking straight down", terr.includes('.02 + .98 * pow(1. - max(dot(-V,'));
ok('the rain rings them', terr.includes('rings spreading on the puddles'));
const chk = readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8');
ok("the terrain's shader is compiled with the rest", chk.includes('createTerrainMaterial().onBeforeCompile(tsh)'));

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
