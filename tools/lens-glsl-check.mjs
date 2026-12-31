import * as THREE from 'three';
import { writeFileSync } from 'fs';
import { execSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
const DIR = mkdtempSync(join(tmpdir(), 'lens-glsl-'));
const { LENS_SHADERS } = await import('../src/lensView.js');
const { POST_SHADERS } = await import('../src/post.js');
const { METEOR_SHADERS } = await import('../src/meteorsView.js');
const { LIGHTNING_SHADERS } = await import('../src/lightning.js');
const { DEVIL_SHADERS } = await import('../src/dustDevilsView.js');
const { TORNADO_SHADERS } = await import('../src/tornadoView.js');
const { SANDWIND_SHADERS } = await import('../src/sandWindView.js');
const { VOLCANO_SHADERS } = await import('../src/volcanoView.js');
const { PRECIP_SHADERS } = await import('../src/weather.js');
const OTHER = {}; // (the other side of a lens: other/)
for (const [f, k] of [['sky', 'OTHER_SKY_SHADERS'], ['ground', 'OTHER_GROUND_SHADERS'], ['whirls', 'WHIRL_SHADERS'], ['silver', 'SILVER_SHADERS'], ['spray', 'SPRAY_SHADERS'], ['mushrooms', 'MUSHROOM_SHADERS'], ['driftView', 'DRIFT_SHADERS'], ['valeView', 'VALE_SHADERS'], ['wildView', 'WILD_SHADERS']]) for (const [n, s] of Object.entries((await import(`../src/other/${f}.js`))[k])) OTHER['other-' + n] = s;
const inc = (s) => s.replace(/#include <(\w+)>/g, (_, k) => inc(THREE.ShaderChunk[k]));
// (this glslangValidator takes three's unused average() in <common> for a clash with a name of its own: left out here, nothing calls it)
const incF = (s) => inc(s).replace(/^float average\( const in vec3 v \).*$/m, '');
const VP = `#version 300 es
precision highp float; precision highp int;
#define attribute in
#define varying out
#define texture2D texture
#define textureCube texture
uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
in vec3 position; in vec3 normal; in vec2 uv;
`;
const FP = `#version 300 es
precision highp float; precision highp int;
#define varying in
#define texture2D texture
#define textureCube texture
#define gl_FragColor pc_fragColor
out highp vec4 pc_fragColor;
uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
`;
let bad = 0;
// the terrain's material (three's Lambert with our changes, as onBeforeCompile makes it)
const { createTerrainMaterial } = await import('../src/terrainMaterial.js');
const tsh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
createTerrainMaterial().onBeforeCompile(tsh);
const tfire = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
createTerrainMaterial({ fire: true }).onBeforeCompile(tfire); // (the burning ring's: volcanoGround.js)
const tlea = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
createTerrainMaterial({ lea: true }).onBeforeCompile(tlea); // (the great meadows': leaGround.js)
const DEFS = `#define average three_average
#define USE_COLOR
#define NUM_DIR_LIGHTS 2
#define NUM_HEMI_LIGHTS 1
#define NUM_POINT_LIGHTS 0
#define NUM_SPOT_LIGHTS 0
#define NUM_RECT_AREA_LIGHTS 0
#define NUM_DIR_LIGHT_SHADOWS 0
#define NUM_SPOT_LIGHT_SHADOWS 0
#define NUM_POINT_LIGHT_SHADOWS 0
#define NUM_SPOT_LIGHT_MAPS 0
#define NUM_SPOT_LIGHT_COORDS 0
#define NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS 0
#define NUM_LIGHT_PROBES 0
#define NUM_CLIPPING_PLANES 0
#define UNION_CLIPPING_PLANES 0
#define USE_FOG
`;
const { STONE_PATCH } = await import('../src/lensView.js');
const stoneV = (src) => src.replace('#include <common>', '#include <common>\n' + STONE_PATCH.head).replace('#include <begin_vertex>', '#include <begin_vertex>' + STONE_PATCH.body);
const STONES = { 'lens-stones': [DEFS + '#define FLAT_SHADED\nin vec3 color;\n' + stoneV(THREE.ShaderLib.lambert.vertexShader), DEFS + '#define FLAT_SHADED\nvec4 linearToOutputTexel(vec4 v){ return v; }\n' + THREE.ShaderLib.lambert.fragmentShader],
  'lens-stones-depth': [DEFS + '#define DEPTH_PACKING 3201\n' + stoneV(THREE.ShaderLib.depth.vertexShader), DEFS + '#define DEPTH_PACKING 3201\n' + THREE.ShaderLib.depth.fragmentShader] };
// the foliage: the snow and the sun through the leaves (vegetation.js), on three's Lambert
const RIM = 'outgoingLight += diffuseColor.rgb * uRim * pow(max(1. - abs(dot(normal, geometryViewDir)), 0.), 2.);\n#include <opaque_fragment>';
// (vegetation.js needs a page to load, so its light through the leaves is read as text)
const vsrc = (await import('fs')).readFileSync(new URL('../src/vegetation.js', import.meta.url), 'utf8');
const thru = vsrc.match(/const LEAF_LIGHT = [^\n]*\n  `([^`]*)`/);
if (!thru) { bad++; console.log('FAIL foliage: the light through the leaves is not where it was in vegetation.js'); }
const LEAF_LIGHT = THREE.ShaderChunk.lights_lambert_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', thru ? thru[1] : '');
const edge = vsrc.match(/\{ vec3 fN = normalize\( cross[^}]*\}/); // (the edge-on fade, as vegetation.js has it)
if (!edge) { bad++; console.log('FAIL foliage: the edge-on fade is not where it was in vegetation.js'); }
const folF = THREE.ShaderLib.lambert.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + (edge ? edge[0] : '')).replace('#include <common>', '#include <common>\nvarying vec3 vWPos; uniform float uRim;').replace('#include <opaque_fragment>', RIM).replace('#include <lights_lambert_pars_fragment>', LEAF_LIGHT);
const folV = THREE.ShaderLib.lambert.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.)).xyz;');
const { DEW_HEAD } = await import('../src/dew.js');
const { GUST_GLSL, BLADE_SHADERS } = await import('../src/meadowBlades.js');
// the vegetation as vegPatch.js really patches it: the rocks (their own surface: stoneDetail.js), a cactus (rim), a
// willow's leaves (flutter, hang, rim), as instanced meshes
const { vegPatch } = await import('../src/vegPatch.js');
const veg = (opts, defs = '') => { const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; vegPatch(sh, opts); return [DEFS + defs + '#define USE_INSTANCING\nin mat4 instanceMatrix;\nin vec3 color;\n' + sh.vertexShader, DEFS + defs + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + sh.fragmentShader]; };
const VEG = { 'veg-rock': veg({ stone: true }), 'veg-cactus': veg({ rim: true, ribs: 14 }), 'veg-willow': veg({ flutter: true, hang: true, rim: true }), 'veg-plain': veg({}), 'veg-bark': veg({ bark: 1 }, '#define USE_MAP\n#define USE_BUMPMAP\n#define MAP_UV uv\n#define BUMPMAP_UV uv\n') };
// dressed and mined stone (stoneDetail.js stonePatch): the ruins' blocks, the mines' rock
const { stonePatch } = await import('../src/stoneDetail.js');
const stoneMat = (defs) => { const m = stonePatch(new THREE.MeshLambertMaterial(), { lichen: 1, streak: .5 }); const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; m.onBeforeCompile(sh); return [DEFS + defs + 'in vec3 color;\n' + sh.vertexShader, DEFS + defs + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + sh.fragmentShader]; };
const DRESSED = { 'stone-ruin': stoneMat(''), 'stone-instanced': stoneMat('#define USE_INSTANCING\nin mat4 instanceMatrix;\n') };
const FOLIAGE = { foliage: [DEFS + 'in vec3 color;\n' + folV, DEFS + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + folF] };
// the grass's own shader (grass.js needs a page to load, so its source is read as text)
const { readFileSync } = await import('fs');
const gsrc = readFileSync(new URL('../src/grass.js', import.meta.url), 'utf8');
const { SUN_SHADOW_W } = await import('../src/sunShadow.js');
const lit = (name) => { const a = gsrc.indexOf('const ' + name + ' = /* glsl */ `') ; const b = gsrc.indexOf('`;', a); return gsrc.slice(gsrc.indexOf('`', a) + 1, b).replace('${DEW_HEAD}', DEW_HEAD).replace('${GUST_GLSL}', GUST_GLSL).replace('${SUN_SHADOW_W}', SUN_SHADOW_W); };
const GRASS = { grass: [DEFS + lit('VERT'), DEFS + lit('FRAG')], ...Object.fromEntries(Object.entries(BLADE_SHADERS).map(([k, [v, f]]) => [k, [DEFS + v, DEFS + f]])) };
// and as the game draws them, with the sun's two shadow-casting lights (sky.js): the shadow lookups unrolled, as three
// does, so the weighted sun shadow (sunShadow.js) is compiled as it runs
const SHADOWED = DEFS.replace('#define NUM_DIR_LIGHT_SHADOWS 0', '#define NUM_DIR_LIGHT_SHADOWS 2') + '#define USE_SHADOWMAP\n#define SHADOWMAP_TYPE_PCF_SOFT\n';
const unroll = (src) => src.replace(/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*0\s*;\s*i\s*<\s*NUM_DIR_LIGHT_SHADOWS\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g, (_, body) => [0, 1].map((k) => body.replace(/\[\s*i\s*\]/g, `[ ${k} ]`).replace(/UNROLLED_LOOP_INDEX/g, k)).join('\n'));
GRASS['grass-shadowed'] = [SHADOWED + lit('VERT'), SHADOWED + lit('FRAG')];
for (const [k, [v, f]] of Object.entries(BLADE_SHADERS)) GRASS[k + '-shadowed'] = [SHADOWED + v, SHADOWED + f];
// the far grass, looked up from a picture of the land (sheetBlades.js; leaSheet.js)
const { sheetShaders } = await import('../src/meadowBlades.js'), { leaSheetGlsl } = await import('../src/leaSheet.js');
{ const [v, f] = sheetShaders(leaSheetGlsl('168.0')); GRASS['sheet-blades'] = [DEFS + v, DEFS + f]; GRASS['sheet-blades-shadowed'] = [SHADOWED + v, SHADOWED + f]; }
{ // and in the curled meadow, near and far (whorl/grassView.js)
  const cx = new Proxy({}, { get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }) : /^create/.test(String(k)) ? () => ({ addColorStop() {} }) : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.matchMedia ??= () => ({ matches: false }); globalThis.document ??= { createElement: () => ({ getContext: () => cx, style: {} }) };
  const { createMeadowGrass } = await import('../src/whorl/grassView.js'), sc = new THREE.Scene(), seen = new Set(); createMeadowGrass(sc); sc.traverse((o) => { const m = o.material; if (!m || seen.has(m.vertexShader)) return; seen.add(m.vertexShader); const k = 'whorl-blades' + (seen.size - 1); GRASS[k] = [DEFS + m.vertexShader, DEFS + m.fragmentShader]; GRASS[k + '-shadowed'] = [SHADOWED + m.vertexShader, SHADOWED + m.fragmentShader]; }); }
// the great meadows' flowers and clouds (leaFlowers.js, leaClouds.js)
const { FLOWER_SHADERS } = await import('../src/leaFlowers.js'), { CLOUD_SHADERS } = await import('../src/leaClouds.js');
for (const [k, [v, f]] of Object.entries(FLOWER_SHADERS)) { GRASS[k] = [DEFS + v, DEFS + f]; GRASS[k + '-shadowed'] = [SHADOWED + v, SHADOWED + f]; }
Object.assign(GRASS, CLOUD_SHADERS);
// the water, as a phone draws it and as a computer does (the whole sky mirrored)
const { WATER_SHADERS } = await import('../src/sky.js');
const WATER = { water: [DEFS + WATER_SHADERS.vert(), DEFS + WATER_SHADERS.frag()], 'water-fullsky': [DEFS + '#define FULL_SKY\n' + WATER_SHADERS.vert(), DEFS + '#define FULL_SKY\n' + WATER_SHADERS.frag()] };
// and as the sea is really drawn: the waves of ocean.js put into it
const { seaFragment, seaVertex } = await import('../src/ocean.js');
if (!seaFragment(WATER_SHADERS.frag())) { bad++; console.log('FAIL ocean: the water shader is not the one ocean.js knows'); }
else { WATER.ocean = [DEFS + seaVertex(), DEFS + seaFragment(WATER_SHADERS.frag())]; WATER['ocean-fullsky'] = [DEFS + '#define FULL_SKY\n' + seaVertex(), DEFS + '#define FULL_SKY\n' + seaFragment(WATER_SHADERS.frag())]; }
// the land beyond (farland.js): a ShaderMaterial, so three's own prefix is put in front as it does
const { FAR_SHADERS } = await import('../src/farland.js');
const SMV = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition;\n';
const FAR = { farland: [DEFS + '#include <common>\n#include <fog_pars_vertex>\n' + FAR_SHADERS.vert().replace('uniform mat4 modelMatrix', '//'), DEFS + '#include <common>\n' + FAR_SHADERS.frag()] };
FAR['farland-cone'] = FAR.farland.map((t) => '#define CONE\n' + t); // (a great volcano's own mountain: volcanoFar.js)
const { OASIS_SHADERS } = await import('../src/oasisView.js');
FAR.oasis = [DEFS + '#include <common>\n' + OASIS_SHADERS.vert(), DEFS + '#include <common>\n' + OASIS_SHADERS.frag()];
const TERRAIN = { terrain: [DEFS + 'in vec3 color;\n' + tsh.vertexShader, DEFS + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + tsh.fragmentShader], 'terrain-fire': [DEFS + 'in vec3 color;\n' + tfire.vertexShader, DEFS + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + tfire.fragmentShader], 'terrain-lea': [DEFS + 'in vec3 color;\n' + tlea.vertexShader, DEFS + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + tlea.fragmentShader] };
// what swims in the sea (seaSwim.js): each way of swimming, one by one and in schools
const { swimMaterial, swimU } = await import('../src/seaSwim.js'), SWIM = {};
const LIMBS = { rig: true, front: [-0.2, 0, 0.1], rear: [0.2, 0, 0.1], root: [0, 0.05] };
for (const [name, style, inst, look] of [['shark', 'lateral', false, { rig: true, jaw: 0.17, hinge: [-0.3, 0], pect: [0.01, 0.5], shine: 26 }], ['puffer', 'lateral', false, { rig: true, puff: true, pect: [0.05, 2.3] }], ['angler', 'lateral', false, { rig: true, rod: true, jaw: 0.1, hinge: [-0.2, -0.1] }], ['school', 'lateral', true, { rig: true, fins: true, shine: 40 }], ['caught', 'lateral', false, { rig: true, fins: true, turned: true }],
  ['scan', 'lateral', false, {}], ['dolphin', 'vertical', false, { rig: true, pect: [0.02, 0.5], shine: 70 }], ['whale', 'vertical', false, { whale: true }], ['sunfish', 'scull', false, { rig: true, fins: true }], ['ray', 'wing', false, LIMBS], ['turtle', 'paddle', false, LIMBS], ['squid', 'jet', false, LIMBS], ['octopus', 'arms', false, LIMBS], ['eel', 'eel', false, { rig: true }], ['legs', 'walk', false, LIMBS], ['upright', 'upright', false, {}], ['creep', 'creep', false, {}], ['still', 'still', false, {}]]) {
  const m = swimMaterial(new THREE.MeshLambertMaterial(), style, swimU(), inst, look), L = look.shine ? THREE.ShaderLib.phong : THREE.ShaderLib.lambert, sh = { uniforms: {}, vertexShader: L.vertexShader, fragmentShader: L.fragmentShader }; m.onBeforeCompile(sh);
  const D = DEFS + Object.entries(m.defines || {}).map(([k, x]) => `#define ${k} ${x}\n`).join('') + '#define USE_MAP\n#define MAP_UV uv\n' + (inst ? '#define USE_INSTANCING\nin mat4 instanceMatrix;\n' : '');
  SWIM['swim-' + name] = [D + 'in vec3 color;\n' + sh.vertexShader, D.replace('in mat4 instanceMatrix;\n', '') + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + sh.fragmentShader];
}
// the rope bridges (bridges.js): Lambert bent by the bridge's motion, and the same for its shadow
const { bend } = await import('../src/bridges.js'), BRIDGE = {};
for (const [name, lib, fat, defs] of [['bridge', 'lambert', true, '#define USE_MAP\n#define MAP_UV uv\nin vec3 color;\n'], ['bridge-shadow', 'depth', false, '#define DEPTH_PACKING 3201\n']]) {
  const m = bend({}, {}, fat), sh = { uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader }; m.onBeforeCompile(sh);
  BRIDGE[name] = [DEFS + defs + sh.vertexShader, DEFS + defs.replace('in vec3 color;\n', '') + (lib === 'lambert' ? 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' : '') + sh.fragmentShader];
}
// the meadows' far firs: the pictures of the real one, and what is drawn from them (firPicture.js, firGlsl.js)
const { PICTURE_SHADERS } = await import('../src/firPicture.js'), { firPatch } = await import('../src/firGlsl.js'), FIRS = Object.fromEntries(Object.entries(PICTURE_SHADERS).map(([k, [v, f]]) => [k, ['in vec3 color;\n' + v, f]]));
{ const sh = { vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }, D = DEFS + '#define USE_COLOR\n#define USE_INSTANCING\n#define USE_INSTANCING_COLOR\n#define USE_ALPHATEST\n#define ALPHA_TO_COVERAGE\n'; firPatch(sh, LEAF_LIGHT);
  FIRS['lea-firs'] = [D + 'in mat4 instanceMatrix;\nin vec3 instanceColor;\nin vec3 color;\n' + sh.vertexShader, D + 'vec4 linearToOutputTexel(vec4 v){ return v; }\n' + sh.fragmentShader]; }
for (const [name, [v, f]] of Object.entries({ ...FIRS, ...BRIDGE, ...SWIM, ...WATER, ...FAR, ...TERRAIN, ...STONES, ...DRESSED, ...VEG, ...FOLIAGE, ...GRASS, ...LENS_SHADERS, ...VOLCANO_SHADERS, ...METEOR_SHADERS, ...LIGHTNING_SHADERS, ...DEVIL_SHADERS, ...TORNADO_SHADERS, ...SANDWIND_SHADERS, ...PRECIP_SHADERS, ...OTHER, ...Object.fromEntries(Object.entries(POST_SHADERS).map(([k, x]) => ['post-' + k, x])) })) {
  for (const [kind, src, pre] of [['vert', v, VP], ['frag', f, FP]]) {
    const file = `${DIR}/${name}.${kind}`;
    const body0 = kind === 'frag' ? incF(src) : inc(src), body = name.endsWith('-shadowed') ? unroll(body0) : body0;
    // (three declares instanceMatrix itself for an instanced mesh: so here too, where a shader uses it without its own)
    const need = kind === 'vert' && /instanceMatrix/.test(body) && !/mat4\s+instanceMatrix/.test(pre + body) ? 'in mat4 instanceMatrix;\n' : '';
    writeFileSync(file, pre + need + body);
    try { execSync(`glslangValidator ${file}`, { stdio: 'pipe' }); console.log('ok  ', name, kind); }
    catch (e) { bad++; console.log('FAIL', name, kind, '\n' + e.stdout.toString().split('\n').slice(0, 12).join('\n')); }
  }
}
if (!process.env.KEEP) rmSync(DIR, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
