// Headless checks for the bark's own surface (barkDetail.js, vegPatch.js, vegetation.js):
//   · the trunks' furrows dent them (the bark picture as a bump map), oak-ish bark deepest, birch least;
//   · moss on the north side and low on the trunk, never under snow; the birch and the palm far less mossy;
//   · the foot darkened by soil and damp; rain soaks the bark and runs down it; each tree its own shade;
//   · worked out where each tree stands (its foot, its seed), and compiled as vegPatch makes it.
//
//   node tools/bark-detail-test.mjs
import { readFileSync } from 'fs';
import * as THREE from 'three';
import { BARK_COLOR } from '../src/barkDetail.js';
import { vegPatch } from '../src/vegPatch.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
vegPatch(sh, { bark: 0.35 });
ok('the trunks get the bark surface', sh.fragmentShader.includes('float north = smoothstep(.05, -.75, wn.z)') && sh.uniforms.uMossK.value === 0.35 && sh.uniforms.uWet);
ok('worked out at each tree\'s own foot', sh.vertexShader.includes('vec3 foot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz;') && sh.vertexShader.includes('vBaseH = vWPos.y - foot.y;'));
ok('the bark is coloured before the snow settles', sh.fragmentShader.indexOf('float north =') < sh.fragmentShader.indexOf('float sn = smoothstep'));
ok('moss: north side, low down, patchy, none under snow', BARK_COLOR.includes('north * (.35 + .65 * low) * patchy * uMossK * (1. - uSnowK)'));
ok('the foot darkened by the soil', BARK_COLOR.includes('1. - smoothstep(.05, .55, vBaseH)'));
ok('rain soaks it and runs down', BARK_COLOR.includes('c *= 1. - uWet * (.28 + .22 * runs);'));
ok('each tree its own shade', BARK_COLOR.includes('vTreeSeed - .5'));
const plain = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
vegPatch(plain, {});
ok('not on other vegetation', !plain.fragmentShader.includes('float north =') && !plain.vertexShader.includes('vBaseH'));
const veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8');
ok('the furrows dent the bark (bump map), deepest on the brown bark', veg.includes('map: T.barkBrown, bumpMap: T.barkBrown, bumpScale: 3 }), { bark: 1 })') && veg.includes('bumpMap: T.barkBirch, bumpScale: 1.5 }), { bark: 0.35 })') && veg.includes('bumpMap: T.barkPalm, bumpScale: 2.5 }), { bark: 0.2 })'));
ok('the snowy pines keep their bark and lose the moss to snow', veg.includes("{ snow: 1, bark: 1 }"));
ok('bark keeps its own shader program', veg.includes('${stone ? 1 : 0}${bark ? 1 : 0}|${ribs}`'));
ok('compiled as vegPatch makes it', readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8').includes("'veg-bark': veg({ bark: 1 }"));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
