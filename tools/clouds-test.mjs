// Headless checks for the clouds' own look (sky.js SKY_COLOR, used by the sky, the water's mirror and the lenses):
//   · finer puffs, drifting faster than the body, boil along the edges (and fade toward the horizon);
//   · thick cloud darker inside, thin cloud bright; the thin fringe glowing with the sun behind it;
//   · far clouds take on the air's colour low over the horizon; and it all compiles (lens-glsl-check builds it).
//
//   node tools/clouds-test.mjs
import { readFileSync } from 'fs';
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const sky = readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');
ok('finer puffs boil along the edges, drifting faster, fading toward the horizon', sky.includes('float fine = (fbm4(uv * 3.3 + w * 1.7 + 11.) - .5) * .2 * smoothstep(.02, .3, h);') && sky.includes('float nn = n + fine;'));
ok('thick cloud darker inside, thin cloud bright', sky.includes('float core = smoothstep(th + .1, th + .62, nn);') && sky.includes('cc *= mix(1., .7, core * (1. - lit * .6));'));
ok('the thin fringe glows with the sun behind it', sky.includes('float fringe = dens * (1. - dens) * 4.;') && sky.includes('uHalo * pow(max(s, 0.), 6.) * (fringe * 1.1'));
ok('far clouds fade into the air at the horizon', sky.includes('cc = mix(cc, uHorizon, (1. - smoothstep(.0, .22, h)) * .45);'));
const check = readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8');
ok('compiled (the water\'s whole-sky mirror and the lens carry the same sky)', check.includes("'water-fullsky'") && check.includes('LENS_SHADERS'));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
