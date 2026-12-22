// Headless checks for the sun through the leaves (leafLight.js, vegetation.js):
//   · strongest looking straight toward the sun through the leaves, yellow-green, none once the sun is down;
//   · on the foliage only (the rim-lit leaf materials), reading the sun from atmos.js; its shader compiles
//     (lens-glsl-check.mjs).
//
//   node tools/leaf-light-test.mjs
import { readFileSync } from 'fs';
import { LEAF_BODY, LEAF_HEAD } from '../src/leafLight.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const veg = readFileSync(new URL('../src/vegPatch.js', import.meta.url), 'utf8'); // (vegetation.js's shader changes live there)
ok('toward the sun through the leaves: a tight glow and a broad one', LEAF_BODY.includes('pow(th, 5.) * .55 + pow(th, 1.5) * .1'));
ok('yellow-green: red and blue taken by the leaf', LEAF_BODY.includes('vec3(1.05, 1.2, .55)'));
ok('none with the sun down', LEAF_BODY.includes('step(.02, uSunDir.y)'));
ok('on the foliage, with the sun from atmos.js', veg.includes('sh.uniforms.uSunDir = ATMOS.sunDir') && veg.includes("'#include <common>\\n' + LEAF_HEAD"));
ok('the rim light kept as it was', LEAF_BODY.startsWith('outgoingLight += diffuseColor.rgb * uRim * pow(1. - abs(dot(normal, geometryViewDir)), 2.);') && LEAF_HEAD.includes('uniform float uRim;'));
ok('compiled with the rest', readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8').includes('LEAF_BODY'));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
