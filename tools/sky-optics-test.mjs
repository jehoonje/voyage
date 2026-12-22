// Headless checks for the air's optics in the sky (sky.js SKY_COLOR):
//   · the 22° halo (red on its inside edge), the sun dogs at the sun's height, a pillar over a low sun in the cold:
//     only with ice in the air (thin high cloud, or a cold sky), by the sun or (fainter) the moon;
//   · the low sun squashed by refraction; the green flash on its top rim in its last moments, never higher up;
//   · drawn by the one sky function, so the salt flat's mirror and the sky lenses show them too (their shaders, which
//     include it, compile: lens-glsl-check.mjs).
//
//   node tools/sky-optics-test.mjs
import { readFileSync } from 'fs';
import { SKY_COLOR } from '../src/sky.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const sky = readFileSync(new URL('../src/sky.js', import.meta.url), 'utf8');

ok('the halo at 22°, red inside', SKY_COLOR.includes('smoothstep(21.2, 22., ang)') && SKY_COLOR.includes('mix(vec3(1., .5, .32), vec3(.92, .95, 1.), smoothstep(21.8, 23.2, ang))'));
ok('sun dogs at the sun\'s height, only for a lowish sun', SKY_COLOR.includes('smoothstep(1.8, .3, eld)') && SKY_COLOR.includes('(1. - smoothstep(.35, .6, uDir.y))'));
ok('a pillar over a low sun only', SKY_COLOR.includes('(1. - smoothstep(.04, .14, uDir.y))'));
ok('the low sun squashed by refraction', SKY_COLOR.includes('dq.y = uDir.y + (d.y - uDir.y) * (1. + .35 * uLow)'));
ok('the green flash on the top rim only', SKY_COLOR.includes('uGreen * smoothstep(.35, .85, (d.y - uDir.y)'));
ok('ice from thin high cloud or a cold sky, the moon fainter', sky.includes('sstep(0.28, 0.45, cover) * (1 - sstep(0.62, 0.82, cover))') && sky.includes('(bio.cold || 0) * 0.85') && sky.includes('sstep(0.02, 0.1, -el) * 0.6'));
// the green flash: only in the sun's last moments above the horizon
const green = (el) => el >= 0 ? (1 - ss(0.01, 0.03, el)) * ss(0, 0.01, el) : 0;
function ss(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
ok('the green flash: a moment, at the horizon', green(0.01) > 0.9 && green(0.05) === 0 && green(0) === 0 && green(-0.01) === 0);
ok('the same numbers in sky.js', sky.includes('(1 - sstep(0.01, 0.03, el)) * sstep(0, 0.01, el)'));
ok('one sky function for the dome, the mirrors and the lenses', readFileSync(new URL('../src/lensView.js', import.meta.url), 'utf8').includes('${SKY_COLOR}') && readFileSync(new URL('../src/wondersView.js', import.meta.url), 'utf8').includes('SKY_COLOR'));

ok("by night the moon lays its own silver road on the sea", sky.includes("and by night the moon's own silver road on the sea") && sky.includes('sstep(0.01, 0.07, -el) * (1 - sstep(0.35, 0.75, -el))'));
const terr = readFileSync(new URL('../src/terrainMaterial.js', import.meta.url), 'utf8');
ok('snow sparkles, glints coming and going with the way you look, near at hand', terr.includes('floor(vd.xz * 26.)') && terr.includes('* sp * b.w'));
ok('on a computer the water mirrors the whole sky (clouds, sunsets, aurora, stars); a phone keeps the gradient', sky.includes('const FULL_SKY = !touch && Q.light > 0') && sky.includes('vec3 sky = skyColor(normalize(vec3(r.x, max(r.y, .002), r.z)));') && readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8').includes("'water-fullsky'"));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
