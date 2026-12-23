// Headless checks for the rocks' own surface (stoneDetail.js, vegPatch.js, vegetation.js):
//   · the rocks and stone models get it (grain, cracks holding shade, lichen, the red stone's beds and desert varnish,
//     the small relief bending the light, rain darkening it); bleached bones don't;
//   · lichen grows on faces open to the sky and never in the cracks; varnish only on the red stone's steep faces;
//   · the detail fades out with distance, where it would only shimmer;
//   · every rock has its own grain (the instance's world position, not the shared model's);
//   · three.js keeps each kind of vegetation material apart (the program key), so no kind borrows another's shader;
//   · it compiles (tools/lens-glsl-check.mjs builds veg-rock as vegPatch makes it).
//
//   node tools/stone-detail-test.mjs
import { readFileSync } from 'fs';
import * as THREE from 'three';
import { STONE_HEAD, STONE_COLOR, STONE_BUMP } from '../src/stoneDetail.js';
import { vegPatch } from '../src/vegPatch.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const patched = (opts) => { const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; vegPatch(sh, opts); return sh; };
const rock = patched({ stone: true }), bark = patched({});
ok('the rocks get the surface (colour and relief)', rock.fragmentShader.includes(STONE_COLOR.trim().slice(0, 40)) && rock.fragmentShader.includes('float hx = dFdx(st_rel0), hy = dFdy(st_rel0);') && rock.fragmentShader.includes(STONE_HEAD.trim().slice(0, 40)));
ok('other vegetation does not', !bark.fragmentShader.includes('st_relief') && !bark.fragmentShader.includes('desert varnish'));
ok('rain darkens the stone', rock.uniforms.uWet && STONE_COLOR.includes('c *= 1. - uWet * .32;'));
ok('the relief comes before the lighting (it bends the light)', rock.fragmentShader.indexOf('st_relief(vWPos + vec3(e') < rock.fragmentShader.indexOf('#include <lights_fragment_begin>'));
ok('the stone is coloured before the snow settles on it', rock.fragmentShader.indexOf('desert varnish') < rock.fragmentShader.indexOf('float sn = smoothstep'));
ok('lichen faces the sky and keeps out of the cracks', STONE_COLOR.includes('smoothstep(-.25, .45, up) * (1. - cav)'));
ok('dark streaks only down steep faces: the red stone\'s varnish, or old masonry\'s rain-streaks', STONE_COLOR.includes('vs * steep * max(red, uStreak)'));
ok('the red stone shows its beds', STONE_COLOR.includes('red * mid'));
ok('the detail fades with distance', STONE_COLOR.includes('smoothstep(25., 70., dist)') && STONE_COLOR.includes('smoothstep(60., 220., dist)') && STONE_BUMP.includes('smoothstep(30., 110., dist)'));
ok('the bump bends the light across the surface, from the relief read once (its change from pixel to pixel)', STONE_BUMP.includes('vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);') && STONE_COLOR.includes('st_rel0 = rel;'));
// what a rock pixel costs: 3-D noise readings (st_n3), close by and far off
{
  const count = (src) => (src.match(/st_n3\(/g) || []).length + 3 * (src.match(/st_fbm\(/g) || []).length + 4 * (src.match(/st_relief\(/g) || []).length;
  const body = STONE_COLOR + STONE_BUMP;
  ok('a rock pixel reads the noise far fewer times than before (31 readings close by; the bump now reads none)', count(body) <= 16 && !/st_relief|st_n3|st_fbm/.test(STONE_BUMP), `(${count(body)} readings at most)`);
  ok('far rocks skip all but one reading (by branch)', STONE_COLOR.includes('float g = mid > .01 ? st_fbm(vWPos * 1.3) : st_n3(vWPos * 1.3);') && STONE_COLOR.includes('if (mid > .01) {'));
}
ok('each rock its own grain (the instance\'s world position)', rock.vertexShader.includes('wp4 = instanceMatrix * wp4;') && rock.vertexShader.includes('vWPos = (modelMatrix * wp4).xyz;'));
const veg = readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8');
ok('rocks, snowy rocks and the stone models wear it; bones do not', veg.includes("rock: vegShader(Lm(0x948f88), { stone: true })") && veg.includes("snowRock: vegShader(Lm(0xb4b2ba), { snow: 1, stone: true })") && veg.includes("stone: vegShader(Lm(0xffffff), { stone: true })") && veg.includes('bones: [[G.bones, M.bone]]'));
ok('each kind of vegetation material keeps its own shader program', veg.includes('mat.customProgramCacheKey = () => `veg|${flutter ? 1 : 0}${rim ? 1 : 0}${hang ? 1 : 0}${stone ? 1 : 0}${bark ? 1 : 0}|${ribs}`;'));
const check = readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8');
ok('compiled as vegPatch makes it', check.includes("'veg-rock': veg({ stone: true })"));
const ruins = readFileSync(new URL('../src/ruins.js', import.meta.url), 'utf8'), mines = readFileSync(new URL('../src/mines.js', import.meta.url), 'utf8');
ok('the ruins\' dressed stone wears it, lichened and rain-streaked, darker in rain', (ruins.match(/stonePatch\(new THREE\.MeshLambertMaterial/g) || []).length === 3 && ruins.includes('{ lichen: 1.3, streak: 0.7, wet: ATMOS.wet }'));
ok('the mines\' rock too, with no lichen down there', mines.includes('{ lichen: 0, streak: 0.35 }'));
ok('the rocks outside keep their lichen (and no streaks of their own)', readFileSync(new URL('../src/vegPatch.js', import.meta.url), 'utf8').includes('sh.uniforms.uLichen = { value: 1 }; sh.uniforms.uStreak = { value: 0 };'));
ok('compiled as the ruins and mines use it', readFileSync(new URL('./lens-glsl-check.mjs', import.meta.url), 'utf8').includes("'stone-ruin': stoneMat('')"));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
